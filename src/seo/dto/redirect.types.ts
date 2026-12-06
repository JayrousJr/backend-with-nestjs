import { Field, InputType, Int, ObjectType } from '@nestjs/graphql';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { MutationResponse, QueryListResponse } from '@common';
import { i18nValidationMessage } from 'nestjs-i18n';
import { RedirectEntity } from '../entities/redirect.entity';

/** Status codes browsers and crawlers treat as a redirect. */
export const REDIRECT_STATUS_CODES = [301, 302, 307, 308];

@InputType()
export class CreateRedirectInput {
  @IsString({ message: i18nValidationMessage('validation.isString') })
  @Matches(/^\//, { message: i18nValidationMessage('validation.isPath') })
  @Field(() => String, { description: 'Source path, e.g. /blog/old-slug' })
  fromPath!: string;

  @IsString({ message: i18nValidationMessage('validation.isString') })
  @IsNotEmpty({ message: i18nValidationMessage('validation.isNotEmpty') })
  @Field(() => String)
  toPath!: string;

  @IsOptional()
  @IsInt({ message: i18nValidationMessage('validation.isInt') })
  @IsIn(REDIRECT_STATUS_CODES, {
    message: i18nValidationMessage('validation.isIn', {
      values: REDIRECT_STATUS_CODES.join(', '),
    }),
  })
  @Field(() => Int, { nullable: true, defaultValue: 301 })
  statusCode?: number;
}

@ObjectType()
export class RedirectMutationResponse extends MutationResponse(
  RedirectEntity,
) {}

@ObjectType()
export class RedirectListResponse extends QueryListResponse(RedirectEntity) {}

@ObjectType()
export class ResolvedRedirect {
  @Field(() => String)
  toPath?: string;

  @Field(() => Int)
  statusCode?: number;
}
