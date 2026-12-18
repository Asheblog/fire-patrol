import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { getEnv } from '../../config/env';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = '服务器内部错误';
    let details: unknown = undefined;

    if (exception instanceof ZodError) {
      status = HttpStatus.BAD_REQUEST;
      message = exception.issues[0]?.message || '请求参数校验失败';
      details = exception.issues;
    } else if (exception instanceof Error && (exception as Error & { code?: string }).code === 'LIMIT_FILE_SIZE') {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = `上传文件大小超过限制（最大 ${getEnv().maxUploadMb} MB）`;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const obj = body as Record<string, unknown>;
        message = Array.isArray(obj.message) ? String(obj.message[0]) : String(obj.message || exception.message);
        details = obj.message && Array.isArray(obj.message) ? obj.message : undefined;
      }
    } else if (exception instanceof Error) {
      message = process.env.NODE_ENV === 'production' ? '服务器内部错误' : exception.message;
    }

    res.status(status).json({
      success: false,
      statusCode: status,
      message,
      details,
      timestamp: new Date().toISOString(),
    });
  }
}
