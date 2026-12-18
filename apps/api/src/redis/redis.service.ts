import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { getEnv } from '../config/env';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private readonly fallback = new Map<string, { value: string; expiresAt: number }>();

  constructor() {
    const { redisUrl, nodeEnv } = getEnv();
    if (redisUrl && nodeEnv !== 'test') {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
        lazyConnect: true,
      });
      this.client.on('error', (err) => {
        this.logger.warn(`Redis connection error, falling back to in-memory store: ${err.message}`);
      });
      this.client.connect().catch((err) => {
        this.logger.warn(`Redis connect failed: ${err.message}`);
        this.client = null;
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.client) {
      try {
        await this.client.set(key, value, 'EX', ttlSeconds);
        return;
      } catch {
        // fall back to memory
      }
    }
    this.fallback.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async get(key: string): Promise<string | null> {
    if (this.client) {
      try {
        return await this.client.get(key);
      } catch {
        // fall back
      }
    }
    const item = this.fallback.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.fallback.delete(key);
      return null;
    }
    return item.value;
  }

  async del(key: string): Promise<void> {
    if (this.client) {
      try {
        await this.client.del(key);
        return;
      } catch {
        // fall back
      }
    }
    this.fallback.delete(key);
  }

  async ping(): Promise<'redis' | 'memory'> {
    if (this.client) {
      try {
        await this.client.ping();
        return 'redis';
      } catch {
        return 'memory';
      }
    }
    return 'memory';
  }
}
