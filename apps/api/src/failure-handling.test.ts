import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from './index';

const D1_FAILURE = 'D1_ERROR: no such table: place_images';

function d1Stub(query: () => Promise<unknown[][]>) {
  const statement = { bind: () => statement, raw: query };
  return { prepare: () => statement };
}

const failingD1 = () =>
  d1Stub(async () => {
    throw new Error(D1_FAILURE);
  });

const emptyD1 = () => d1Stub(async () => []);

/** console に渡された値を、Error の cause や独自プロパティまで含めて文字列にする */
function dump(value: unknown): string {
  if (!(value instanceof Error)) return JSON.stringify(value) ?? '';
  return [value.stack, JSON.stringify(value), dump(value.cause)].join('\n');
}

/** Sentry SDK はモックせず、外へ出ていく envelope を fetch で受けて数える */
function setup(db: unknown) {
  const envelopes: string[] = [];
  const logs: string[] = [];
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => {
      logs.push(args.map(dump).join(' '));
    });
  }
  vi.stubGlobal(
    'fetch',
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('sentry.example')) {
        envelopes.push(await new Response(init?.body).text());
      }
      return new Response('{}');
    },
  );

  const env = {
    DB: db,
    SENTRY_DSN: 'https://key@sentry.example/1',
    CORS_ORIGIN: 'http://localhost:3000',
    UMAMI_HOST: 'https://umami.example',
    UMAMI_WEBSITE_ID: 'website',
  } as unknown as Cloudflare.Env;

  const send = async (path: string, init?: RequestInit) => {
    const pending: Promise<unknown>[] = [];
    const ctx = {
      waitUntil: (promise: Promise<unknown>) => pending.push(promise),
      passThroughOnException: () => {},
      props: {},
    } as unknown as ExecutionContext;
    const res = await app.fetch(
      new Request(`http://localhost${path}`, init),
      env,
      ctx,
    );
    const body = await res.text();
    // 待っている間に flush などが waitUntil を積み足す
    for (let i = 0; i < pending.length; i++) await pending[i];
    return { status: res.status, body };
  };

  const rpc = (procedure: string, input?: unknown, cookie = '') =>
    send(`/api/rpc/placeImages/${procedure}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ json: input }),
    });

  const sentryErrors = () =>
    envelopes.filter((envelope) => envelope.includes('"type":"event"'));

  const signIn = (email: string, password: string) =>
    send('/api/auth/sign-in/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ email, password }),
    });

  return {
    send,
    rpc,
    signIn,
    sentryErrors,
    sent: () => envelopes.join('\n'),
    logged: () => logs.join('\n'),
  };
}

async function signedSessionCookie(token: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(token),
  );
  const value = `${token}.${btoa(String.fromCharCode(...new Uint8Array(signature)))}`;
  return `better-auth.session_token=${encodeURIComponent(value)}`;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('画像ルートの失敗', () => {
  it.each(['/m/42', '/random', '/m/42/info'])(
    'D1 が失敗すると %s は定型文の 500 を返し、Sentry に 1 回だけ記録する',
    async (path) => {
      const { send, sentryErrors } = setup(failingD1());
      const res = await send(path);
      expect(res).toEqual({ status: 500, body: 'Internal Server Error' });
      expect(sentryErrors()).toHaveLength(1);
      expect(sentryErrors()[0]).toContain(D1_FAILURE);
    },
  );
});

describe('oRPC の失敗', () => {
  it.each([
    ['list', undefined],
    ['getByKey', { key: 'M/42' }],
  ] as const)(
    'D1 が失敗すると %s は定型文の INTERNAL_SERVER_ERROR を返し、Sentry に 1 回だけ記録する',
    async (procedure, input) => {
      const { rpc, sentryErrors } = setup(failingD1());
      const res = await rpc(procedure, input);
      expect(res.status).toBe(500);
      expect(JSON.parse(res.body).json).toMatchObject({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      });
      expect(res.body).not.toMatch(/select|place_images|D1_ERROR/);
      expect(sentryErrors()).toHaveLength(1);
      expect(sentryErrors()[0]).toContain(D1_FAILURE);
    },
  );
});

describe('天体の番号が不正な行', () => {
  const row = (id: string, catalogue: string, catalogueNumber: string) => [
    id,
    'https://img.example/image.jpg',
    'NASA',
    'https://nasa.example/image',
    catalogue,
    catalogueNumber,
    '2024-01-01 00:00:00',
    '2024-01-01 00:00:00',
    null,
  ];
  const d1WithInvalidRows = () => ({
    prepare: (sql: string) =>
      d1Stub(async () =>
        sql.includes('"place_images"')
          ? [
              row('unknown-catalogue', 'PGC', '434'),
              row('valid', 'M', '42'),
              row('empty-number', 'M', ''),
            ]
          : [],
      ).prepare(),
  });

  it('一覧は残りの画像を返し、除いた行の id を Sentry に 1 回で記録する', async () => {
    const { rpc, sentryErrors } = setup(d1WithInvalidRows());
    const res = await rpc('list');
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body).json).toEqual([
      expect.objectContaining({ id: 'valid' }),
    ]);
    expect(sentryErrors()).toHaveLength(1);
    expect(sentryErrors()[0]).toContain('unknown-catalogue, empty-number');
  });

  it('/random は残りの画像を返す', async () => {
    const { send, sentryErrors } = setup(d1WithInvalidRows());
    expect((await send('/random')).status).toBe(200);
    expect(sentryErrors()).toHaveLength(1);
  });
});

describe('Sentry とログに秘密を出さない', () => {
  const SECRET = 'test-secret-test-secret-test-secret';
  const TOKEN = 'SESSIONTOKENSESSIONTOKENSESSION1';
  const EMAIL = 'someone@private.example';
  const PASSWORD = 'correct-horse-battery';

  beforeEach(() => vi.stubEnv('BETTER_AUTH_SECRET', SECRET));

  it('セッションの検索に失敗しても、トークンを出さない', async () => {
    const { rpc, sentryErrors, sent, logged } = setup(failingD1());

    const res = await rpc(
      'getUploadUrl',
      { key: 'M/uuid' },
      await signedSessionCookie(TOKEN, SECRET),
    );

    expect(res.status).toBe(500);
    expect(sentryErrors()).toHaveLength(1);
    // SQL は調査に要るので残す。これでトークンを使う検索まで進んだことも分かる
    expect(sentryErrors()[0]).toContain('from \\"sessions\\"');
    expect(logged()).toContain(D1_FAILURE);
    expect(sent()).not.toContain(TOKEN);
    expect(logged()).not.toContain(TOKEN);
  });

  // 障害がなくても、トランザクションの記録は毎回送られる
  it('サインインの入力を Sentry に送らない', async () => {
    const { signIn, sent } = setup(emptyD1());
    const res = await signIn(EMAIL, PASSWORD);
    expect(res.status).toBe(401);
    expect(sent()).toContain('/api/auth/');
    expect(sent()).not.toContain(PASSWORD);
    expect(sent()).not.toContain(EMAIL);
  });

  it('サインイン中に D1 が失敗すると Sentry に 1 回だけ記録し、入力を出さない', async () => {
    const { signIn, sentryErrors, sent, logged } = setup(failingD1());
    const res = await signIn(EMAIL, PASSWORD);
    expect(res).toEqual({ status: 500, body: 'Internal Server Error' });
    expect(sentryErrors()).toHaveLength(1);
    expect(logged()).toContain(D1_FAILURE);
    for (const output of [sent(), logged()]) {
      expect(output).not.toContain(PASSWORD);
      expect(output).not.toContain(EMAIL);
    }
  });
});

describe('想定内の失敗は Sentry に記録しない', () => {
  it.each([
    ['登録がない画像', '/m/42', 404],
    ['登録がない画像の情報', '/m/42/info', 404],
    ['1 枚も登録がないときのランダム', '/random', 404],
    ['対応していないカタログ', '/pgc/434', 400],
  ])('%s（%s）は %i を返す', async (_, path, status) => {
    const { send, sentryErrors } = setup(emptyD1());
    expect((await send(path)).status).toBe(status);
    expect(sentryErrors()).toHaveLength(0);
  });

  it.each([
    ['登録がない', 'getByKey', { key: 'M/42' }, 'NOT_FOUND'],
    ['番号が不正', 'getByKey', { key: 'PGC/434' }, 'BAD_REQUEST'],
    ['未認証', 'getUploadUrl', { key: 'M/uuid' }, 'UNAUTHORIZED'],
  ])('oRPC の%s（%s %o）は %s を返す', async (_, procedure, input, code) => {
    const { rpc, sentryErrors } = setup(emptyD1());
    const res = await rpc(procedure, input);
    expect(JSON.parse(res.body).json.code).toBe(code);
    expect(sentryErrors()).toHaveLength(0);
  });
});
