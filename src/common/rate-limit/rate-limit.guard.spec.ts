import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppConfigService } from '@config';
import { RateLimitGuard, submittedEmail } from './rate-limit.guard';
import type { RateLimitRule } from './rate-limit.decorator';
import type { Hit, RateLimitStore } from './rate-limit.store';

class MemoryStore {
  readonly counts = new Map<string, number>();
  failing = false;

  hit(key: string, windowMs: number): Promise<Hit> {
    if (this.failing) return Promise.reject(new Error('redis down'));
    const count = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, count);
    return Promise.resolve({ count, resetMs: windowMs });
  }
}

const config = {
  rateLimit: {
    enabled: true,
    strict: { limit: 2, windowSeconds: 600 },
    refresh: { limit: 4, windowSeconds: 600 },
    list: { limit: 3, windowSeconds: 60 },
  },
} as AppConfigService;

function httpContext(
  rule: RateLimitRule | undefined,
  req: Record<string, unknown>,
) {
  const headers: Record<string, unknown> = {};
  const res = {
    headersSent: false,
    setHeader: (name: string, value: unknown) => (headers[name] = value),
  };
  const handler = () => undefined;
  if (rule) Reflect.defineMetadata('rateLimit', rule, handler);
  const context = {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class AuthController {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ExecutionContext;
  return { context, headers };
}

describe('RateLimitGuard', () => {
  let store: MemoryStore;
  let guard: RateLimitGuard;

  beforeEach(() => {
    store = new MemoryStore();
    guard = new RateLimitGuard(
      new Reflector(),
      store as unknown as RateLimitStore,
      config,
    );
  });

  it('leaves handlers without @RateLimit alone', async () => {
    const { context } = httpContext(undefined, { ip: '1.1.1.1' });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(store.counts.size).toBe(0);
  });

  it('blocks the strict tier per IP, saying how long to wait', async () => {
    const rule: RateLimitRule = { tier: 'strict', action: 'login' };
    for (const email of ['a@x.test', 'b@x.test']) {
      const { context } = httpContext(rule, { ip: '1.1.1.1', body: { email } });
      await expect(guard.canActivate(context)).resolves.toBe(true);
    }
    const { context, headers } = httpContext(rule, {
      ip: '1.1.1.1',
      body: { email: 'c@x.test' },
    });
    const error = await guard.canActivate(context).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect((error as HttpException).getResponse()).toEqual({
      message: 'errors.rate_limited',
      args: { seconds: 600 },
      details: {
        retryAfterSeconds: 600,
        limit: 2,
        windowSeconds: 600,
        scope: 'ip',
      },
    });
    expect(headers['Retry-After']).toBe(600);
  });

  it('blocks the strict tier per account across IPs', async () => {
    const rule: RateLimitRule = { tier: 'strict', action: 'forgot-password' };
    const attempt = (ip: string) =>
      guard.canActivate(
        httpContext(rule, { ip, body: { email: ' Ann@X.test ' } }).context,
      );
    await attempt('1.1.1.1');
    await attempt('2.2.2.2');
    const error = (await attempt('3.3.3.3').catch(
      (e: unknown) => e,
    )) as HttpException;
    expect(
      (error.getResponse() as { details: { scope: string } }).details.scope,
    ).toBe('account');
    expect([...store.counts.keys()].join()).not.toContain('ann@x.test');
  });

  it('counts listings per signed-in user, not per IP', async () => {
    const rule: RateLimitRule = { tier: 'list' };
    const user = { uniqueId: 'u-1' };
    for (let i = 0; i < 3; i++) {
      await guard.canActivate(
        httpContext(rule, { ip: `9.9.9.${i}`, user }).context,
      );
    }
    await expect(
      guard.canActivate(httpContext(rule, { ip: '9.9.9.9', user }).context),
    ).rejects.toBeInstanceOf(HttpException);
    await expect(
      guard.canActivate(
        httpContext(rule, { ip: '9.9.9.9', user: { uniqueId: 'u-2' } }).context,
      ),
    ).resolves.toBe(true);
  });

  it('counts refresh per IP, apart from the strict tier', async () => {
    const rule: RateLimitRule = { tier: 'refresh', action: 'refresh' };
    for (let i = 0; i < 4; i++) {
      await expect(
        guard.canActivate(httpContext(rule, { ip: '1.1.1.1' }).context),
      ).resolves.toBe(true);
    }
    await expect(
      guard.canActivate(httpContext(rule, { ip: '1.1.1.1' }).context),
    ).rejects.toBeInstanceOf(HttpException);
    expect([...store.counts.keys()]).toEqual(['refresh:refresh:ip:1.1.1.1']);

    const login: RateLimitRule = { tier: 'strict', action: 'login' };
    await expect(
      guard.canActivate(httpContext(login, { ip: '1.1.1.1' }).context),
    ).resolves.toBe(true);
  });

  it('lets requests through when Redis is unavailable', async () => {
    store.failing = true;
    const { context } = httpContext({ tier: 'strict' }, { ip: '1.1.1.1' });
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});

describe('submittedEmail', () => {
  it('finds the email at the top level or one level down', () => {
    expect(submittedEmail({ email: ' A@B.test' })).toBe('a@b.test');
    expect(submittedEmail({ input: { email: 'C@D.test' } })).toBe('c@d.test');
    expect(submittedEmail({ token: 'x' })).toBeUndefined();
  });
});
