import {
  U7S_ORIGINAL_MAX_BYTES,
  U7S_ORIGINAL_TYPES,
  newObjectNumberSchema,
} from '@placeastro/shared';
import { Hono } from 'hono';
import type { HonoEnv } from '../orpc';
import { registerU7sImage } from '../services/u7s-image-service';

export const u7sRegistrationRoutes = new Hono<HonoEnv>();

// oRPC ではなく生の PUT にする。oRPC のファイル入力は本文を丸ごとメモリーに
// 読んで解析するが、これなら最大 20 MB の元画像をそのまま R2 に流せる
u7sRegistrationRoutes.put(
  '/api/u7s-images/:catalogue/:catalogueNumber',
  async (c) => {
    const session = await c
      .get('auth')
      .api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.text('Unauthorized', 401);

    const objectNumber = newObjectNumberSchema.safeParse(c.req.param());
    if (!objectNumber.success) return c.text('Invalid object number', 400);

    const contentType = c.req.header('Content-Type') ?? '';
    if (!U7S_ORIGINAL_TYPES.includes(contentType)) {
      return c.text('The image must be JPEG, PNG or WebP', 415);
    }

    const contentLength = c.req.header('Content-Length');
    if (contentLength === undefined) return c.text('Length Required', 411);
    if (Number(contentLength) > U7S_ORIGINAL_MAX_BYTES) {
      return c.text('The image must be 20 MB or smaller', 413);
    }
    const { body } = c.req.raw;
    if (!body || Number(contentLength) === 0) {
      return c.text('The image is empty', 400);
    }

    const registered = await registerU7sImage(
      { u7sImages: c.get('u7sImages'), bucket: c.env.U7S_R2 },
      objectNumber.data,
      { body, contentType },
      { replace: c.req.query('replace') === 'true' },
    );
    return registered.match(
      () => c.body(null, 204),
      (error) => c.text(error.message, 409),
    );
  },
);
