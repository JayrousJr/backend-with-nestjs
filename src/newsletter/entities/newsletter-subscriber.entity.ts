import { BaseEntity } from '@common';
import { ObjectType, Field, HideField } from '@nestjs/graphql';

@ObjectType()
export class NewsletterSubscriberEntity extends BaseEntity {
  @HideField()
  userId?: number;

  @Field(() => String, { description: "Subscriber's user uniqueId" })
  userUniqueId?: string;

  @Field(() => String, {
    nullable: true,
    description: 'Subscriber email (via user), populated on admin listings',
  })
  email?: string;

  @Field(() => String, { nullable: true })
  firstName?: string;

  @Field(() => String, { nullable: true })
  lastName?: string;
}
