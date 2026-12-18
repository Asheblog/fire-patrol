import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './common/filters/http-exception.filter';
import { getEnv } from './config/env';
import { StorageService } from './storage/storage.service';

async function bootstrap(): Promise<void> {
  const env = getEnv();
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: false, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Static uploads
  const storage = app.get(StorageService);
  app.useStaticAssets(storage.getUploadDir(), { prefix: '/uploads/' });

  // Swagger API docs
  if (env.enableSwagger) {
    const config = new DocumentBuilder()
      .setTitle('FirePatrol API')
      .setDescription('消防器材点检与隐患闭环平台 API 文档')
      .setVersion('2.0.0')
      .addBearerAuth()
      .build();
    const doc = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, doc);
  }

  // Serve built Web SPA from ./public or ../web/dist
  const candidateDirs = [
    resolve(process.cwd(), 'public'),
    resolve(__dirname, '../public'),
    resolve(__dirname, '../../web/dist'),
  ];
  const webDist = candidateDirs.find((d) => existsSync(join(d, 'index.html')));
  if (webDist) {
    app.useStaticAssets(webDist, { index: 'index.html' });
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.get(/^(?!\/(api|q|uploads|status)\b).*/, (_req: unknown, res: { sendFile: (p: string) => void }) => {
      res.sendFile(join(webDist, 'index.html'));
    });
    logger.log(`Serving Web SPA from ${webDist}`);
  }

  await app.listen(env.port, '0.0.0.0');
  logger.log(`FirePatrol API listening on http://0.0.0.0:${env.port}`);
}

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error:', err);
  process.exit(1);
});
