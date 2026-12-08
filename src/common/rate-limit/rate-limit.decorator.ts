import { SetMetadata } from '@nestjs/common';

export type RateLimitTier = 'strict' | 'refresh' | 'list';

export interface RateLimitRule {
  tier: RateLimitTier;
  /**
   * Counter name. The REST route and GraphQL mutation for the same action
   * share one, so switching between them gains an attacker nothing.
   * Defaults to the handler's class and method.
   */
  action?: string;
}

export const RATE_LIMIT_KEY = 'rateLimit';

/**
 * Limits how often a handler may run. `strict` (sign-in and account
 * recovery) counts per IP and, separately, per account; `refresh` (token
 * refresh, which clients call on every page load) counts per IP with a looser
 * limit; `list` (listings) counts per user, or per IP when signed out.
 * Handlers without it are not limited.
 */
export const RateLimit = (tier: RateLimitTier, action?: string) =>
  SetMetadata(RATE_LIMIT_KEY, { tier, action } satisfies RateLimitRule);
