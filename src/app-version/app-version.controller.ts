import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsString } from 'class-validator';
import { Public } from '@common';
import { AppVersionService } from './app-version.service';
import { ClientPlatform } from './app-version.types';

export class AppVersionQuery {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsEnum(ClientPlatform)
  platform: ClientPlatform;

  @IsString()
  version: string;
}

@ApiTags('app')
@Controller('app')
export class AppVersionController {
  constructor(private readonly appVersion: AppVersionService) {}

  @Public()
  @Get('version')
  version(@Query() query: AppVersionQuery) {
    return this.appVersion.check(query.platform, query.version);
  }
}
