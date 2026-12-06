import { ObjectType, Field, HideField } from '@nestjs/graphql';

@ObjectType()
export class PageViewEntity {
  @HideField()
  id?: number;

  @Field(() => String)
  path?: string;

  @Field(() => String, { nullable: true })
  referrer?: string | null;

  @Field(() => String, { nullable: true })
  userAgent?: string | null;

  @Field(() => String, { nullable: true })
  country?: string | null;

  @Field(() => String)
  sessionId?: string;

  @HideField()
  userId?: number | null;

  @Field(() => String, {
    nullable: true,
    description: 'uniqueId of the signed-in user who viewed the page',
  })
  userUniqueId?: string | null;

  @Field(() => Date)
  createdAt?: Date;
}
