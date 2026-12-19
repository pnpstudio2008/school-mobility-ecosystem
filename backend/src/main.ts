import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import dotenv from 'dotenv';
import helmet from 'helmet';
import path from 'node:path';
import { AppModule } from './app.module';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export async function createApp() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.enableCors({
    origin: true,
    credentials: true,
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Health probe outside /api/v1 as well as inside
  const httpAdapter = app.getHttpAdapter();
  httpAdapter.get('/health', (_req: any, res: any) => {
    res.json({ status: 'ok', service: 'school-mobility-backend', timestamp: new Date().toISOString() });
  });

  return app;
}

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT || 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`[API] School Mobility Ecosystem Backend listening on http://0.0.0.0:${port}/api/v1`);
}

if (require.main === module) {
  bootstrap();
}
