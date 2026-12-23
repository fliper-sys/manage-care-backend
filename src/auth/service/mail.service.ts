import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends mail through SMTP. When SMTP_HOST is not set, mail is not sent and a
 * warning is logged, so local development works without a mail server.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    const user = config.get<string>('SMTP_USER');
    const port = parseInt(config.get<string>('SMTP_PORT') ?? '465', 10);
    this.from = `"${config.get<string>('SMTP_SENDER_NAME') ?? 'ManageCare'}" <${user}>`;

    if (!host) {
      this.logger.warn('SMTP_HOST is not set; emails will not be sent');
      this.transporter = null;
      return;
    }

    this.transporter = createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass: config.get<string>('SMTP_PASS') },
    });
  }

  /** Returns false when mail is not configured or sending failed. */
  async send(message: MailMessage): Promise<boolean> {
    if (!this.transporter) {
      return false;
    }
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
      return true;
    } catch (error) {
      this.logger.error(
        'Failed to send email',
        error instanceof Error ? error.message : String(error),
      );
      return false;
    }
  }
}
