import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RequestContext } from '../common/context/request-context';
import { AppLogger, LoggerOptions, loggerOptionsFromEnv } from './json-logger';

const json = (options: Partial<LoggerOptions> = {}): LoggerOptions => ({
  ...loggerOptionsFromEnv({ NODE_ENV: 'production' }),
  ...options,
});

describe('AppLogger', () => {
  it('writes one JSON object per line with the request id and user', () => {
    const lines: string[] = [];
    const logger = new AppLogger(json(), (l) => lines.push(l));
    RequestContext.run(
      {
        requestId: 'req-1',
        user: { uniqueId: 'u-1' } as never,
      },
      () => logger.log('Login: ann', 'AuthService'),
    );
    expect(JSON.parse(lines[0])).toEqual({
      time: expect.any(String),
      level: 'log',
      context: 'AuthService',
      msg: 'Login: ann',
      requestId: 'req-1',
      userId: 'u-1',
    });
  });

  it('keeps structured fields and error stacks', () => {
    const lines: string[] = [];
    const logger = new AppLogger(json(), (l) => lines.push(l));
    logger.warn({ msg: 'GET /x 404', status: 404 }, 'HTTP');
    logger.error('boom', 'Error: boom\n    at f', 'Worker');
    expect(JSON.parse(lines[0])).toMatchObject({
      status: 404,
      context: 'HTTP',
    });
    expect(JSON.parse(lines[1])).toMatchObject({
      msg: 'boom',
      stack: 'Error: boom\n    at f',
      context: 'Worker',
    });
  });

  it('drops levels below the configured one', () => {
    const lines: string[] = [];
    const logger = new AppLogger(json({ level: 'warn' }), (l) => lines.push(l));
    logger.log('quiet');
    logger.debug('quieter');
    logger.warn('loud');
    expect(lines.map((l) => (JSON.parse(l) as { msg: string }).msg)).toEqual([
      'loud',
    ]);
  });

  it('writes daily files and prunes the expired ones', () => {
    const dir = mkdtempSync(join(tmpdir(), 'logs-'));
    writeFileSync(join(dir, 'app-2000-01-01.log'), 'old\n');
    const logger = new AppLogger(
      json({ file: join(dir, 'app.log'), fileRetentionDays: 14 }),
      () => undefined,
    );
    logger.log('kept');
    logger.close();
    const today = `app-${new Date().toISOString().slice(0, 10)}.log`;
    return new Promise<void>((done) =>
      setTimeout(() => {
        expect(readdirSync(dir)).toEqual([today]);
        expect(readFileSync(join(dir, today), 'utf8')).toContain(
          '"msg":"kept"',
        );
        done();
      }, 100),
    );
  });

  it('defaults to pretty debug logs in development and JSON elsewhere', () => {
    expect(loggerOptionsFromEnv({ NODE_ENV: 'development' })).toMatchObject({
      level: 'debug',
      format: 'pretty',
    });
    expect(loggerOptionsFromEnv({ NODE_ENV: 'production' })).toMatchObject({
      level: 'log',
      format: 'json',
    });
  });
});
