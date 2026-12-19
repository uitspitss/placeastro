import { Buffer } from 'node:buffer';
import type { PlaceImageError } from '@placeastro/shared';
import { type Result, ResultAsync, err, ok } from 'neverthrow';
import { UpstreamError } from '../lib/upstream-error';
import type { PlaceImage } from '../repositories/image-catalogue';

type ImageNotFound = Extract<PlaceImageError, { type: 'NOT_FOUND' }>;

/** URL のクエリーで受け取った文字列のまま扱う */
type Dimensions = { width: string; height: string };

type DeliveredImage = { body: ArrayBuffer; contentType: string };

function imgixUrl(
  { url, credits }: PlaceImage,
  { width, height }: Dimensions,
): string {
  const params = new URLSearchParams({
    txt64: Buffer.from(`credit: ${credits}`, 'utf8').toString('base64url'),
    'txt-color': 'FFFFFF',
    'txt-shad': '5',
    'txt-fit': 'max',
    fit: 'fillmax',
    fill: 'blur',
    w: width,
    h: height,
  });
  return `${url}?${params}`;
}

function failConnection(cause: unknown): never {
  throw new UpstreamError('Failed to communicate with imgix', { cause });
}

async function fetchFromImgix(
  image: PlaceImage,
  dimensions: Dimensions,
): Promise<Result<DeliveredImage, ImageNotFound>> {
  const res = await fetch(imgixUrl(image, dimensions)).catch(failConnection);

  if (res.status >= 400 && res.status < 500) {
    return err({
      type: 'NOT_FOUND',
      message: `Upstream error: ${res.status}`,
    });
  }
  if (!res.ok) throw new UpstreamError(`imgix responded with ${res.status}`);

  const contentType = res.headers.get('Content-Type');
  if (!contentType) {
    throw new UpstreamError('imgix responded without Content-Type');
  }

  // 本文は応答を返す前に読み切る。流しながら返すと、途中で切れても 502 にできない
  const body = await res.arrayBuffer().catch(failConnection);
  return ok({ body, contentType });
}

export function deliverImage(
  image: PlaceImage,
  dimensions: Dimensions,
): ResultAsync<DeliveredImage, ImageNotFound> {
  return new ResultAsync(fetchFromImgix(image, dimensions));
}
