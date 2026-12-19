import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from './index';

const orion = {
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

const ngc42 = {
  ...orion,
  id: 'ngc42',
  url: 'https://img.example/ngc42.jpg',
  catalogue: 'NGC',
};

// 番号の形式を厳しくしていないことを見るため、数字でない番号を登録しておく
const nonNumeric = {
  ...orion,
  id: 'non-numeric',
  url: 'https://img.example/non-numeric.jpg',
  catalogueNumber: '42-a b',
};

const images = [orion, ngc42, nonNumeric];

/** バインドされた値（カタログ、番号）に一致する行を返す。値がなければ全件 */
const d1 = {
  prepare: () => {
    let params: unknown[] = [];
    const statement = {
      bind: (...values: unknown[]) => {
        params = values;
        return statement;
      },
      raw: async () =>
        images
          .filter(
            (image) =>
              params.length === 0 ||
              (image.catalogue === params[0] &&
                image.catalogueNumber === params[1]),
          )
          .map((image) => Object.values(image)),
    };
    return statement;
  },
};

const env = {
  DB: d1,
  CORS_ORIGIN: 'http://localhost:3000',
  UMAMI_HOST: 'https://umami.example',
  UMAMI_WEBSITE_ID: 'website',
} as unknown as Cloudflare.Env;

const ctx = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
} as unknown as ExecutionContext;

const send = (path: string, init?: RequestInit) =>
  app.fetch(new Request(`http://localhost${path}`, init), env, ctx);

async function rpc(procedure: string, input?: unknown) {
  const res = await send(`/api/rpc/placeImages/${procedure}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ json: input }),
  });
  const { json } = (await res.json()) as { json: unknown };
  return { status: res.status, json };
}

beforeEach(() => {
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
    const res = await send(path);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(url);
  });

  it.each(['/m/42/info', '/M/42/info'])('%s は M42 を返す', async (path) => {
    expect(await (await send(path)).json()).toEqual({
      credit: 'NASA',
      sourceUrl: 'https://nasa.example/orion',
      name: 'M42',
    });
  });

  it.each(['/ic/434', '/ic/434/info'])(
    '対応していないカタログの %s は 400 を返す',
    async (path) => {
      const res = await send(path);
      expect(res.status).toBe(400);
      expect(await res.text()).toBe('Unknown catalogue: IC');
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
    expect(await rpc('getByKey', { key })).toEqual({
      status: 200,
      json: image,
    });
  });

  it.each(['IC/434', 'M42', 'M/', '/42', ''])(
    'getByKey は不正なキー "%s" を BAD_REQUEST にする',
    async (key) => {
      const res = await rpc('getByKey', { key });
      expect(res.status).toBe(400);
      expect(res.json).toMatchObject({ code: 'BAD_REQUEST' });
    },
  );

  it('list は登録済みの画像の項目をすべて返す', async () => {
    expect(await rpc('list')).toEqual({ status: 200, json: images });
  });
});
