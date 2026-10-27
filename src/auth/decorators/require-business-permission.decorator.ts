
import { SetMetadata } from '@nestjs/common';

export const BUSINESS_PERMISSION_KEY = 'business_permission';

export interface BusinessPermissionOptions {
  permission: string;
  shouldCheck?: (request: any) => boolean;
}

export const RequireBusinessPermission = (
  permission: string,
  shouldCheck?: (request: any) => boolean,
) =>
  SetMetadata(BUSINESS_PERMISSION_KEY, {
    permission,
    shouldCheck,
  } satisfies BusinessPermissionOptions);
