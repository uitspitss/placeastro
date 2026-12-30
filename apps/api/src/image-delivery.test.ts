import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { PlaceImage } from './repositories/image-catalogue';
import { createMemoryCommonNames } from './repositories/memory-common-names';
import { createMemoryImageCatalogue } from './repositories/memory-image-catalogue';
import { createMemoryU7sImages } from './repositories/memory-u7s-images';

const SOURCE = 'https://img.example/orion.jpg';

const orion: PlaceImage = {
  id: 'orion',
  url: SOURCE,
  credits: 'NASA',
  sourceUrl: 'https://nasa.example/orion',
  catalogue: 'M',
  catalogueNumber: '42',
  createdAt: '2024-01-01 00:00:00',
  updatedAt: '2024-01-01 00:00:00',
  deletedAt: null,
};

const imageRoutes = ['/m/42', '/random'];

const jpeg = () =>
  new Response('image', { headers: { 'Content-Type': 'image/jpeg' } });

const workingCache = () => ({
  match: async (): Promise<Response | undefined> => undefined,
  put: async () => {},
});

type Setup = {
  credits?: string;
  imgix?: () => Response | Promise<Response>;
  cacheStorage?: object;
};

/** Sentry SDK はモックせず、外へ出ていく envelope を fetch で受けて数える */
function setup({
  credits = orion.credits,
  imgix = jpeg,
  cacheStorage = { default: workingCache() },
}: Setup = {}) {
  const imgixUrls: URL[] = [];
  const envelopes: string[] = [];
  vi.stubGlobal('caches', cacheStorage);
  vi.stubGlobal(
    'fetch',
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.hostname === 'img.example') {
        imgixUrls.push(url);
        return imgix();
      }
      if (url.hostname === 'sentry.example') {
        envelopes.push(await new Response(init?.body).text());
      }
      return new Response('{}');
    },
  );

  const app = createApp(() => ({
    imageCatalogue: createMemoryImageCatalogue([{ ...orion, credits }]),
    commonNames: createMemoryCommonNames(),
    u7sImages: createMemoryU7sImages(),
  }));
  const env = {
    SENTRY_DSN: 'https://key@sentry.example/1',
    CORS_ORIGIN: 'http://localhost:3000',
    UMAMI_HOST: 'https://umami.example',
    UMAMI_WEBSITE_ID: 'website',
  } as unknown as Cloudflare.Env;

  const send = async (path: string) => {
    const pending: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (promise: Promise<unknown>) => pending.push(promise),
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext;
    const res = await app.fetch(
      new Request(`http://localhost${path}`),
      env,
      ctx,
    );
    const body = await res.text();
    // 待っている間に flush などが waitUntil を積み足す
    for (let i = 0; i < pending.length; i++) await pending[i];
    return {
      status: res.status,
      contentType: res.headers.get('Content-Type'),
      body,
    };
  };

  return {
    send,
    imgixUrls,
    sentryErrors: () =>
      envelopes.filter((envelope) => envelope.includes('"type":"event"')),
  };
}

const deliveredImage = {
  status: 200,
  contentType: 'image/jpeg',
  body: 'image',
};

beforeEach(() => {
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation(() => {});
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(imageRoutes)('%s のクレジット', (path) => {
  it.each([
    [
      '日本語',
      '国立天文台 すばる望遠鏡',
      'Y3JlZGl0OiDlm73nq4vlpKnmloflj7Ag44GZ44Gw44KL5pyb6YGg6Y-h',
    ],
    ['é', 'José', 'Y3JlZGl0OiBKb3PDqQ'],
    [
      'base64 で + と / と = になる文字',
      'a>>>???~~~ é',
      'Y3JlZGl0OiBhPj4-Pz8_fn5-IMOp',
    ],
    ['ASCII', 'NASA', 'Y3JlZGl0OiBOQVNB'],
  ])(
    '%s を UTF-8 の URL-safe base64 で imgix に渡す',
    async (_, credits, txt64) => {
      const { send, imgixUrls } = setup({ credits });
      expect(await send(path)).toEqual(deliveredImage);
      expect(imgixUrls.map((url) => url.searchParams.get('txt64'))).toEqual([
        txt64,
      ]);
      expect(Buffer.from(txt64, 'base64url').toString('utf8')).toBe(
        `credit: ${credits}`,
      );
    },
  );
});

describe.each(imageRoutes)('%s の寸法', (path) => {
  it.each([
    ['', 'w=400&h=400'],
    ['?w=600&h=480', 'w=600&h=480'],
    ['?w=600', 'w=600&h=400'],
    ['?h=480', 'w=400&h=480'],
    ['?w=1&h=2000', 'w=1&h=2000'],
  ])('"%s" を %s として imgix に渡す', async (query, dimensions) => {
    const { send, imgixUrls } = setup();
    await send(`${path}${query}`);
    expect(imgixUrls.map(String)).toEqual([
      `${SOURCE}?txt64=Y3JlZGl0OiBOQVNB&txt-color=FFFFFF&txt-shad=5&txt-fit=max&fit=fillmax&fill=blur&${dimensions}`,
    ]);
  });

  it.each(['w=0', 'w=2001', 'h=-1', 'h=1.5', 'w=abc', 'w=', 'w=1e2'])(
    '範囲外の寸法 %s は 400 を返し、imgix に取りに行かない',
    async (query) => {
      const { send, imgixUrls } = setup();
      expect(await send(`${path}?${query}`)).toMatchObject({
        status: 400,
        body: 'w and h must be integers between 1 and 2000',
      });
      expect(imgixUrls).toHaveLength(0);
    },
  );
});

const INTERNAL_DETAIL = 'connection reset by 10.0.0.1';

const brokenBody = () =>
  new Response(
    new ReadableStream({
      pull() {
        throw new TypeError(INTERNAL_DETAIL);
      },
    }),
    { headers: { 'Content-Type': 'image/jpeg' } },
  );

describe.each(imageRoutes)('%s の上流の障害', (path) => {
  it.each<[string, () => Response | Promise<Response>, string]>([
    [
      'imgix が 500 を返す',
      () => new Response(INTERNAL_DETAIL, { status: 500 }),
      '500',
    ],
    [
      'imgix が 503 を返す',
      () => new Response(INTERNAL_DETAIL, { status: 503 }),
      '503',
    ],
    [
      '通信に失敗する',
      () => Promise.reject(new TypeError(INTERNAL_DETAIL)),
      INTERNAL_DETAIL,
    ],
    ['本文の途中で通信が切れる', brokenBody, INTERNAL_DETAIL],
    [
      '成功応答に Content-Type がない',
      () => new Response(new Uint8Array([1])),
      'Content-Type',
    ],
  ])(
    '%s と、定型文の 502 を返し、Sentry に 1 回だけ記録する',
    async (_, imgix, recorded) => {
      const { send, imgixUrls, sentryErrors } = setup({ imgix });
      expect(await send(path)).toMatchObject({
        status: 502,
        body: 'Bad Gateway',
      });
      expect(imgixUrls).toHaveLength(1);
      expect(sentryErrors()).toHaveLength(1);
      expect(sentryErrors()[0]).toContain(recorded);
    },
  );

  it.each([400, 403, 404, 429])(
    'imgix が %i を返すと 404 を返し、Sentry に記録しない',
    async (status) => {
      const { send, sentryErrors } = setup({
        imgix: () => new Response(INTERNAL_DETAIL, { status }),
      });
      const res = await send(path);
      expect(res.status).toBe(404);
      expect(res.body).not.toContain(INTERNAL_DETAIL);
      expect(sentryErrors()).toHaveLength(0);
    },
  );
});

const fail = () => {
  throw new Error('cache is broken');
};

describe.each(imageRoutes)('%s のエッジキャッシュ', (path) => {
  it.each<[string, object]>([
    [
      'キャッシュを開けなくても',
      Object.defineProperty({}, 'default', { get: fail }),
    ],
    [
      '読み取りが reject しても',
      { default: { ...workingCache(), match: async () => fail() } },
    ],
    [
      '保存が同期的に throw しても',
      { default: { ...workingCache(), put: fail } },
    ],
    [
      '保存が reject しても',
      { default: { ...workingCache(), put: async () => fail() } },
    ],
  ])(
    '%s画像を返し、imgix からの取得は 1 回だけにする',
    async (_, cacheStorage) => {
      const { send, imgixUrls, sentryErrors } = setup({ cacheStorage });
      expect(await send(path)).toEqual(deliveredImage);
      expect(imgixUrls).toHaveLength(1);
      expect(sentryErrors()).toHaveLength(0);
    },
  );

  it('保存した画像を、次からは imgix に取りに行かず返す', async () => {
    const stored = new Map<string, Response>();
    const { send, imgixUrls } = setup({
      cacheStorage: {
        default: {
          match: async ({ url }: Request) => stored.get(url)?.clone(),
          put: async ({ url }: Request, res: Response) => {
            stored.set(url, res);
          },
        },
      },
    });
    expect(await send(path)).toEqual(deliveredImage);
    expect(await send(path)).toEqual(deliveredImage);
    expect(imgixUrls).toHaveLength(1);
    expect(
      [...stored.values()].map((res) => res.headers.get('Cache-Control')),
    ).toEqual(['public, s-maxage=3600']);
  });

  it('障害の応答は保存しない', async () => {
    const put = vi.fn(async () => {});
    const { send } = setup({
      imgix: () => new Response(null, { status: 503 }),
      cacheStorage: { default: { ...workingCache(), put } },
    });
    expect((await send(path)).status).toBe(502);
    expect(put).not.toHaveBeenCalled();
  });
});
