import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** Lets only a signed-in marketer (token role "marketer") through. */
@Injectable()
export class MarketerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest().user;
    if (user?.role !== 'marketer') {
      throw new ForbiddenException('Marketer access required');
    }
    return true;
  }
}
