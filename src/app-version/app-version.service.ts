import { BadRequestException, Injectable } from '@nestjs/common';
import { AppConfigService } from '@config';
import { AppVersionStatus, ClientPlatform } from './app-version.types';
import { compareVersions, parseVersion } from './version';

@Injectable()
export class AppVersionService {
  constructor(private readonly config: AppConfigService) {}

  check(platform: ClientPlatform, version: string): AppVersionStatus {
    const current = parseVersion(version.trim());
    if (!current) {
      throw new BadRequestException({
        message: 'errors.invalid_app_version',
        args: { version },
        details: { version, expectedFormat: 'MAJOR.MINOR.PATCH' },
      });
    }

    const policy = this.config.appVersions[platform];
    const minimum = policy.minimum ? parseVersion(policy.minimum) : null;
    const latest = policy.latest ? parseVersion(policy.latest) : null;
    const hardUpdate = !!minimum && compareVersions(current, minimum) < 0;

    return {
      platform,
      currentVersion: version.trim(),
      minimumVersion: policy.minimum,
      latestVersion: policy.latest,
      hardUpdate,
      softUpdate:
        !hardUpdate && !!latest && compareVersions(current, latest) < 0,
      storeUrl: policy.storeUrl,
    };
  }
}
