import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Config } from '../config';
import { createDb, Db } from './db';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly db: Db;

  constructor(config: Config) {
    this.db = createDb(config.databaseUrl);
  }

  onModuleDestroy(): Promise<void> {
    return this.db.close();
  }
}
