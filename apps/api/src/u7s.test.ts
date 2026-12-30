import { objectNumberSchema } from '@placeastro/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { PlaceImage } from './repositories/image-catalogue';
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

const pleiades: U7sImage = {
  ...objectNumberSchema.parse({ catalogue: 'M', catalogueNumber: '45' }),
  objectKey: 'M/45/original',
  registeredAt: '2024-01-01 00:00:00',
};

const orion: PlaceImage = {
  ...objectNumberSchema.parse({ catalogue: 'M', catalogueNumber: '42' }),
  id: 'orion',
  url: 'https://img.example/orion.jpg',
  credits: 'NASA',
  sourceUrl: 'https://nasa.example/orion',
  createdAt: '2024-01-01 00:00:00',
  updatedAt: '2024-01-01 00:00:00',
  deletedAt: null,
};

type Setup = {
  u7s?: U7sImage[];
  others?: PlaceImage[];
  /** バケットにあるオブジェクトキー */
  stored?: string[];
  transformError?: Error;
  putError?: Error;
};

function setup({
  u7s = [pleiades],
  others = [],
  stored = [pleiades.objectKey],
  transformError,
  putError,
}: Setup = {}) {
  const transforms: { source: string; transform: unknown; output: unknown }[] =
    [];

  // 中身はオブジェクトキーと同じにして、どの元画像が使われたかを見分ける
  const bucket = new Map(stored.map((key) => [key, key]));
  const stores = {
    imageCatalogue: createMemoryImageCatalogue(others),
    u7sImages: createMemoryU7sImages(u7s),
    commonNames: createMemoryCommonNames(),
  };
  const app = createApp(() => stores);

  const env = {
    CORS_ORIGIN: 'http://localhost:3000',
    UMAMI_HOST: 'https://umami.example',
    UMAMI_WEBSITE_ID: 'website',
    U7S_R2: {
      get: async (key: string) =>
        bucket.has(key) ? { body: new Response(bucket.get(key)).body } : null,
      put: async (key: string, body: ReadableStream) => {
        if (putError) throw putError;
        bucket.set(key, await new Response(body).text());
      },
    },
    IMAGES: {
      input: (body: ReadableStream) => ({
        transform: (transform: unknown) => ({
          output: async (output: unknown) => {
            if (transformError) throw transformError;
            const source = await new Response(body).text();
            transforms.push({ source, transform, output });
            return {
              response: () =>
                new Response(source, {
                  headers: { 'Content-Type': 'image/jpeg' },
                }),
            };
          },
        }),
      }),
    },
  } as unknown as Cloudflare.Env;

  const ctx = {
    waitUntil: () => {},
    passThroughOnException: () => {},
    props: {},
  } as unknown as ExecutionContext;

  const send = (path: string, init?: RequestInit) =>
    app.fetch(new Request(`http://localhost${path}`, init), env, ctx);

  const rpc = async (procedure: string, input?: unknown) => {
    const res = await send(`/api/rpc/u7sImages/${procedure}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ json: input }),
    });
    const { json } = (await res.json()) as { json: unknown };
    return { status: res.status, json };
  };

  return { send, rpc, transforms, bucket };
}

beforeEach(() => {
  session.current = { user: {}, session: {} };
  for (const level of ['log', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation(() => {});
  }
  vi.stubGlobal('caches', {
    default: { match: async () => undefined, put: async () => {} },
  });
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response('imgix', { headers: { 'Content-Type': 'image/png' } }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('U7S の画像配信', () => {
  it.each(['/u7s/m/45', '/U7S/M/45'])(
    '%s は元画像を JPEG に変換して返す',
    async (path) => {
      const { send, transforms } = setup();
      const res = await send(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('image/jpeg');
      expect(await res.text()).toBe(pleiades.objectKey);
      expect(transforms).toEqual([
        {
          source: pleiades.objectKey,
          transform: { width: 400, height: 400, fit: 'cover' },
          output: { format: 'image/jpeg' },
        },
      ]);
    },
  );

  it.each([
    ['?w=720&h=480', 720, 480],
    ['?w=1', 1, 400],
    ['?h=2000', 400, 2000],
  ])('%s を %i x %i として変換する', async (query, width, height) => {
    const { send, transforms } = setup();
    await send(`/u7s/m/45${query}`);
    expect(transforms[0]?.transform).toEqual({ width, height, fit: 'cover' });
  });

  it.each(['w=0', 'w=2001', 'h=-1', 'h=1.5', 'w=abc', 'w=', 'w=1e2'])(
    '範囲外の寸法 %s は 400 を返し、変換しない',
    async (query) => {
      const { send, transforms } = setup();
      expect((await send(`/u7s/m/45?${query}`)).status).toBe(400);
      expect(transforms).toHaveLength(0);
    },
  );

  it.each([
    ['/u7s/m/46', 404],
    ['/u7s/m/46/info', 404],
    ['/u7s/pgc/45', 400],
    ['/u7s/pgc/45/info', 400],
  ])('%s は %i を返す', async (path, status) => {
    const { send } = setup();
    expect((await send(path)).status).toBe(status);
  });

  it('U7S の画像は /m/45 では返さない', async () => {
    const { send } = setup();
    expect((await send('/m/45')).status).toBe(404);
  });

  it('info はクレジットと出典を null で返す', async () => {
    const { send } = setup();
    expect(await (await send('/u7s/m/45/info')).json()).toEqual({
      name: 'M45',
      credit: null,
      sourceUrl: null,
      commonName: null,
    });
  });

  it.each<[string, Setup]>([
    ['元画像がバケットにない', { stored: [] }],
    ['変換に失敗する', { transformError: new Error('9422 quota exceeded') }],
  ])('%sと、定型文の 502 を返す', async (_, options) => {
    const { send } = setup(options);
    const res = await send('/u7s/m/45');
    expect(res.status).toBe(502);
    expect(await res.text()).toBe('Bad Gateway');
  });
});

describe('/random と U7S', () => {
  it('U7S もほかの画像も候補にする', async () => {
    const { send } = setup({ others: [orion] });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(await (await send('/random')).text()).toBe('imgix');
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    expect(await (await send('/random')).text()).toBe(pleiades.objectKey);
  });

  it('U7S で返せない寸法なら U7S を候補から外す', async () => {
    const { send, transforms } = setup({ others: [orion] });
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    const res = await send('/random?w=3000');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('imgix');
    expect(transforms).toHaveLength(0);
  });
});

describe('U7S の oRPC', () => {
  it('list は元画像のオブジェクトキーを出さない', async () => {
    const { rpc } = setup();
    expect(await rpc('list')).toEqual({
      status: 200,
      json: [
        {
          catalogue: 'M',
          catalogueNumber: '45',
          registeredAt: pleiades.registeredAt,
          commonName: null,
        },
      ],
    });
  });
});

describe('U7S の登録', () => {
  const jpeg = (size = 3): RequestInit => ({
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(size) },
    body: 'new',
  });

  it('元画像を保存して登録し、その画像を配信する', async () => {
    const { send, bucket } = setup({ u7s: [], stored: [] });
    expect((await send('/api/u7s-images/sh2/155', jpeg())).status).toBe(204);

    expect([...bucket.keys()]).toEqual([
      expect.stringMatching(/^SH2\/155\/[0-9a-f-]{36}$/),
    ]);
    expect(await (await send('/u7s/sh2/155')).text()).toBe('new');
    expect(await (await send('/u7s/sh2/155/info')).json()).toMatchObject({
      name: 'Sh2-155',
    });
  });

  it('番号の前後の空白を除いて登録する', async () => {
    const { send } = setup({ u7s: [], stored: [] });
    await send('/api/u7s-images/m/%2045%20', jpeg());
    expect((await send('/u7s/m/45')).status).toBe(200);
  });

  it('登録済みの番号は、差し替えを明示しない限り 409 で断る', async () => {
    const { send, bucket } = setup();
    expect((await send('/api/u7s-images/m/45', jpeg())).status).toBe(409);
    expect(bucket.size).toBe(1);
    expect(await (await send('/u7s/m/45')).text()).toBe(pleiades.objectKey);
  });

  it('差し替えると新しい画像を配信し、古い元画像は残す', async () => {
    const { send, bucket } = setup();
    const res = await send('/api/u7s-images/m/45?replace=true', jpeg());
    expect(res.status).toBe(204);
    expect(await (await send('/u7s/m/45')).text()).toBe('new');
    expect(bucket.has(pleiades.objectKey)).toBe(true);
    expect(bucket.size).toBe(2);
  });

  it('元画像の保存に失敗したら、登録を変えない', async () => {
    const { send } = setup({ putError: new Error('R2 is down') });
    const res = await send('/api/u7s-images/m/45?replace=true', jpeg());
    expect(res.status).toBe(502);
    expect(await (await send('/u7s/m/45')).text()).toBe(pleiades.objectKey);
  });

  const withHeaders = (headers: Record<string, string>): RequestInit => ({
    method: 'PUT',
    headers,
    body: 'new',
  });

  it.each<[string, string, RequestInit, number]>([
    ['対応していないカタログ', '/api/u7s-images/pgc/1', jpeg(), 400],
    ['空の番号', '/api/u7s-images/m/%20', jpeg(), 400],
    ['20 MB 超', '/api/u7s-images/m/1', jpeg(20_000_001), 413],
    ['空のファイル', '/api/u7s-images/m/1', jpeg(0), 400],
    [
      '大きさが不明',
      '/api/u7s-images/m/1',
      withHeaders({ 'Content-Type': 'image/jpeg' }),
      411,
    ],
    [
      'TIFF',
      '/api/u7s-images/m/1',
      withHeaders({ 'Content-Type': 'image/tiff', 'Content-Length': '3' }),
      415,
    ],
  ])('%sは保存せずに断る', async (_, path, init, status) => {
    const { send, bucket } = setup({ u7s: [], stored: [] });
    expect((await send(path, init)).status).toBe(status);
    expect(bucket.size).toBe(0);
  });

  it('未認証なら 401 を返し、保存しない', async () => {
    session.current = null;
    const { send, bucket } = setup({ u7s: [], stored: [] });
    expect((await send('/api/u7s-images/m/45', jpeg())).status).toBe(401);
    expect(bucket.size).toBe(0);
  });
});
