import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { objectNumberSchema } from '@placeastro/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { PlaceImage } from './repositories/image-catalogue';
import { createMemoryImageCatalogue } from './repositories/memory-image-catalogue';
import { createMemoryU7sImages } from './repositories/memory-u7s-images';
import type { U7sImage } from './repositories/u7s-images';

const session = vi.hoisted(() => ({
  current: null as null | { user: object; session: object },
}));

vi.mock('./lib/auth', () => ({
  createAuth: () => ({ api: { getSession: async () => session.current } }),
}));

vi.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: vi.fn() }));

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

const UPLOAD_ID = '0b51e2f3-638d-4b87-82a3-30c6c317927e';

type Setup = {
  u7s?: U7sImage[];
  others?: PlaceImage[];
  /** バケットにあるオブジェクトキー */
  stored?: string[];
  transformError?: Error;
};

function setup({
  u7s = [pleiades],
  others = [],
  stored = [pleiades.objectKey],
  transformError,
}: Setup = {}) {
  const transforms: { source: string; transform: unknown; output: unknown }[] =
    [];

  const stores = {
    imageCatalogue: createMemoryImageCatalogue(others),
    u7sImages: createMemoryU7sImages(u7s),
  };
  const app = createApp(() => stores);

  const env = {
    CORS_ORIGIN: 'http://localhost:3000',
    UMAMI_HOST: 'https://umami.example',
    UMAMI_WEBSITE_ID: 'website',
    R2_ENDPOINT: 'https://r2.example',
    R2_ACCESS_KEY_ID: 'id',
    R2_SECRET_ACCESS_KEY: 'secret',
    U7S_R2_BUCKET: 'u7s-bucket',
    U7S_R2: {
      get: async (key: string) =>
        stored.includes(key) ? { body: new Response(key).body } : null,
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

  return { send, rpc, transforms };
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
        },
      ],
    });
  });

  it('アップロードしてから登録すると、その画像を配信する', async () => {
    vi.mocked(getSignedUrl).mockResolvedValue('https://signed.example');
    const { rpc, send } = setup({
      u7s: [],
      stored: [`SH2/155/${UPLOAD_ID}`],
    });
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(UPLOAD_ID);
    const number = { catalogue: 'sh2', catalogueNumber: '155' };

    expect(await rpc('getUploadUrl', number)).toEqual({
      status: 200,
      json: { uploadUrl: 'https://signed.example', uploadId: UPLOAD_ID },
    });
    expect(vi.mocked(getSignedUrl).mock.lastCall?.[1].input).toEqual({
      Bucket: 'u7s-bucket',
      Key: `SH2/155/${UPLOAD_ID}`,
    });

    expect(
      (await rpc('register', { ...number, uploadId: UPLOAD_ID })).status,
    ).toBe(200);
    expect((await send('/u7s/sh2/155')).status).toBe(200);
    expect(await (await send('/u7s/sh2/155/info')).json()).toMatchObject({
      name: 'Sh2-155',
    });
  });

  it('uploadId が UUID でない登録は BAD_REQUEST になる', async () => {
    const { rpc } = setup();
    const res = await rpc('register', {
      catalogue: 'M',
      catalogueNumber: '45',
      uploadId: '../other',
    });
    expect(res.status).toBe(400);
  });

  it.each(['getUploadUrl', 'register'])(
    '未認証の %s は UNAUTHORIZED になる',
    async (procedure) => {
      session.current = null;
      const { rpc } = setup();
      const res = await rpc(procedure, {
        catalogue: 'M',
        catalogueNumber: '45',
        uploadId: UPLOAD_ID,
      });
      expect(res.status).toBe(401);
    },
  );
});
