import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { Config, parseConfig } from '../src/config';
import { testDatabaseUrl } from './database';

// Boots the real AppModule against the test database. Pass env to change
// config, e.g. { DATABASE_URL: ... } to point at another database.
export async function bootApp(
  env: Record<string, string> = {},
): Promise<INestApplication<App>> {
  const config = parseConfig({ DATABASE_URL: testDatabaseUrl, ...env });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Config)
    .useValue(config)
    .compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}
