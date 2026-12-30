import { ORPCError, onError } from '@orpc/server';
import { RPCHandler } from '@orpc/server/fetch';
import {
  captureException,
  httpServerIntegration,
  sentry,
} from '@sentry/hono/cloudflare';
import { Hono } from 'hono';
import { contextStorage } from 'hono/context-storage';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { createAuth } from './lib/auth';
import {
  describeError,
  redactEvent,
  redactTransaction,
} from './lib/redact-query-params';
import { UpstreamError } from './lib/upstream-error';
import type { HonoEnv, Stores } from './orpc';
import { commonNameRouter } from './routers/common-name-router';
import { placeImageRouter } from './routers/place-image-router';
import { u7sImageRouter } from './routers/u7s-image-router';
import { imageRoutes } from './routes/image-routes';
import { spaRoutes } from './routes/spa-routes';
import { u7sRegistrationRoutes } from './routes/u7s-registration-routes';

export const appRouter = {
  placeImages: placeImageRouter,
  u7sImages: u7sImageRouter,
  commonNames: commonNameRouter,
};

export type AppRouter = typeof appRouter;

const rpcHandler = new RPCHandler(appRouter, {
  interceptors: [
    onError((error) => {
      console.error('[oRPC error]', describeError(error));
      // oRPC は例外を自分で応答に変えるので、Sentry のミドルウェアまで届かない
      if (!(error instanceof ORPCError) || error.status >= 500) {
        captureException(error);
      }
    }),
  ],
});

/** 保存先の接続情報はリクエストの env で渡ってくるので、開く関数を受け取る */
export function createApp(openStores: (env: Cloudflare.Env) => Stores) {
  const app = new Hono<HonoEnv>();

  // Sentry は最初のミドルウェアとして登録し、後続のミドルウェア/ハンドラの
  // 未捕捉例外を捕捉しつつ、ルートパターン付きのトランザクション span を作る。
  const sentryMiddleware = sentry(app, (env) => ({
    dsn: env.SENTRY_DSN,
    // エラー送信はサンプリング率に影響されない。トランザクション量が気になれば下げる。
    tracesSampleRate: 1.0,
    // 既定ではリクエストの本文も送られ、サインインのパスワードが平文で載る
    integrations: [httpServerIntegration({ maxRequestBodySize: 'none' })],
    beforeSend: redactEvent,
    beforeSendTransaction: redactTransaction,
  }));

  app.use('*', (c, next) => {
    if (!c.env.SENTRY_DSN) return next();
    return sentryMiddleware(c, next);
  });

  // Hono の既定のハンドラーはエラーを丸ごと console に出し、SQL の値まで残る
  app.onError((error, c) => {
    console.error(describeError(error));
    if (error instanceof UpstreamError) return c.text('Bad Gateway', 502);
    return c.text('Internal Server Error', 500);
  });

  app.use('*', logger());
  app.use('*', contextStorage());

  app.use('*', (c, next) => {
    const { imageCatalogue, u7sImages, commonNames } = openStores(c.env);
    c.set('imageCatalogue', imageCatalogue);
    c.set('u7sImages', u7sImages);
    c.set('commonNames', commonNames);
    return next();
  });

  app.use('/api/*', async (c, next) => {
    return cors({
      origin: c.env.CORS_ORIGIN,
      allowHeaders: ['Content-Type', 'Authorization'],
      allowMethods: ['POST', 'GET', 'OPTIONS', 'PUT'],
      exposeHeaders: ['Content-Length'],
      credentials: true,
    })(c, next);
  });

  app.use('/api/*', async (c, next) => {
    c.set('auth', createAuth());
    return next();
  });

  app.on(['POST', 'GET'], '/api/auth/*', (c) => {
    return c.get('auth').handler(c.req.raw);
  });

  app.use('/api/rpc/*', async (c, next) => {
    const { matched, response } = await rpcHandler.handle(c.req.raw, {
      prefix: '/api/rpc',
      context: {
        env: c.env,
        imageCatalogue: c.get('imageCatalogue'),
        u7sImages: c.get('u7sImages'),
        commonNames: c.get('commonNames'),
        request: c.req.raw,
      },
    });

    if (matched) {
      return c.newResponse(response.body, response);
    }

    await next();
  });

  app.route('/', u7sRegistrationRoutes);

  // imageRoutes の `/:catalogue/:catalogueNumber` が `/docs/*` にも一致するので先に置く
  app.route('/', spaRoutes);
  app.route('/', imageRoutes);

  return app;
}
