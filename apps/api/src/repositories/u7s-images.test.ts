import { u7sImages } from '@placeastro/database';
import { objectNumberSchema } from '@placeastro/shared';
import { drizzle } from 'drizzle-orm/d1';
import { migrate } from 'drizzle-orm/d1/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type PlatformProxy, getPlatformProxy } from 'wrangler';
import { createD1U7sImages } from './d1-u7s-images';
import { createMemoryU7sImages } from './memory-u7s-images';
import type { U7sImage, U7sImages } from './u7s-images';

const MIGRATIONS = new URL(
  '../../../../packages/database/drizzle',
  import.meta.url,
).pathname;

const objectNumber = (catalogue: string, catalogueNumber: string) =>
  objectNumberSchema.parse({ catalogue, catalogueNumber });

const m45 = objectNumber('M', '45');

const image = (number: string, registeredAt: string): U7sImage => ({
  ...objectNumber('M', number),
  objectKey: `M/${number}/original`,
  registeredAt,
});

function u7sImagesContract(open: (images?: U7sImage[]) => Promise<U7sImages>) {
  it('登録した画像を天体の番号で検索できる', async () => {
    const images = await open();
    await images.register({ ...m45, objectKey: 'M/45/a' });
    expect(await images.findByObjectNumber(m45)).toEqual({
      ...m45,
      objectKey: 'M/45/a',
      registeredAt: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/),
    });
    expect(
      await images.findByObjectNumber(objectNumber('NGC', '45')),
    ).toBeUndefined();
    expect(
      await images.findByObjectNumber(objectNumber('M', '46')),
    ).toBeUndefined();
  });

  it('同じ番号で登録すると差し替わり、登録日時も新しくなる', async () => {
    const old = image('45', '2024-01-01 00:00:00');
    const images = await open([old, image('46', '2024-01-02 00:00:00')]);
    await images.register({ ...m45, objectKey: 'M/45/better' });

    const list = await images.list();
    expect(list.map(({ objectKey }) => objectKey)).toEqual([
      'M/45/better',
      'M/46/original',
    ]);
    expect(list[0]?.registeredAt).not.toBe(old.registeredAt);
  });

  it('一覧は登録の新しい順に返す', async () => {
    const oldest = image('1', '2024-01-01 00:00:00');
    const middle = image('2', '2024-01-01 00:00:01');
    const newest = image('3', '2024-01-02 00:00:00');
    const images = await open([middle, newest, oldest]);
    expect(await images.list()).toEqual([newest, middle, oldest]);
  });
}

describe('メモリーの U7S', () => {
  u7sImagesContract(async (images) => createMemoryU7sImages(images));
});

describe('D1 の U7S', () => {
  let platform: PlatformProxy<{ DB: D1Database }>;

  beforeAll(async () => {
    platform = await getPlatformProxy({
      configPath: new URL('../../wrangler.jsonc', import.meta.url).pathname,
      // 既定では開発用の .wrangler/state を開くので、ディスクに置かない
      persist: false,
      remoteBindings: false,
      envFiles: [],
    });
    await migrate(drizzle(platform.env.DB), { migrationsFolder: MIGRATIONS });
  }, 30_000);

  afterAll(() => platform?.dispose());

  beforeEach(async () => {
    await drizzle(platform.env.DB).delete(u7sImages);
  });

  u7sImagesContract(async (images = []) => {
    const db = drizzle(platform.env.DB);
    for (const row of images) await db.insert(u7sImages).values(row);
    return createD1U7sImages(platform.env.DB);
  });

  it('一覧は天体の番号が不正な行だけを除く', async () => {
    const valid = image('45', '2024-01-01 00:00:00');
    await drizzle(platform.env.DB)
      .insert(u7sImages)
      .values([{ ...valid, catalogue: 'PGC' }, valid]);
    expect(await createD1U7sImages(platform.env.DB).list()).toEqual([valid]);
  });
});
