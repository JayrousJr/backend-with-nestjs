import { BadRequestException } from '@nestjs/common';
import { AppConfigService } from '@config';
import { AppVersionService } from './app-version.service';
import { AppVersionPolicy, ClientPlatform } from './client-platform';
import { compareVersions, parseVersion } from './version';

const none: AppVersionPolicy = { minimum: null, latest: null, storeUrl: null };

function service(ios: AppVersionPolicy) {
  const config = {
    appVersions: { IOS: ios, ANDROID: none, WEB: none },
  } as unknown as AppConfigService;
  return new AppVersionService(config);
}

describe('version', () => {
  it('parses one to four numeric parts and nothing else', () => {
    expect(parseVersion('2')).toEqual([2]);
    expect(parseVersion('2.4.1.30')).toEqual([2, 4, 1, 30]);
    for (const bad of [
      '',
      'v2.4.1',
      '2.4.1-beta',
      '2..1',
      '1.2.3.4.5',
      '2.x',
    ]) {
      expect(parseVersion(bad)).toBeNull();
    }
  });

  it('compares numerically and treats missing parts as zero', () => {
    expect(compareVersions([2, 10], [2, 9])).toBeGreaterThan(0);
    expect(compareVersions([2], [2, 0, 0])).toBe(0);
    expect(compareVersions([1, 9, 9], [2])).toBeLessThan(0);
  });
});

describe('AppVersionService', () => {
  const ios = service({
    minimum: '2.0.0',
    latest: '2.4.1',
    storeUrl: 'https://apps.apple.com/app/id1',
  });

  it('requires an update below the minimum', () => {
    expect(ios.check(ClientPlatform.IOS, '1.9.9')).toEqual({
      platform: 'IOS',
      currentVersion: '1.9.9',
      minimumVersion: '2.0.0',
      latestVersion: '2.4.1',
      hardUpdate: true,
      softUpdate: false,
      storeUrl: 'https://apps.apple.com/app/id1',
    });
  });

  it('offers an update between the minimum and the latest', () => {
    const status = ios.check(ClientPlatform.IOS, '2.0');
    expect([status.hardUpdate, status.softUpdate]).toEqual([false, true]);
  });

  it('asks nothing of a client on or past the latest', () => {
    for (const version of ['2.4.1', ' 2.10 ']) {
      const status = ios.check(ClientPlatform.IOS, version);
      expect([status.hardUpdate, status.softUpdate]).toEqual([false, false]);
    }
  });

  it('asks nothing when the platform has no policy', () => {
    const status = ios.check(ClientPlatform.ANDROID, '0.1');
    expect(status).toMatchObject({
      hardUpdate: false,
      softUpdate: false,
      minimumVersion: null,
      storeUrl: null,
    });
  });

  it('refuses a version it cannot compare, saying what it expects', () => {
    try {
      ios.check(ClientPlatform.IOS, '2.4-beta');
      throw new Error('expected a BadRequestException');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        message: 'errors.invalid_app_version',
        args: { version: '2.4-beta' },
      });
    }
  });
});
