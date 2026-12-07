import { Field, ObjectType, registerEnumType } from '@nestjs/graphql';
import { ClientPlatform } from './client-platform';

export { ClientPlatform };

registerEnumType(ClientPlatform, { name: 'ClientPlatform' });

@ObjectType()
export class AppVersionStatus {
  @Field(() => ClientPlatform)
  platform: ClientPlatform;

  @Field({ description: 'The version the client reported' })
  currentVersion: string;

  @Field(() => String, {
    nullable: true,
    description: 'Oldest version still allowed to run',
  })
  minimumVersion: string | null;

  @Field(() => String, { nullable: true })
  latestVersion: string | null;

  @Field({
    description:
      'The client is older than minimumVersion and must update before it can be used',
  })
  hardUpdate: boolean;

  @Field({
    description:
      'A newer version is available; the client may offer to update and carry on',
  })
  softUpdate: boolean;

  @Field(() => String, { nullable: true })
  storeUrl: string | null;
}
