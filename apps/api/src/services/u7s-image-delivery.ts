import { ResultAsync } from 'neverthrow';
import { UpstreamError } from '../lib/upstream-error';
import type { U7sImage } from '../repositories/u7s-images';
import type { Dimensions } from './dimensions';
import type { DeliveredImage } from './image-delivery';

type U7sBindings = Pick<Cloudflare.Env, 'U7S_R2' | 'IMAGES'>;

async function transformOriginal(
  { U7S_R2, IMAGES }: U7sBindings,
  { objectKey }: U7sImage,
  dimensions: Dimensions,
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
): ResultAsync<DeliveredImage, never> {
  return ResultAsync.fromSafePromise(
    transformOriginal(bindings, image, dimensions),
  );
}
