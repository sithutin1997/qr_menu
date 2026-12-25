import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createTestDatabaseIfMissing, testDatabaseUrl } from './database';

export default async function globalSetup(): Promise<void> {
  await createTestDatabaseIfMissing();

  const prisma = join(__dirname, '..', 'node_modules', '.bin', 'prisma');
  const args = ['db', 'migrate', '--db', testDatabaseUrl, '--no-advance-ref'];
  try {
    execFileSync(prisma, args, { cwd: join(__dirname, '..'), stdio: 'pipe' });
  } catch (error) {
    const { stdout, stderr } = error as { stdout: Buffer; stderr: Buffer };
    throw new Error(
      `Migrating the test database failed:\n${stdout.toString()}${stderr.toString()}`,
    );
  }
}
