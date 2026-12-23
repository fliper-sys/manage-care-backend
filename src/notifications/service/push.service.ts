import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@app/common';
import { FcmService, PushPayload, PushResult } from './fcm.service';

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fcm: FcmService,
  ) {}

  /**
   * Pushes to every registered device of the given users, skipping users who
   * turned push off. Never throws: a failed push must not fail the request
   * that triggered it.
   */
  async pushToUsers(
    userIds: string[],
    payload: PushPayload,
  ): Promise<PushResult> {
    const empty: PushResult = { sent: 0, failed: 0, invalidTokens: [] };
    try {
      if (userIds.length === 0 || !this.fcm.enabled) return empty;

      const devices = await this.prisma.device_tokens.findMany({
        where: {
          user_id: { in: userIds },
          fcm_token: { not: null },
          profiles: { push_enabled: { not: false } },
        },
        select: { fcm_token: true },
      });
      const tokens = devices
        .map((d) => d.fcm_token)
        .filter((t): t is string => !!t);

      const result = await this.fcm.send(tokens, payload);
      if (result.invalidTokens.length > 0) {
        await this.prisma.device_tokens.updateMany({
          where: { fcm_token: { in: result.invalidTokens } },
          data: { fcm_token: null },
        });
      }
      return result;
    } catch (e) {
      this.logger.error(`pushToUsers failed: ${(e as Error).message}`);
      return empty;
    }
  }
}
