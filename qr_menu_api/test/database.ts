import { Client } from 'pg';

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  'postgres://qrmenu:qrmenu@localhost:5432/qrmenu_test';

async function withClient<T>(
  url: string,
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

export async function createTestDatabaseIfMissing(): Promise<void> {
  const name = decodeURIComponent(new URL(testDatabaseUrl).pathname.slice(1));
  const maintenanceUrl = new URL(testDatabaseUrl);
  maintenanceUrl.pathname = '/postgres';

  await withClient(maintenanceUrl.toString(), async (client) => {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    }
  });
}

// Prisma keeps its migration records in the "prisma" schema, so emptying
// "public" leaves them alone.
export async function resetDatabase(): Promise<void> {
  await withClient(testDatabaseUrl, async (client) => {
    const { rows } = await client.query<{ name: string }>(
      `SELECT format('%I.%I', schemaname, tablename) AS name
         FROM pg_tables WHERE schemaname = 'public'`,
    );
    if (rows.length > 0) {
      const tables = rows.map((row) => row.name).join(', ');
      await client.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    }
  });
}
