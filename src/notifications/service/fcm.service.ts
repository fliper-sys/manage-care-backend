import { Injectable, Logger } from '@nestjs/common';
import {
  App,
  applicationDefault,
  cert,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

export interface PushPayload {
  title: string;
  body: string;
  /** Values are converted to strings, as FCM requires. */
  data?: Record<string, unknown>;
}

export interface PushResult {
  sent: number;
  failed: number;
  /** Tokens FCM says are no longer valid; callers should forget them. */
  invalidTokens: string[];
}

const INVALID_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

/**
 * Thin wrapper over Firebase Cloud Messaging.
 *
 * Credentials: FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64 of it), or
 * GOOGLE_APPLICATION_CREDENTIALS pointing at the key file. Without either,
 * sending is disabled and each call returns an empty result.
 */
@Injectable()
export class FcmService {
  private readonly logger = new Logger(FcmService.name);
  private app?: App;
  private warned = false;

  private getApp(): App | undefined {
    if (this.app) return this.app;
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    try {
      if (raw) {
        const json = raw.startsWith('{')
          ? raw
          : Buffer.from(raw, 'base64').toString('utf8');
        this.app =
          this.existing() ??
          initializeApp({ credential: cert(JSON.parse(json)) });
      } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        this.app =
          this.existing() ??
          initializeApp({ credential: applicationDefault() });
      }
    } catch (e) {
      this.logger.error(
        `Firebase credentials could not be loaded: ${(e as Error).message}`,
      );
    }
    if (!this.app && !this.warned) {
      this.warned = true;
      this.logger.warn(
        'FCM disabled: set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS',
      );
    }
    return this.app;
  }

  private existing(): App | undefined {
    return getApps()[0];
  }

  get enabled(): boolean {
    return !!this.getApp();
  }

  async send(tokens: string[], payload: PushPayload): Promise<PushResult> {
    const unique = [...new Set(tokens.filter(Boolean))];
    const result: PushResult = { sent: 0, failed: 0, invalidTokens: [] };
    const app = this.getApp();
    if (!app || unique.length === 0) return result;

    const data = Object.fromEntries(
      Object.entries(payload.data ?? {}).map(([k, v]) => [
        k,
        typeof v === 'string' ? v : JSON.stringify(v),
      ]),
    );

    // FCM accepts up to 500 tokens per multicast call.
    for (let i = 0; i < unique.length; i += 500) {
      const chunk = unique.slice(i, i + 500);
      try {
        const res = await getMessaging(app).sendEachForMulticast({
          tokens: chunk,
          notification: { title: payload.title, body: payload.body },
          data,
        });
        result.sent += res.successCount;
        result.failed += res.failureCount;
        res.responses.forEach((r, idx) => {
          if (!r.success && r.error && INVALID_CODES.has(r.error.code)) {
            result.invalidTokens.push(chunk[idx]);
          }
        });
      } catch (e) {
        result.failed += chunk.length;
        this.logger.error(`FCM send failed: ${(e as Error).message}`);
      }
    }
    return result;
  }
}
