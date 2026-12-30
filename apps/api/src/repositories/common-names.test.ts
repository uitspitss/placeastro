import { objectCommonNames } from '@placeastro/database';
import { objectNumberSchema } from '@placeastro/shared';
import { drizzle } from 'drizzle-orm/d1';
import { migrate } from 'drizzle-orm/d1/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type PlatformProxy, getPlatformProxy } from 'wrangler';
import type { CommonName, CommonNames } from './common-names';
import { createD1CommonNames } from './d1-common-names';
import { createMemoryCommonNames } from './memory-common-names';

const MIGRATIONS = new URL(
  '../../../../packages/database/drizzle',
  import.meta.url,
).pathname;

const objectNumber = (catalogue: string, catalogueNumber: string) =>
  objectNumberSchema.parse({ catalogue, catalogueNumber });

const orion: CommonName = {
  ...objectNumber('M', '42'),
  commonName: 'Orion Nebula',
};

function commonNamesContract(
  open: (names?: CommonName[]) => Promise<CommonNames>,
) {
  it('保存した通称を天体の番号で検索できる', async () => {
    const names = await open();
    await names.save(orion);
    expect(await names.findByObjectNumber(orion)).toBe('Orion Nebula');
    expect(await names.list()).toEqual([orion]);
  });

  it.each([
    ['カタログだけ', 'M', '43'],
    ['番号だけ', 'NGC', '42'],
  ])('%sが一致する通称は返さない', async (_, catalogue, number) => {
    const names = await open([orion]);
    expect(
      await names.findByObjectNumber(objectNumber(catalogue, number)),
    ).toBeUndefined();
  });

  it('同じ番号で保存すると上書きし、ほかの通称は変えない', async () => {
    const eagle = { ...objectNumber('M', '16'), commonName: 'Eagle Nebula' };
    const names = await open([orion, eagle]);
    await names.save({ ...orion, commonName: 'Great Orion Nebula' });
    expect(await names.findByObjectNumber(orion)).toBe('Great Orion Nebula');
    expect(await names.findByObjectNumber(eagle)).toBe('Eagle Nebula');
    expect(await names.list()).toHaveLength(2);
  });
}

describe('メモリーの通称', () => {
  commonNamesContract(async (names) => createMemoryCommonNames(names));
});

describe('D1 の通称', () => {
  let platform: PlatformProxy<{ DB: D1Database }>;
  let migrated: CommonName[];

  beforeAll(async () => {
    platform = await getPlatformProxy({
      configPath: new URL('../../wrangler.jsonc', import.meta.url).pathname,
      // 既定では開発用の .wrangler/state を開くので、ディスクに置かない
      persist: false,
      remoteBindings: false,
      envFiles: [],
    });
    await migrate(drizzle(platform.env.DB), { migrationsFolder: MIGRATIONS });
    migrated = await createD1CommonNames(platform.env.DB).list();
  }, 30_000);

  afterAll(() => platform?.dispose());

  beforeEach(async () => {
    await drizzle(platform.env.DB).delete(objectCommonNames);
  });

  commonNamesContract(async (names = []) => {
    const db = drizzle(platform.env.DB);
    for (const row of names) await db.insert(objectCommonNames).values(row);
    return createD1CommonNames(platform.env.DB);
  });

  it('マイグレーションで M の通称が入る', () => {
    expect(migrated).toContainEqual(orion);
    // SQL の引用符のエスケープ
    expect(migrated).toContainEqual({
      ...objectNumber('M', '81'),
      commonName: "Bode's Galaxy",
    });
    expect(new Set(migrated.map(({ catalogue }) => catalogue))).toEqual(
      new Set(['M']),
    );
  });
});
