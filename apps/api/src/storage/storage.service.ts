import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { getEnv } from '../config/env';

type ImageType = { mime: string; ext: string };

function detectImageType(buffer: Buffer): ImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: '.png' };
  }
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    return { mime: 'image/gif', ext: '.gif' };
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

@Injectable()
export class StorageService {
  private readonly baseDir: string;

  constructor() {
    const { uploadDir } = getEnv();
    this.baseDir = resolve(uploadDir);
    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true });
    }
  }

  getUploadDir(): string {
    return this.baseDir;
  }

  saveImage(file: Express.Multer.File, subDir = 'uploads'): { url: string; key: string; size: number } {
    if (!file || !file.buffer) {
      throw new BadRequestException('未接收到有效文件');
    }
    const declared = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
    const detected = detectImageType(file.buffer);
    if (!detected || declared !== detected.mime) {
      throw new BadRequestException('仅支持内容与类型一致的 JPG / PNG / WEBP / GIF 图片');
    }
    const maxBytes = getEnv().maxUploadMb * 1024 * 1024;
    if (file.buffer.length > maxBytes) {
      throw new BadRequestException(`文件大小不能超过 ${getEnv().maxUploadMb} MB`);
    }
    const safeSub = subDir.replace(/[^a-zA-Z0-9_-]/g, '') || 'uploads';
    const targetDir = join(this.baseDir, safeSub);
    if (!existsSync(targetDir)) {
      mkdirSync(targetDir, { recursive: true });
    }
    const ext = detected.ext;
    const filename = `${randomUUID()}${ext}`;
    writeFileSync(join(targetDir, filename), file.buffer);
    return {
      url: `/uploads/${safeSub}/${filename}`,
      key: `${safeSub}/${filename}`,
      size: file.size,
    };
  }
}
