/// <reference path="./types/worker-configuration.d.ts" />
/// <reference path="./types/sentry-env.d.ts" />

import { os, ORPCError } from '@orpc/server';
import { createAuth } from './lib/auth';
import type { CommonNames } from './repositories/common-names';
import type { ImageCatalogue } from './repositories/image-catalogue';
import type { U7sImages } from './repositories/u7s-images';

/** 画像と天体の情報の保存先 */
export type Stores = {
  imageCatalogue: ImageCatalogue;
  u7sImages: U7sImages;
  commonNames: CommonNames;
};

type InitialContext = Stores & {
  env: Cloudflare.Env;
  request: Request;
};

export type HonoEnv = {
  Bindings: Cloudflare.Env;
  Variables: Stores & {
    auth: ReturnType<typeof createAuth>;
  };
};

const base = os.$context<InitialContext>();

const authMiddleware = base.middleware(async ({ context, next }) => {
  const auth = createAuth();
  const session = await auth.api.getSession({
    headers: context.request.headers,
  });
  if (!session) {
    throw new ORPCError('UNAUTHORIZED');
  }
  return next({
    context: { auth, user: session.user, session: session.session },
  });
});

export const publicProcedure = base;
export const privateProcedure = publicProcedure.use(authMiddleware);
