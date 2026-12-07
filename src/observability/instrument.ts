// Imported first in main.ts: Sentry must patch http, express, graphql, pg
// and ioredis before any of them is loaded, or their spans are lost.
import { config } from 'dotenv';
import * as Sentry from '@sentry/nestjs';

config({ quiet: true });

const env = process.env;
const production = env.NODE_ENV === 'production';

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT || env.NODE_ENV || 'development',
    release: env.SENTRY_RELEASE || undefined,
    tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE
      ? Number(env.SENTRY_TRACES_SAMPLE_RATE)
      : production
        ? 0.1
        : 1,
    // The SDK collects nearly everything by default. Bodies and GraphQL
    // variables hold passwords, cookies hold the refresh token, query strings
    // hold verification tokens, and local variables can hold any of them.
    // Users are identified by uniqueId only (see report-error.ts).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: {
          allow: [
            'user-agent',
            'content-type',
            'accept-language',
            'x-lang',
            'x-request-id',
            'referer',
          ],
        },
        response: false,
      },
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: true, variables: false },
      databaseQueryData: false,
      stackFrameVariables: false,
    },
  });
}
