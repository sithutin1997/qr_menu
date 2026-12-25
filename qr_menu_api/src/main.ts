import { NestFactory } from '@nestjs/core';
import { existsSync } from 'node:fs';
import { AppModule } from './app.module';
import { Config } from './config';

async function bootstrap() {
  // Outside Docker, `npm run start:dev` reads qr_menu_api/.env. Variables
  // already set in the environment win.
  if (existsSync('.env')) process.loadEnvFile('.env');

  const app = await NestFactory.create(AppModule, { abortOnError: false });
  app.enableShutdownHooks();
  await app.listen(app.get(Config).port);
}

bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
