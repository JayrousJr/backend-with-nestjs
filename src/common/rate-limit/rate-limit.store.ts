import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '@config';

export interface Hit {
  count: number;
  /** Milliseconds until the window resets. */
  resetMs: number;
}

/**
 * INCR and start the window's expiry on the first hit, atomically, so
 * concurrent requests can never leave a counter without an expiry.
 */
const HIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { count, redis.call('PTTL', KEYS[1]) }
`;

/**
 * Fixed-window counters in Redis, shared by every replica. Commands fail
 * fast while Redis is unreachable instead of queueing, so a Redis outage
 * delays no request; the guard then lets traffic through.
 */
@Injectable()
export class RateLimitStore implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(config: AppConfigService) {
    this.redis = new Redis({
      ...config.redis,
      keyPrefix: 'ratelimit:',
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
    this.redis.on('error', () => undefined);
    void this.redis.connect().catch(() => undefined);
  }

  async hit(key: string, windowMs: number): Promise<Hit> {
    const [count, ttl] = (await this.redis.eval(HIT, 1, key, windowMs)) as [
      number,
      number,
    ];
    return { count, resetMs: ttl > 0 ? ttl : windowMs };
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
