import { InvalidConfigError, parseConfig } from './config';

const databaseUrl = 'postgres://qrmenu:qrmenu@localhost:5432/qrmenu';

function parseError(env: Record<string, string | undefined>) {
  try {
    parseConfig(env);
  } catch (error) {
    return error;
  }
  throw new Error('parseConfig accepted invalid config');
}

describe('parseConfig', () => {
  it('reads the database URL and port', () => {
    expect(parseConfig({ DATABASE_URL: databaseUrl, PORT: '4000' })).toEqual({
      databaseUrl,
      port: 4000,
    });
  });

  it('defaults the port to 3000', () => {
    expect(parseConfig({ DATABASE_URL: databaseUrl }).port).toBe(3000);
  });

  it('accepts the postgresql:// scheme', () => {
    const url = 'postgresql://qrmenu:qrmenu@db:5432/qrmenu';
    expect(parseConfig({ DATABASE_URL: url }).databaseUrl).toBe(url);
  });

  it('ignores unrelated variables', () => {
    expect(
      parseConfig({ DATABASE_URL: databaseUrl, HOME: '/root', PATH: '/bin' }),
    ).toEqual({ databaseUrl, port: 3000 });
  });

  it('names every bad variable in one error', () => {
    const error = parseError({ PORT: 'abc' });

    expect(error).toBeInstanceOf(InvalidConfigError);
    expect((error as InvalidConfigError).variables).toEqual([
      'DATABASE_URL',
      'PORT',
    ]);
    expect((error as Error).message).toMatch(/DATABASE_URL[\s\S]*PORT/);
  });

  it.each(['not a url', 'mysql://qrmenu:qrmenu@localhost:3306/qrmenu', ''])(
    'rejects DATABASE_URL=%j',
    (value) => {
      const error = parseError({ DATABASE_URL: value });

      expect((error as InvalidConfigError).variables).toEqual(['DATABASE_URL']);
    },
  );

  it.each(['0', '65536', '3.5', 'abc', ''])('rejects PORT=%j', (value) => {
    const error = parseError({ DATABASE_URL: databaseUrl, PORT: value });

    expect((error as InvalidConfigError).variables).toEqual(['PORT']);
  });
});
