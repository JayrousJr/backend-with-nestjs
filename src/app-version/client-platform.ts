export enum ClientPlatform {
  IOS = 'IOS',
  ANDROID = 'ANDROID',
  WEB = 'WEB',
}

export interface AppVersionPolicy {
  minimum: string | null;
  latest: string | null;
  storeUrl: string | null;
}
