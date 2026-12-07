import { envValidationSchema } from './env.validation';

const required = {
  DATABASE_URL: 'postgresql://localhost/db',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

const validate = (env: Record<string, string>) =>
  envValidationSchema.validate({ ...required, ...env }).error?.message;

describe('envValidationSchema: app versions', () => {
  it('accepts a minimum at or below the latest, or either alone', () => {
    expect(
      validate({ APP_IOS_MIN_VERSION: '2.0', APP_IOS_LATEST_VERSION: '2.0.0' }),
    ).toBeUndefined();
    expect(validate({ APP_ANDROID_LATEST_VERSION: '3.1.0' })).toBeUndefined();
    expect(validate({ APP_WEB_MIN_VERSION: '' })).toBeUndefined();
  });

  it('refuses a minimum above the latest', () => {
    expect(
      validate({
        APP_ANDROID_MIN_VERSION: '2.10.0',
        APP_ANDROID_LATEST_VERSION: '2.9.0',
      }),
    ).toContain('APP_ANDROID_MIN_VERSION (2.10.0) is newer');
  });

  it('refuses versions and store links it cannot use', () => {
    expect(validate({ APP_IOS_MIN_VERSION: 'v2' })).toContain(
      'APP_IOS_MIN_VERSION',
    );
    expect(validate({ APP_IOS_STORE_URL: 'not a link' })).toContain(
      'APP_IOS_STORE_URL',
    );
  });
});
