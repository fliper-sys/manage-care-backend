
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  BUSINESS_PERMISSION_KEY,
  BusinessPermissionOptions,
} from '../decorators/require-business-permission.decorator';

@Injectable()
export class BusinessPermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<
      BusinessPermissionOptions | undefined
    >(BUSINESS_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No permission metadata means this guard has nothing to enforce.
    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest();

    // Preserve the Express shouldCheck behavior.
    if (options.shouldCheck && !options.shouldCheck(request)) {
      return true;
    }

    const membership = request.businessMembership;
    const role = String(membership?.role ?? '')
      .trim()
      .toLowerCase();

    // Owners and administrators bypass individual permissions.
    if (
      membership?.is_owner ||
      ['owner', 'admin', 'sub_admin'].includes(role)
    ) {
      return true;
    }

    let permissions: unknown = membership?.permissions ?? [];

    if (typeof permissions === 'string') {
      try {
        permissions = JSON.parse(permissions);
      } catch {
        permissions = [];
      }
    }

    const granted: string[] = Array.isArray(permissions)
      ? permissions
          .map((value) => String(value).trim())
          .filter(Boolean)
      : permissions !== null &&
          typeof permissions === 'object'
        ? Object.keys(permissions).filter(
            (key) =>
              (permissions as Record<string, unknown>)[key] === true,
          )
        : [];

    const allowed =
      options.permission === 'table_management'
        ? ['owner', 'admin', 'sub_admin', 'manager'].includes(role)
        : granted.includes(options.permission);

    if (!allowed) {
      throw new ForbiddenException({
        error: `Permission required: ${options.permission}`,
      });
    }

    return true;
  }
}
