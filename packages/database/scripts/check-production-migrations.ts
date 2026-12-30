import {
  type AppliedMigration,
  assertAscending,
  assertNoTableDrop,
  pendingMigrations,
  readMigrations,
} from './migrations.ts';

type QueryResponse = {
  success: boolean;
  errors: unknown;
  result: { results: AppliedMigration[] }[];
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function fetchApplied(): Promise<AppliedMigration[]> {
  const accountId = requireEnv('CLOUDFLARE_ACCOUNT_ID');
  const databaseId = requireEnv('CLOUDFLARE_DATABASE_ID');
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${requireEnv('CLOUDFLARE_D1_TOKEN')}`,
      },
      body: JSON.stringify({
        sql: 'SELECT hash, created_at AS createdAt FROM __drizzle_migrations ORDER BY created_at',
      }),
    },
  );
  const body = (await res.json()) as QueryResponse;
  if (!body.success) {
    throw new Error(
      `Failed to read the production history (${res.status}): ${JSON.stringify(body.errors)}`,
    );
  }
  return body.result[0].results;
}

try {
  const migrations = readMigrations();
  assertAscending(migrations);
  const pending = pendingMigrations(migrations, await fetchApplied());
  assertNoTableDrop(pending);
  console.log(
    `Pending migrations: ${pending.map(({ tag }) => tag).join(', ') || 'none'}`,
  );
} catch (error) {
  console.error(
    `::error::${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
