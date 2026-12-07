import { Module } from '@nestjs/common';
import { AppVersionController } from './app-version.controller';
import { AppVersionResolver } from './app-version.resolver';
import { AppVersionService } from './app-version.service';

@Module({
  providers: [AppVersionService, AppVersionResolver],
  controllers: [AppVersionController],
})
export class AppVersionModule {}
