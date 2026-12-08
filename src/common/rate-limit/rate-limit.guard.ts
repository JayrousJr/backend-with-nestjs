import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlExecutionContext } from '@nestjs/graphql';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import { AppConfigService } from '@config';
import { CurrentUser } from '../context/request-context';
import { getRequestResponse } from '../context/get-request';
import { reportError } from '../../observability/report-error';
import { RATE_LIMIT_KEY, RateLimitRule } from './rate-limit.decorator';
import { Hit, RateLimitStore } from './rate-limit.store';

interface Counter {
  key: string;
  scope: 'ip' | 'account' | 'user';
}

/** The email a signed-out caller is acting on, from a REST body or GraphQL args. */
export function submittedEmail(input: unknown): string | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const record = input as Record<string, unknown>;
  if (typeof record.email === 'string')
    return record.email.trim().toLowerCase();
  for (const value of Object.values(record)) {
    if (value && typeof value === 'object') {
      const nested = (value as Record<string, unknown>).email;
      if (typeof nested === 'string') return nested.trim().toLowerCase();
    }
  }
  return undefined;
}

/** Emails are hashed so Redis never holds them. */
function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 32);
}

/**
 * Enforces @RateLimit. Runs after authentication, so signed-in callers are
 * counted by account. Over the limit, the caller gets a 429 saying how long
 * to wait, plus Retry-After and X-RateLimit-* headers on HTTP responses.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly store: RateLimitStore,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<RateLimitRule | undefined>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    const settings = this.config.rateLimit;
    if (!rule || !settings.enabled) return true;

    const { req, res } = getRequestResponse(context);
    const { limit, windowSeconds } = settings[rule.tier];
    const action =
      rule.action ?? `${context.getClass().name}.${context.getHandler().name}`;
    const counters = this.counters(rule, action, context, req);

    let hits: Hit[];
    try {
      hits = await Promise.all(
        counters.map((c) => this.store.hit(c.key, windowSeconds * 1000)),
      );
    } catch (error) {
      // Limits protect the app; they must not take it down with Redis.
      this.logger.error(`Rate limiting skipped: ${String(error)}`);
      reportError(error, HttpStatus.SERVICE_UNAVAILABLE);
      return true;
    }

    // Every counter has the same limit, so the busiest one decides.
    const busiest = hits.reduce((a, b) =>
      b.count > a.count || (b.count === a.count && b.resetMs > a.resetMs)
        ? b
        : a,
    );
    const retryAfterSeconds = Math.max(1, Math.ceil(busiest.resetMs / 1000));
    this.setHeaders(
      res as Response | undefined,
      limit,
      busiest,
      retryAfterSeconds,
    );
    if (busiest.count <= limit) return true;

    throw new HttpException(
      {
        message: 'errors.rate_limited',
        args: { seconds: retryAfterSeconds },
        details: {
          retryAfterSeconds,
          limit,
          windowSeconds,
          scope: counters[hits.indexOf(busiest)].scope,
        },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private counters(
    rule: RateLimitRule,
    action: string,
    context: ExecutionContext,
    req: Record<string, any>,
  ): Counter[] {
    const ip = String(req.ip ?? req.socket?.remoteAddress ?? 'unknown');
    const user = req.user as CurrentUser | undefined;
    const base = `${rule.tier}:${action}`;

    if (rule.tier === 'list') {
      return user
        ? [{ key: `${base}:user:${user.uniqueId}`, scope: 'user' }]
        : [{ key: `${base}:ip:${ip}`, scope: 'ip' }];
    }
    // A refresh token can't be guessed, so this only stops floods.
    if (rule.tier === 'refresh') {
      return [{ key: `${base}:ip:${ip}`, scope: 'ip' }];
    }

    const input =
      context.getType<'http' | 'graphql'>() === 'graphql'
        ? GqlExecutionContext.create(context).getArgs()
        : req.body;
    const email = user ? undefined : submittedEmail(input);
    const account = user
      ? `user:${user.uniqueId}`
      : email && `email:${digest(email)}`;
    return [
      { key: `${base}:ip:${ip}`, scope: 'ip' },
      ...(account
        ? [{ key: `${base}:${account}`, scope: 'account' as const }]
        : []),
    ];
  }

  private setHeaders(
    res: Response | undefined,
    limit: number,
    hit: Hit,
    retryAfterSeconds: number,
  ): void {
    if (!res || typeof res.setHeader !== 'function' || res.headersSent) return;
    res.setHeader('X-RateLimit-Limit', limit);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, limit - hit.count));
    res.setHeader('X-RateLimit-Reset', retryAfterSeconds);
    if (hit.count > limit) res.setHeader('Retry-After', retryAfterSeconds);
  }
}
