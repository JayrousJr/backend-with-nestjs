import { ConsoleLogger, LogLevel, LoggerService } from '@nestjs/common';
import { mkdirSync, readdirSync, unlinkSync, WriteStream } from 'node:fs';
import { createWriteStream } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { RequestContext } from '../common/context/request-context';

const LEVELS: LogLevel[] = [
  'fatal',
  'error',
  'warn',
  'log',
  'debug',
  'verbose',
];

export interface LoggerOptions {
  level: LogLevel;
  format: 'json' | 'pretty';
  /** e.g. logs/app.log, written as logs/app-YYYY-MM-DD.log */
  file?: string;
  fileRetentionDays: number;
}

export function loggerOptionsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): LoggerOptions {
  const development = (env.NODE_ENV ?? 'development') === 'development';
  return {
    level: (env.LOG_LEVEL as LogLevel) || (development ? 'debug' : 'log'),
    format:
      (env.LOG_FORMAT as 'json' | 'pretty') ||
      (development ? 'pretty' : 'json'),
    file: env.LOG_FILE || undefined,
    fileRetentionDays: Number(env.LOG_FILE_RETENTION_DAYS) || 14,
  };
}

/** Writes JSON lines to a file that rolls over daily. */
class DailyFile {
  private day = '';
  private stream?: WriteStream;

  constructor(
    private readonly path: string,
    private readonly retentionDays: number,
  ) {
    mkdirSync(dirname(path), { recursive: true });
  }

  write(line: string, now: Date): void {
    const day = now.toISOString().slice(0, 10);
    if (day !== this.day) this.rollTo(day);
    this.stream!.write(line + '\n');
  }

  close(): void {
    this.stream?.end();
  }

  private fileFor(day: string): string {
    const ext = extname(this.path);
    return join(dirname(this.path), `${basename(this.path, ext)}-${day}${ext}`);
  }

  private rollTo(day: string): void {
    this.stream?.end();
    this.day = day;
    this.stream = createWriteStream(this.fileFor(day), { flags: 'a' });
    this.prune(day);
  }

  private prune(today: string): void {
    const ext = extname(this.path);
    const prefix = `${basename(this.path, ext)}-`;
    const cutoff = new Date(`${today}T00:00:00Z`);
    cutoff.setUTCDate(cutoff.getUTCDate() - this.retentionDays);
    const oldest = cutoff.toISOString().slice(0, 10);
    for (const name of readdirSync(dirname(this.path))) {
      const day = name.slice(prefix.length, prefix.length + 10);
      if (name.startsWith(prefix) && name.endsWith(ext) && day < oldest) {
        unlinkSync(join(dirname(this.path), name));
      }
    }
  }
}

/**
 * The application logger. In json format every line is one JSON object
 * carrying the request id and user of the request being served, so a log
 * collector can follow one request across services and match it to the
 * Sentry report and to the `requestId` the client got back.
 */
export class AppLogger implements LoggerService {
  private readonly enabled: Set<LogLevel>;
  private readonly pretty?: ConsoleLogger;
  private readonly file?: DailyFile;

  constructor(
    private readonly options: LoggerOptions,
    private readonly out: (line: string) => void = (line) =>
      process.stdout.write(line + '\n'),
  ) {
    this.enabled = new Set(LEVELS.slice(0, LEVELS.indexOf(options.level) + 1));
    if (options.format === 'pretty') {
      this.pretty = new ConsoleLogger({ logLevels: [...this.enabled] });
    }
    if (options.file) {
      this.file = new DailyFile(options.file, options.fileRetentionDays);
    }
  }

  log(message: unknown, ...rest: unknown[]) {
    this.write('log', message, rest);
  }
  error(message: unknown, ...rest: unknown[]) {
    this.write('error', message, rest);
  }
  warn(message: unknown, ...rest: unknown[]) {
    this.write('warn', message, rest);
  }
  debug(message: unknown, ...rest: unknown[]) {
    this.write('debug', message, rest);
  }
  verbose(message: unknown, ...rest: unknown[]) {
    this.write('verbose', message, rest);
  }
  fatal(message: unknown, ...rest: unknown[]) {
    this.write('fatal', message, rest);
  }

  close(): void {
    this.file?.close();
  }

  /**
   * Nest calls `error(message, stack?, context?)` and the other levels
   * `level(message, context?)`; the context is always the last string.
   */
  private write(level: LogLevel, message: unknown, rest: unknown[]): void {
    if (!this.enabled.has(level)) return;
    const args = [...rest];
    const context =
      typeof args[args.length - 1] === 'string'
        ? (args.pop() as string)
        : undefined;
    const stack =
      level === 'error' || level === 'fatal'
        ? args.find((a): a is string => typeof a === 'string')
        : undefined;

    if (this.pretty) {
      const call = this.pretty[level].bind(this.pretty) as (
        ...a: unknown[]
      ) => void;
      call(message, ...(stack ? [stack] : []), ...(context ? [context] : []));
    }
    if (!this.pretty || this.file) {
      const now = new Date();
      const line = JSON.stringify(
        this.entry(level, message, context, stack, now),
      );
      if (!this.pretty) this.out(line);
      this.file?.write(line, now);
    }
  }

  private entry(
    level: LogLevel,
    message: unknown,
    context: string | undefined,
    stack: string | undefined,
    now: Date,
  ) {
    const store = RequestContext.get();
    const fields =
      message !== null &&
      typeof message === 'object' &&
      !(message instanceof Error)
        ? (message as Record<string, unknown>)
        : { msg: message instanceof Error ? message.message : String(message) };
    return {
      time: now.toISOString(),
      level,
      ...(context && { context }),
      ...fields,
      ...(store?.requestId && { requestId: store.requestId }),
      ...(store?.user && { userId: store.user.uniqueId }),
      ...(stack && { stack }),
      ...(message instanceof Error && !stack && { stack: message.stack }),
    };
  }
}
