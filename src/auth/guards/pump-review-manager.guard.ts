import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class PumpReviewManagerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    const membership = request.businessMembership || {};
    const role = (
      membership.role ||
      request.user?.role ||
      ''
    ).toString().toLowerCase();

    const allowed = new Set([
      'owner',
      'admin',
      'sub_admin',
      'manager',
      'fuel_manager',
    ]);

    if (membership.is_owner || allowed.has(role)) {
      return true;
    }

    throw new ForbiddenException(
      'Only managers can review pump uploads',
    );
  }
}