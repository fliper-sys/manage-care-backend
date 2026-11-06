import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const email = String(request.user?.email || '').toLowerCase();

    const configured =
      process.env.PLATFORM_ADMIN_EMAILS ||
      process.env.PLATFORM_ADMIN_EMAIL ||
      'MCadmin@mc.c';

    const allowedEmails = configured
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(email)) {
      throw new ForbiddenException('Platform admin access required');
    }

    return true;
  }
}