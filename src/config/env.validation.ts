import Joi from 'joi';
import { ClientPlatform } from '../app-version/client-platform';
import {
  VERSION_PATTERN,
  compareVersions,
  parseVersion,
} from '../app-version/version';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),

  PORT: Joi.number().default(3005),
  API_PREFIX: Joi.string().default('api'),
  APP_URL: Joi.string().default('http://localhost:3005'),

  DATABASE_URL: Joi.string().required(),

  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().optional().allow(''),

  MAIL_MAILER: Joi.string().optional().allow(''),
  SMTP_HOST: Joi.string().optional().allow(''),
  SMTP_PORT: Joi.string().optional().allow(''),
  SMTP_USER: Joi.string().optional().allow(''),
  SMTP_PASSWORD: Joi.string().optional().allow(''),
  SMTP_FROM: Joi.string().optional().allow(''),
  SMTP_ENCRYPTION: Joi.string().optional().allow(''),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  CORS_ORIGINS: Joi.string().default('http://localhost:3005'),
  // Where OAuth callbacks land the user back in the SPA
  FRONTEND_URL: Joi.string().default('http://localhost:5173'),
  // Absolute URL advertised in robots.txt. Defaults to <FRONTEND_URL>/sitemap.xml
  // (proxy it there via nginx); set it to the API's own URL instead if you
  // serve the sitemap from this host and verify both in Search Console.
  SITEMAP_URL: Joi.string().optional().allow(''),

  // Google OAuth — sign-in is disabled unless both are set
  GOOGLE_CLIENT_ID: Joi.string().optional().allow(''),
  GOOGLE_CLIENT_SECRET: Joi.string().optional().allow(''),
  GOOGLE_CALLBACK_URL: Joi.string().default(
    'http://localhost:3005/api/auth/google/callback',
  ),
  // Strict: sign-in and account-recovery endpoints, counted per IP and per
  // account. List: listing queries, per user (per IP when signed out).
  RATE_LIMIT_ENABLED: Joi.boolean().default(true),
  RATE_LIMIT_STRICT_LIMIT: Joi.number().integer().min(1).default(5),
  RATE_LIMIT_STRICT_WINDOW_SECONDS: Joi.number().integer().min(1).default(600),
  RATE_LIMIT_REFRESH_LIMIT: Joi.number().integer().min(1).default(60),
  RATE_LIMIT_REFRESH_WINDOW_SECONDS: Joi.number().integer().min(1).default(600),
  RATE_LIMIT_LIST_LIMIT: Joi.number().integer().min(1).default(60),
  RATE_LIMIT_LIST_WINDOW_SECONDS: Joi.number().integer().min(1).default(60),

  // Unset level means debug in development, log otherwise; unset format means
  // pretty in development, json otherwise.
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'log', 'debug', 'verbose')
    .optional(),
  LOG_FORMAT: Joi.string().valid('json', 'pretty').optional(),
  // Also write JSON lines to daily files: logs/app.log becomes
  // logs/app-2026-12-06.log. Leave empty to log to stdout only.
  LOG_FILE: Joi.string().optional().allow(''),
  LOG_FILE_RETENTION_DAYS: Joi.number().integer().min(1).default(14),

  ENABLE_MULTI_TENANCY: Joi.boolean().default(false),
  // Unset means "enabled outside production" — see AppConfigService.
  SWAGGER_ENABLED: Joi.boolean().optional(),
  // Number of trusted reverse-proxy hops in front of the app (0 = none).
  TRUST_PROXY: Joi.number().min(0).default(0),
  // 'strict' unless the SPA is on a different registrable domain than the
  // API, which needs 'none' (and HTTPS).
  COOKIE_SAMESITE: Joi.string()
    .valid('strict', 'lax', 'none')
    .default('strict'),

  // Data retention (days). 0 disables that purge entirely.
  RETENTION_SOFT_DELETED_DAYS: Joi.number().min(0).default(30),
  RETENTION_PAGE_VIEWS_DAYS: Joi.number().min(0).default(90),

  MPESA_CONSUMER_KEY: Joi.string().optional().allow(''),
  MPESA_CONSUMER_SECRET: Joi.string().optional().allow(''),
  MPESA_SHORTCODE: Joi.string().optional().allow(''),
  MPESA_PASSKEY: Joi.string().optional().allow(''),
  MPESA_CALLBACK_URL: Joi.string().optional().allow(''),
  MPESA_ENV: Joi.string().valid('sandbox', 'production').default('sandbox'),

  CRDB_API_KEY: Joi.string().optional().allow(''),
  CRDB_BASE_URL: Joi.string().optional().allow(''),

  RESEND_API_KEY: Joi.string().optional().allow(''),
  MAIL_FROM: Joi.string().optional().allow(''),

  STORAGE_DRIVER: Joi.string().valid('local', 's3').default('local'),
  AWS_REGION: Joi.string().optional().allow(''),
  AWS_ACCESS_KEY_ID: Joi.string().optional().allow(''),
  AWS_SECRET_ACCESS_KEY: Joi.string().optional().allow(''),
  AWS_S3_BUCKET: Joi.string().optional().allow(''),
  AWS_S3_ENDPOINT: Joi.string().optional().allow(''),

  // Errors and traces go to Sentry or a Sentry-compatible server such as
  // GlitchTip. Empty DSN disables reporting.
  SENTRY_DSN: Joi.string().optional().allow(''),
  SENTRY_ENVIRONMENT: Joi.string().optional().allow(''),
  SENTRY_RELEASE: Joi.string().optional().allow(''),
  // Share of requests traced; unset means 1 in development, 0.1 otherwise.
  SENTRY_TRACES_SAMPLE_RATE: Joi.number().min(0).max(1).optional(),
  // 5xx and unexpected errors are always reported; this adds 4xx ones.
  SENTRY_REPORT_CLIENT_ERRORS: Joi.boolean().default(false),

  // Client update check (appVersionStatus). Older than MIN must update;
  // older than LATEST may. Unset means no requirement for that platform.
  ...appVersionVars(),
}).custom(minimumNotAboveLatest);

function appVersionVars() {
  const version = Joi.string().pattern(VERSION_PATTERN).optional().allow('');
  return Object.fromEntries(
    Object.values(ClientPlatform).flatMap((platform) => [
      [`APP_${platform}_MIN_VERSION`, version],
      [`APP_${platform}_LATEST_VERSION`, version],
      [`APP_${platform}_STORE_URL`, Joi.string().uri().optional().allow('')],
    ]),
  );
}

function minimumNotAboveLatest(env: Record<string, unknown>) {
  for (const platform of Object.values(ClientPlatform)) {
    const minimum = env[`APP_${platform}_MIN_VERSION`];
    const latest = env[`APP_${platform}_LATEST_VERSION`];
    if (typeof minimum !== 'string' || typeof latest !== 'string') continue;
    const [min, max] = [parseVersion(minimum), parseVersion(latest)];
    if (min && max && compareVersions(min, max) > 0) {
      throw new Error(
        `APP_${platform}_MIN_VERSION (${minimum}) is newer than APP_${platform}_LATEST_VERSION (${latest})`,
      );
    }
  }
  return env;
}
