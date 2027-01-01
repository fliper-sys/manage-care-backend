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
    // Marketer tokens are never admin tokens, whatever their email says.
    if (request.user?.role === 'marketer') {
      throw new ForbiddenException('Platform admin access required');
    }
    const email = String(request.user?.email || '').toLowerCase();

    // No fallback address: registration is open, so a hardcoded default
    // would let anyone claim platform admin by registering that email.
    const configured =
      process.env.PLATFORM_ADMIN_EMAILS ||
      process.env.PLATFORM_ADMIN_EMAIL ||
      '';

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