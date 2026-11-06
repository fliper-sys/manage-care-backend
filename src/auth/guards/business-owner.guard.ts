
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class BusinessOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    if (!request.businessMembership?.is_owner) {
      throw new ForbiddenException({
        error: 'Only the business owner can perform this action',
      });
    }

    return true;
  }
}
