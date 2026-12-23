import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthTokenPayload } from '../../auth/interfaces/auth-token-payload.interface';
import { BusinessesService } from '../service/businesses.service';

type AuthenticatedRequest = Request & { user: AuthTokenPayload };

@Controller('session')
export class SessionController {
  constructor(private readonly businessesService: BusinessesService) {}

  // GET /api/session/worker-membership
  @Get('worker-membership')
  workerMembership(@Req() req: AuthenticatedRequest) {
    return this.businessesService.resolveSession(req.user.id);
  }
}
