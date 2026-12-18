import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async dispatchWebhook(params: { title: string; markdown: string; userId?: number }): Promise<void> {
    const env = getEnv();
    let status = 'SKIPPED';
    let error: string | null = null;

    if (env.wecomWebhookUrl) {
      try {
        await axios.post(
          env.wecomWebhookUrl,
          {
            msgtype: 'markdown',
            markdown: { content: `### ${params.title}\n${params.markdown}` },
          },
          { timeout: 6000 },
        );
        status = 'SENT';
      } catch (err) {
        status = 'FAILED';
        error = (err as Error).message;
        this.logger.warn(`WeCom webhook failed: ${error}`);
      }
    }

    try {
      await this.prisma.notificationLog.create({
        data: {
          userId: params.userId,
          channel: 'WECOM_WEBHOOK',
          title: params.title,
          payload: { markdown: params.markdown },
          status,
          error,
        },
      });
    } catch {
      // Ignore log failures
    }
  }
}
