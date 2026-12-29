import { type Result, ResultAsync, err, ok } from 'neverthrow';
import { UpstreamError } from '../lib/upstream-error';
import type { U7sImage } from '../repositories/u7s-images';
import type { DeliveredImage, Dimensions } from './image-delivery';

const MAX_DIMENSION = 2000;

export type InvalidDimensions = { type: 'INVALID_DIMENSIONS'; message: string };

type U7sBindings = Pick<Cloudflare.Env, 'U7S_R2' | 'IMAGES'>;

function parseDimension(value: string): number | undefined {
  if (!/^\d+$/.test(value)) return undefined;
  const dimension = Number(value);
  return dimension >= 1 && dimension <= MAX_DIMENSION ? dimension : undefined;
}

export function parseU7sDimensions({
  width,
  height,
}: Dimensions): Result<{ width: number; height: number }, InvalidDimensions> {
  const w = parseDimension(width);
  const h = parseDimension(height);
  if (w === undefined || h === undefined) {
    return err({
      type: 'INVALID_DIMENSIONS',
      message: `w and h must be integers between 1 and ${MAX_DIMENSION}`,
    });
  }
  return ok({ width: w, height: h });
}

async function transformOriginal(
  { U7S_R2, IMAGES }: U7sBindings,
  { objectKey }: U7sImage,
  dimensions: { width: number; height: number },
): Promise<DeliveredImage> {
  try {
    const original = await U7S_R2.get(objectKey);
    if (!original) throw new Error('The original image is not in the bucket');

    const transformed = await IMAGES.input(original.body)
      .transform({ ...dimensions, fit: 'cover' })
      // エッジキャッシュは URL だけで区別するので、Accept で形式を変えない
      .output({ format: 'image/jpeg' });
    const response = transformed.response();
    return {
      body: await response.arrayBuffer(),
      contentType: 'image/jpeg',
    };
  } catch (cause) {
    throw new UpstreamError('Failed to transform a U7S image', { cause });
  }
}

export function deliverU7sImage(
  bindings: U7sBindings,
  image: U7sImage,
  dimensions: Dimensions,
): ResultAsync<DeliveredImage, InvalidDimensions> {
  return parseU7sDimensions(dimensions).asyncAndThen((parsed) =>
    ResultAsync.fromSafePromise(transformOriginal(bindings, image, parsed)),
  );
}
