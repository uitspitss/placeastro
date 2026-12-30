import { objectNumberSchema } from '@placeastro/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type {
  ImageCatalogue,
  PlaceImage,
} from './repositories/image-catalogue';
import { createMemoryCommonNames } from './repositories/memory-common-names';
import { createMemoryImageCatalogue } from './repositories/memory-image-catalogue';
import { createMemoryU7sImages } from './repositories/memory-u7s-images';
import type { U7sImage } from './repositories/u7s-images';

const session = vi.hoisted(() => ({
  current: null as null | { user: object; session: object },
}));

vi.mock('./lib/auth', () => ({
  createAuth: () => ({ api: { getSession: async () => session.current } }),
}));

const orion: PlaceImage = {
  id: 'orion',
  url: 'https://img.example/orion.jpg',
  credits: 'NASA',
  sourceUrl: 'https://nasa.example/orion',
  catalogue: 'M',
  catalogueNumber: '42',
  createdAt: '2024-01-02 00:00:00',
  updatedAt: '2024-01-02 00:00:00',
  deletedAt: null,
};

const ngc42: PlaceImage = {
  ...orion,
  id: 'ngc42',
  url: 'https://img.example/ngc42.jpg',
  catalogue: 'NGC',
  createdAt: '2024-01-01 00:00:01',
};

// 番号の形式を厳しくしていないことを見るため、数字でない番号を登録しておく
const nonNumeric: PlaceImage = {
  ...orion,
  id: 'non-numeric',
  url: 'https://img.example/non-numeric.jpg',
  catalogueNumber: '42-a b',
  createdAt: '2024-01-01 00:00:00',
};

// 保存した順を、新しい順ともその逆とも違えておく
const images = [ngc42, orion, nonNumeric];

const objectNumber = (catalogue: string, catalogueNumber: string) =>
  objectNumberSchema.parse({ catalogue, catalogueNumber });

const pleiades: U7sImage = {
  ...objectNumber('M', '45'),
  objectKey: 'M/45/original',
  registeredAt: '2024-01-01 00:00:00',
};

const env = {
  CORS_ORIGIN: 'http://localhost:3000',
  UMAMI_HOST: 'https://umami.example',
  UMAMI_WEBSITE_ID: 'website',
} as unknown as Cloudflare.Env;

const ctx = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
} as unknown as ExecutionContext;

function setup(
  imageCatalogue: ImageCatalogue = createMemoryImageCatalogue(images),
  u7s: U7sImage[] = [],
) {
  const commonNames = createMemoryCommonNames([
    { ...objectNumber('M', '42'), commonName: 'Orion Nebula' },
    { ...objectNumber('M', '45'), commonName: 'Pleiades' },
  ]);
  const app = createApp(() => ({
    imageCatalogue,
    u7sImages: createMemoryU7sImages(u7s),
    commonNames,
  }));

  const send = (path: string, init?: RequestInit) =>
    app.fetch(new Request(`http://localhost${path}`, init), env, ctx);

  const rpc = async (
    procedure: string,
    input?: unknown,
    router = 'placeImages',
  ) => {
    const res = await send(`/api/rpc/${router}/${procedure}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ json: input }),
    });
    const { json } = (await res.json()) as { json: unknown };
    return { status: res.status, json };
  };

  return { send, rpc };
}

beforeEach(() => {
  session.current = { user: {}, session: {} };
  for (const level of ['log', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation(() => {});
  }
  // 応答の本文を上流の URL にして、どの画像が選ばれたかを見分ける
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const { origin, pathname } = new URL(
      input instanceof Request ? input.url : input,
    );
    return new Response(`${origin}${pathname}`, {
      headers: { 'Content-Type': 'image/jpeg' },
    });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('画像ルートの天体の番号', () => {
  it.each([
    ['/M/42', orion.url],
    ['/m/42', orion.url],
    ['/NGC/42', ngc42.url],
    ['/nGc/42', ngc42.url],
    ['/m/42-a%20b', nonNumeric.url],
  ])('%s は %s を返す', async (path, url) => {
    const { send } = setup();
    const res = await send(path);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(url);
  });

  it.each(['/m/42/info', '/M/42/info'])('%s は M42 を返す', async (path) => {
    const { send } = setup();
    expect(await (await send(path)).json()).toEqual({
      credit: 'NASA',
      sourceUrl: 'https://nasa.example/orion',
      name: 'M42',
      commonName: 'Orion Nebula',
    });
  });

  it.each(['/pgc/434', '/pgc/434/info'])(
    '対応していないカタログの %s は 400 を返す',
    async (path) => {
      const { send } = setup();
      const res = await send(path);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe('Unknown catalogue: PGC');
    },
  );
});

describe('oRPC の天体の番号', () => {
  it.each([
    ['M/42', orion],
    ['m/42', orion],
    ['ngc/42', ngc42],
    ['M/42-a b', nonNumeric],
  ])('getByKey は %s の画像を返す', async (key, image) => {
    const { rpc } = setup();
    expect(await rpc('getByKey', { key })).toEqual({
      status: 200,
      json: image,
    });
  });

  it.each(['PGC/434', 'M42', 'M/', '/42', ''])(
    'getByKey は不正な天体の番号 "%s" を BAD_REQUEST にする',
    async (key) => {
      const { rpc } = setup();
      const res = await rpc('getByKey', { key });
      expect(res.status).toBe(400);
      expect(res.json).toMatchObject({ code: 'BAD_REQUEST' });
    },
  );
});

describe('画像カタログ', () => {
  it('/random は登録済みの画像のどれかを返す', async () => {
    const { send } = setup();
    for (const [random, image] of [
      [0, orion],
      [0.5, ngc42],
      [0.999, nonNumeric],
    ] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(random);
      const res = await send('/random');
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(image.url);
    }
  });

  it('1 枚も登録がないとき /random は 404 を返す', async () => {
    const { send } = setup(createMemoryImageCatalogue());
    expect((await send('/random')).status).toBe(404);
  });

  it.each(['/m/43', '/m/43/info'])(
    '登録がない天体の %s は 404 を返す',
    async (path) => {
      const { send } = setup();
      expect((await send(path)).status).toBe(404);
    },
  );

  it('list は登録済みの画像の項目をすべて、新しい順に返す', async () => {
    const { rpc } = setup();
    expect(await rpc('list')).toEqual({
      status: 200,
      json: [
        { ...orion, commonName: 'Orion Nebula' },
        { ...ngc42, commonName: null },
        { ...nonNumeric, commonName: null },
      ],
    });
  });

  it('create で登録した画像を配信できる', async () => {
    const { send, rpc } = setup(createMemoryImageCatalogue());
    const url = 'https://img.example/andromeda.jpg';
    const created = await rpc('create', {
      catalogue: 'M',
      catalogueNumber: '31',
      credits: 'ESA',
      sourceUrl: 'https://esa.example/andromeda',
      url,
    });
    expect(created.status).toBe(200);
    expect(await (await send('/m/31')).text()).toBe(url);
  });

  it.each([
    ['IC', '434', '/ic/434', 'IC434'],
    ['SH2', '155', '/sh2/155', 'Sh2-155'],
  ])(
    '%s %s を登録して配信できる',
    async (catalogue, catalogueNumber, path, name) => {
      const { send, rpc } = setup(createMemoryImageCatalogue());
      const created = await rpc('create', {
        ...orion,
        catalogue,
        catalogueNumber,
      });
      expect(created.status).toBe(200);
      expect(await (await send(path)).text()).toBe(orion.url);
      expect(await (await send(`${path}/info`)).json()).toMatchObject({ name });
    },
  );

  it('番号の前後の空白を除いて create する', async () => {
    const { send, rpc } = setup(createMemoryImageCatalogue());
    await rpc('create', { ...orion, catalogueNumber: ' 42 ' });
    expect((await send('/m/42')).status).toBe(200);
  });

  it('小文字のカタログで create すると、大文字で登録される', async () => {
    const { rpc } = setup(createMemoryImageCatalogue());
    const created = await rpc('create', { ...orion, catalogue: 'm' });
    expect(created.status).toBe(200);
    expect(await rpc('list')).toMatchObject({
      json: [{ catalogue: 'M', catalogueNumber: '42' }],
    });
  });

  it('対応していないカタログの create は BAD_REQUEST になり、登録されない', async () => {
    const { rpc } = setup(createMemoryImageCatalogue());
    expect(await rpc('create', { ...orion, catalogue: 'PGC' })).toMatchObject({
      status: 400,
      json: { code: 'BAD_REQUEST' },
    });
    expect(await rpc('list')).toEqual({ status: 200, json: [] });
  });

  it('保存先の障害で登録できないとき、create は定型文の 500 を返す', async () => {
    const { rpc } = setup({
      ...createMemoryImageCatalogue(),
      register: async () => {
        throw new Error('constraint violation');
      },
    });
    expect(await rpc('create', orion)).toMatchObject({
      status: 500,
      json: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      },
    });
  });
});

describe('通称', () => {
  it('通称のない天体の info は commonName を null で返す', async () => {
    const { send } = setup();
    expect(await (await send('/ngc/42/info')).json()).toMatchObject({
      name: 'NGC42',
      commonName: null,
    });
  });

  const save = (input: object) => setup().rpc('save', input, 'commonNames');

  it('保存した通称を、同じ天体の通常の画像と U7S の両方で返す', async () => {
    const { send, rpc } = setup(
      createMemoryImageCatalogue([{ ...orion, catalogueNumber: '45' }]),
      [pleiades],
    );
    const saved = await rpc(
      'save',
      {
        catalogue: 'm',
        catalogueNumber: ' 45 ',
        commonName: ' Seven Sisters ',
      },
      'commonNames',
    );
    expect(saved.status).toBe(200);

    const commonName = 'Seven Sisters';
    expect(await rpc('list')).toMatchObject({ json: [{ commonName }] });
    expect(await rpc('list', undefined, 'u7sImages')).toMatchObject({
      json: [{ commonName }],
    });
    for (const path of ['/m/45/info', '/u7s/m/45/info']) {
      expect(await (await send(path)).json()).toMatchObject({ commonName });
    }
  });

  it.each(['', '  ', 'a'.repeat(101)])(
    '"%s" は通称として保存しない',
    async (commonName) => {
      const res = await save({
        catalogue: 'M',
        catalogueNumber: '42',
        commonName,
      });
      expect(res.status).toBe(400);
    },
  );

  it('未認証なら保存しない', async () => {
    session.current = null;
    const res = await save({
      catalogue: 'M',
      catalogueNumber: '42',
      commonName: 'Orion',
    });
    expect(res.status).toBe(401);
  });
});
