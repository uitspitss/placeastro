import { placeImages } from '@placeastro/database';
import { objectNumberSchema } from '@placeastro/shared';
import { drizzle } from 'drizzle-orm/d1';
import { migrate } from 'drizzle-orm/d1/migrator';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type PlatformProxy, getPlatformProxy } from 'wrangler';
import { createD1ImageCatalogue } from './d1-image-catalogue';
import type { ImageCatalogue, PlaceImage } from './image-catalogue';
import { createMemoryImageCatalogue } from './memory-image-catalogue';

const MIGRATIONS = new URL(
  '../../../../packages/database/drizzle',
  import.meta.url,
).pathname;

const objectNumber = (catalogue: string, catalogueNumber: string) =>
  objectNumberSchema.parse({ catalogue, catalogueNumber });

const orion = {
  ...objectNumber('M', '42'),
  url: 'https://img.example/orion.jpg',
  credits: 'NASA',
  sourceUrl: 'https://nasa.example/orion',
};

const placeImage = (id: string, createdAt: string): PlaceImage => ({
  ...orion,
  id,
  url: `https://img.example/${id}.jpg`,
  createdAt,
  updatedAt: createdAt,
  deletedAt: null,
});

type OpenImageCatalogue = (images?: PlaceImage[]) => Promise<ImageCatalogue>;

function imageCatalogueContract(open: OpenImageCatalogue) {
  it('登録した画像を天体の番号で検索できる', async () => {
    const imageCatalogue = await open();
    await imageCatalogue.register(orion);
    expect(
      await imageCatalogue.findByObjectNumber(objectNumber('M', '42')),
    ).toMatchObject(orion);
  });

  it.each([
    ['カタログだけ', 'M', '43'],
    ['番号だけ', 'NGC', '42'],
  ])('%sが一致する画像は返さない', async (_, code, number) => {
    const imageCatalogue = await open();
    await imageCatalogue.register(orion);
    expect(
      await imageCatalogue.findByObjectNumber(objectNumber(code, number)),
    ).toBeUndefined();
  });

  it('一覧は登録の新しい順に、すべての項目を返す', async () => {
    const oldest = placeImage('oldest', '2024-01-01 00:00:00');
    const middle = placeImage('middle', '2024-01-01 00:00:01');
    const newest = placeImage('newest', '2024-01-02 00:00:00');
    // 保存した順とも、その逆とも違う並びにしておく
    const imageCatalogue = await open([middle, newest, oldest]);
    expect(await imageCatalogue.list()).toEqual([newest, middle, oldest]);
  });

  it('登録した画像には今の日時が付き、その位置に並ぶ', async () => {
    const past = placeImage('past', '2024-01-01 00:00:00');
    const future = placeImage('future', '2999-01-01 00:00:00');
    const imageCatalogue = await open([past, future]);
    await imageCatalogue.register(orion);

    const images = await imageCatalogue.list();
    expect(images.map(({ url }) => url)).toEqual([
      future.url,
      orion.url,
      past.url,
    ]);
    expect(images[1]).toEqual({
      ...orion,
      id: expect.any(String),
      createdAt: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/),
      updatedAt: expect.stringMatching(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/),
      deletedAt: null,
    });
  });
}

describe('メモリーの画像カタログ', () => {
  imageCatalogueContract(async (images) => createMemoryImageCatalogue(images));
});

describe('D1 の画像カタログ', () => {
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
    await drizzle(platform.env.DB).delete(placeImages);
  });

  imageCatalogueContract(async (images = []) => {
    const db = drizzle(platform.env.DB);
    for (const image of images) await db.insert(placeImages).values(image);
    return createD1ImageCatalogue(platform.env.DB);
  });

  it('一覧は天体の番号が不正な行だけを除く', async () => {
    const valid = placeImage('valid', '2024-01-01 00:00:00');
    const db = drizzle(platform.env.DB);
    await db
      .insert(placeImages)
      .values([
        { ...valid, id: 'unknown-catalogue', catalogue: 'PGC' },
        valid,
        { ...valid, id: 'empty-number', catalogueNumber: '' },
      ]);
    expect(await createD1ImageCatalogue(platform.env.DB).list()).toEqual([
      valid,
    ]);
  });
});
