import type { PlaceImageError } from '@placeastro/shared';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ResultAsync, err, ok } from 'neverthrow';
import { parseObjectNumber } from '../lib/object-number';
import { describeError } from '../lib/redact-query-params';
import { trackPageview } from '../lib/umami';
import type { HonoEnv } from '../orpc';
import type { PlaceImage } from '../repositories/image-catalogue';
import { deliverImage } from '../services/image-delivery';
import { getPlaceImageByObjectNumber } from '../services/place-image-service';

const CACHE_TTL_SECONDS = 3600;

const openEdgeCache = () => (caches as unknown as { default: Cache }).default;

// キャッシュは補助なので、失敗しても配信を続ける
const logCacheFailure = (error: unknown) => {
  console.error('[edge cache]', describeError(error));
};

async function readCache(key: Request): Promise<Response | undefined> {
  try {
    return await openEdgeCache().match(key);
  } catch (error) {
    logCacheFailure(error);
  }
}

async function writeCache(key: Request, response: Response): Promise<void> {
  try {
    const cachedResponse = new Response(response.body, response);
    cachedResponse.headers.set(
      'Cache-Control',
      `public, s-maxage=${CACHE_TTL_SECONDS}`,
    );
    await openEdgeCache().put(key, cachedResponse);
  } catch (error) {
    logCacheFailure(error);
  }
}

const edgeCache = createMiddleware<HonoEnv>(async (c, next) => {
  const cacheKey = new Request(c.req.url, { method: 'GET' });

  const cached = await readCache(cacheKey);
  if (cached) {
    return new Response(cached.body, cached);
  }

  await next();

  if (c.res.ok) {
    c.executionCtx.waitUntil(writeCache(cacheKey, c.res.clone()));
  }
});

const statusByErrorType = {
  INVALID_OBJECT_NUMBER: 400,
  NOT_FOUND: 404,
} as const satisfies Record<PlaceImageError['type'], ContentfulStatusCode>;

export const imageRoutes = new Hono<HonoEnv>();

// biome-ignore lint/suspicious/noExplicitAny: Hono Context generic variance
function sendTracking(c: Context<HonoEnv, any>, url: string) {
  c.executionCtx.waitUntil(
    trackPageview({
      host: c.env.UMAMI_HOST,
      websiteId: c.env.UMAMI_WEBSITE_ID,
      url,
      hostname: new URL(c.req.raw.url).hostname,
      userAgent: c.req.raw.headers.get('User-Agent') ?? undefined,
      language:
        c.req.raw.headers.get('Accept-Language')?.split(',')[0] ?? undefined,
    }),
  );
}

function respondWithImage(
  c: Context<HonoEnv>,
  selected: ResultAsync<PlaceImage, PlaceImageError>,
) {
  return selected
    .andThen((image) =>
      deliverImage(image, {
        width: c.req.query('w') ?? '400',
        height: c.req.query('h') ?? '400',
      }),
    )
    .match(
      ({ body, contentType }) =>
        new Response(body, { headers: { 'Content-Type': contentType } }),
      (error) => c.text(error.message, statusByErrorType[error.type]),
    );
}

// GET /random — must be registered before /:catalogue/:catalogueNumber
imageRoutes.get('/random', edgeCache, (c) => {
  sendTracking(c, '/random');

  return respondWithImage(
    c,
    ResultAsync.fromSafePromise(c.get('imageCatalogue').list()).andThen(
      (images) => {
        const image = images[Math.floor(Math.random() * images.length)];
        return image
          ? ok(image)
          : err<never, PlaceImageError>({
              type: 'NOT_FOUND',
              message: 'Not found images',
            });
      },
    ),
  );
});

// GET /:catalogue/:catalogueNumber/info
imageRoutes.get('/:catalogue/:catalogueNumber/info', edgeCache, async (c) => {
  const { catalogue, catalogueNumber } = c.req.param();
  sendTracking(c, `/${catalogue}/${catalogueNumber}/info`);

  return parseObjectNumber(catalogue, catalogueNumber)
    .asyncAndThen((objectNumber) =>
      getPlaceImageByObjectNumber(c.get('imageCatalogue'), objectNumber),
    )
    .match(
      (placeImage) =>
        c.json(
          {
            credit: placeImage.credits,
            sourceUrl: placeImage.sourceUrl,
            name: `${placeImage.catalogue}${placeImage.catalogueNumber}`,
          },
          200,
        ),
      (error) => c.text(error.message, statusByErrorType[error.type]),
    );
});

// GET /:catalogue/:catalogueNumber
imageRoutes.get('/:catalogue/:catalogueNumber', edgeCache, (c) => {
  const { catalogue, catalogueNumber } = c.req.param();
  sendTracking(c, `/${catalogue}/${catalogueNumber}`);

  return respondWithImage(
    c,
    parseObjectNumber(catalogue, catalogueNumber).asyncAndThen((objectNumber) =>
      getPlaceImageByObjectNumber(c.get('imageCatalogue'), objectNumber),
    ),
  );
});
