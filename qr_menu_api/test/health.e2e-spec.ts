import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { bootApp } from './app';
import { resetDatabase } from './database';

describe('GET /health', () => {
  let app: INestApplication<App> | undefined;

  beforeEach(() => resetDatabase());

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('returns 200 ok when the database answers', async () => {
    app = await bootApp();

    await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });

  it('returns 503 error when the database is unreachable', async () => {
    app = await bootApp({
      DATABASE_URL: 'postgres://qrmenu:qrmenu@127.0.0.1:1/qrmenu',
    });

    await request(app.getHttpServer())
      .get('/health')
      .expect(503, { status: 'error' });
  });
});
