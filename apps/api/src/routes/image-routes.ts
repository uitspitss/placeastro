import {
  type ObjectNumber,
  type PlaceImageError,
  formatObjectNumber,
} from '@placeastro/shared';
import type { Context } from 'hono';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ResultAsync } from 'neverthrow';
import { describeError } from '../lib/redact-query-params';
import { trackPageview } from '../lib/umami';
import type { HonoEnv } from '../orpc';
import {
  type InvalidDimensions,
  parseDimensions,
} from '../services/dimensions';
import { type DeliveredImage, deliverImage } from '../services/image-delivery';
import { parseAndGetPlaceImage } from '../services/place-image-service';
import { deliverU7sImage } from '../services/u7s-image-delivery';
import { parseAndGetU7sImage } from '../services/u7s-image-service';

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

type ImageRouteError = PlaceImageError | InvalidDimensions;

const statusByErrorType = {
  INVALID_DIMENSIONS: 400,
  INVALID_OBJECT_NUMBER: 400,
  NOT_FOUND: 404,
} as const satisfies Record<ImageRouteError['type'], ContentfulStatusCode>;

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

function requestedDimensions(c: Context<HonoEnv>) {
  return parseDimensions({
    width: c.req.query('w') ?? '400',
    height: c.req.query('h') ?? '400',
  });
}

function respondWithImage(
  c: Context<HonoEnv>,
  delivered: ResultAsync<DeliveredImage, ImageRouteError>,
) {
  return delivered.match(
    ({ body, contentType }) =>
      new Response(body, { headers: { 'Content-Type': contentType } }),
    (error) => c.text(error.message, statusByErrorType[error.type]),
  );
}

function infoOf<Attribution extends object>(
  c: Context<HonoEnv>,
  objectNumber: Pick<ObjectNumber, 'catalogue' | 'catalogueNumber'>,
  attribution: Attribution,
) {
  return ResultAsync.fromSafePromise(
    c.get('commonNames').findByObjectNumber(objectNumber),
  ).map((commonName) => ({
    ...attribution,
    name: formatObjectNumber(objectNumber),
    commonName: commonName ?? null,
  }));
}

// GET /random — must be registered before /:catalogue/:catalogueNumber
imageRoutes.get('/random', edgeCache, async (c) => {
  sendTracking(c, '/random');

  const requested = requestedDimensions(c);
  if (requested.isErr()) {
    return c.text(
      requested.error.message,
      statusByErrorType[requested.error.type],
    );
  }
  const dimensions = requested.value;

  const [placeImages, u7sImages] = await Promise.all([
    c.get('imageCatalogue').list(),
    c.get('u7sImages').list(),
  ]);
  const candidates = [
    ...placeImages.map((image) => () => deliverImage(image, dimensions)),
    ...u7sImages.map(
      (image) => () => deliverU7sImage(c.env, image, dimensions),
    ),
  ];
  const deliver = candidates[Math.floor(Math.random() * candidates.length)];
  if (!deliver) return c.text('Not found images', 404);

  return respondWithImage(c, deliver());
});

// `/M/42` のカタログと同じく、大文字と小文字を区別しない
const U7S = '/:u7s{[uU]7[sS]}';

imageRoutes.get(`${U7S}/:catalogue/:catalogueNumber/info`, edgeCache, (c) => {
  const { catalogue, catalogueNumber } = c.req.param();
  sendTracking(c, `/u7s/${catalogue}/${catalogueNumber}/info`);

  return parseAndGetU7sImage(c.get('u7sImages'), catalogue, catalogueNumber)
    .andThen((image) => infoOf(c, image, { credit: null, sourceUrl: null }))
    .match(
      (info) => c.json(info, 200),
      (error) => c.text(error.message, statusByErrorType[error.type]),
    );
});

imageRoutes.get(`${U7S}/:catalogue/:catalogueNumber`, edgeCache, (c) => {
  const { catalogue, catalogueNumber } = c.req.param();
  sendTracking(c, `/u7s/${catalogue}/${catalogueNumber}`);

  return respondWithImage(
    c,
    parseAndGetU7sImage(c.get('u7sImages'), catalogue, catalogueNumber).andThen(
      (image) =>
        requestedDimensions(c).asyncAndThen((dimensions) =>
          deliverU7sImage(c.env, image, dimensions),
        ),
    ),
  );
});

// GET /:catalogue/:catalogueNumber/info
imageRoutes.get('/:catalogue/:catalogueNumber/info', edgeCache, async (c) => {
  const { catalogue, catalogueNumber } = c.req.param();
  sendTracking(c, `/${catalogue}/${catalogueNumber}/info`);

  return parseAndGetPlaceImage(
    c.get('imageCatalogue'),
    catalogue,
    catalogueNumber,
  )
    .andThen((placeImage) =>
      infoOf(c, placeImage, {
        credit: placeImage.credits,
        sourceUrl: placeImage.sourceUrl,
      }),
    )
    .match(
      (info) => c.json(info, 200),
      (error) => c.text(error.message, statusByErrorType[error.type]),
    );
});

imageRoutes.get('/:catalogue/:catalogueNumber', edgeCache, (c) => {
  const { catalogue, catalogueNumber } = c.req.param();
  sendTracking(c, `/${catalogue}/${catalogueNumber}`);

  return respondWithImage(
    c,
    parseAndGetPlaceImage(
      c.get('imageCatalogue'),
      catalogue,
      catalogueNumber,
    ).andThen((image) =>
      requestedDimensions(c).asyncAndThen((dimensions) =>
        deliverImage(image, dimensions),
      ),
    ),
  );
});
