import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readMigrationFiles } from 'drizzle-orm/migrator';

export type AppliedMigration = { hash: string; createdAt: number };
export type Migration = AppliedMigration & { tag: string; sql: string };

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

export function readMigrations(): Migration[] {
  const journal: { entries: { tag: string }[] } = JSON.parse(
    readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8'),
  );
  return readMigrationFiles({ migrationsFolder }).map((file, i) => ({
    tag: journal.entries[i].tag,
    createdAt: file.folderMillis,
    hash: file.hash,
    sql: file.sql.join('\n'),
  }));
}

// drizzle-kit は最後に適用した記録より新しいものしか流さず、古いものは
// 何も言わずに飛ばして成功扱いにする
export function assertAscending(migrations: Migration[]): void {
  migrations.forEach((migration, i) => {
    const previous = migrations[i - 1];
    if (previous && migration.createdAt <= previous.createdAt) {
      throw new Error(
        `${migration.tag} is not newer than ${previous.tag}, so drizzle-kit would skip it. Regenerate it on top of the latest main.`,
      );
    }
  });
}

export function pendingMigrations(
  migrations: Migration[],
  applied: AppliedMigration[],
): Migration[] {
  applied.forEach((record, i) => {
    const migration = migrations[i];
    if (!migration) {
      throw new Error(
        `Production has a migration that is not in the repository: ${record.hash}`,
      );
    }
    if (
      migration.hash !== record.hash ||
      migration.createdAt !== record.createdAt
    ) {
      throw new Error(
        `Production history does not match the repository at ${migration.tag}. It was skipped or edited after being applied.`,
      );
    }
  });
  return migrations.slice(applied.length);
}

// D1 では PRAGMA foreign_keys=OFF が効かず、DROP TABLE が ON DELETE CASCADE で
// 参照元の行まで消す。drizzle-kit は 1 文ずつ送るので、テーブルを作り直している
// 間に書き込まれた行も失われる
export function assertNoTableDrop(migrations: Migration[]): void {
  const dropping = migrations.filter(({ sql }) =>
    /\bDROP\s+TABLE\b/i.test(sql),
  );
  if (dropping.length > 0) {
    throw new Error(
      `${dropping.map(({ tag }) => tag).join(', ')} drops a table and must be applied by hand. See SETUP.md.`,
    );
  }
}
