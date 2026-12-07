import { Args, Query, Resolver } from '@nestjs/graphql';
import { Public } from '@common';
import { AppVersionService } from './app-version.service';
import { AppVersionStatus, ClientPlatform } from './app-version.types';

@Resolver(() => AppVersionStatus)
export class AppVersionResolver {
  constructor(private readonly appVersion: AppVersionService) {}

  /** Clients call this on launch to learn whether they must or may update. */
  @Public()
  @Query(() => AppVersionStatus, { name: 'appVersionStatus' })
  appVersionStatus(
    @Args('platform', { type: () => ClientPlatform }) platform: ClientPlatform,
    @Args('version') version: string,
  ) {
    return this.appVersion.check(platform, version);
  }
}
