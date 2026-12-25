import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json';

const contract = contractFromJson<Contract>(contractJson);

// Lazy: the pool opens on the first query, so the app starts even when the database is down.
export function createDb(url: string) {
  return postgres({
    contract,
    url,
    poolOptions: { connectionTimeoutMillis: 5_000 },
  });
}

export type Db = ReturnType<typeof createDb>;
