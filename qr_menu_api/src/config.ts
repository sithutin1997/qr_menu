import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

// An abstract class so it is both the type and the Nest injection token.
export abstract class Config {
  abstract readonly databaseUrl: string;
  abstract readonly port: number;
}

export class InvalidConfigError extends Error {
  constructor(
    readonly variables: string[],
    details: string,
  ) {
    super(`Invalid environment variables: ${variables.join(', ')}\n${details}`);
    this.name = 'InvalidConfigError';
  }
}

// The only place the app reads environment variables.
export function parseConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const variables = [
      ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
    ];
    throw new InvalidConfigError(variables, z.prettifyError(result.error));
  }
  return {
    databaseUrl: result.data.DATABASE_URL,
    port: result.data.PORT,
  };
}
