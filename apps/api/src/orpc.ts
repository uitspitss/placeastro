/// <reference path="./types/worker-configuration.d.ts" />
/// <reference path="./types/sentry-env.d.ts" />

import { os, ORPCError } from '@orpc/server';
import { createAuth } from './lib/auth';
import type { ImageCatalogue } from './repositories/image-catalogue';

type InitialContext = {
  env: Cloudflare.Env;
  imageCatalogue: ImageCatalogue;
  request: Request;
};

export type HonoEnv = {
  Bindings: Cloudflare.Env;
  Variables: {
    auth: ReturnType<typeof createAuth>;
    imageCatalogue: ImageCatalogue;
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
