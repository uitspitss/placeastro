import {
  type ObjectNumber,
  type PlaceImageError,
  formatObjectNumber,
} from '@placeastro/shared';
import {
  type Result,
  ResultAsync,
  err,
  errAsync,
  ok,
  okAsync,
} from 'neverthrow';
import { parseObjectNumber } from '../lib/object-number';
import { UpstreamError } from '../lib/upstream-error';
import type { U7sImage, U7sImages } from '../repositories/u7s-images';

export function parseAndGetU7sImage(
  u7sImages: U7sImages,
  catalogue: string,
  catalogueNumber: string,
): ResultAsync<U7sImage, PlaceImageError> {
  return parseObjectNumber(catalogue, catalogueNumber).asyncAndThen(
    (objectNumber) =>
      ResultAsync.fromSafePromise(
        u7sImages.findByObjectNumber(objectNumber),
      ).andThen((image) =>
        image
          ? okAsync(image)
          : errAsync<never, PlaceImageError>({
              type: 'NOT_FOUND',
              message: `U7S image not found: ${formatObjectNumber(objectNumber)}`,
            }),
      ),
  );
}

type RegisterU7sImageError = {
  type: 'ALREADY_REGISTERED';
  message: string;
};

/** 元画像を保存できたときだけ登録する。先に登録すると、画像のない番号ができる */
export async function registerU7sImage(
  { u7sImages, bucket }: { u7sImages: U7sImages; bucket: R2Bucket },
  objectNumber: ObjectNumber,
  original: { body: ReadableStream; contentType: string },
  { replace }: { replace: boolean },
): Promise<Result<void, RegisterU7sImageError>> {
  if (!replace && (await u7sImages.findByObjectNumber(objectNumber))) {
    return err({
      type: 'ALREADY_REGISTERED',
      message: `U7S ${formatObjectNumber(objectNumber)} is already registered`,
    });
  }

  const { catalogue, catalogueNumber } = objectNumber;
  // 差し替えた古い元画像をバケットから探せるよう、天体の番号でまとめる
  const objectKey = `${catalogue}/${encodeURIComponent(catalogueNumber)}/${crypto.randomUUID()}`;
  try {
    await bucket.put(objectKey, original.body, {
      httpMetadata: { contentType: original.contentType },
    });
  } catch (cause) {
    throw new UpstreamError('Failed to store a U7S original', { cause });
  }
  await u7sImages.register({ ...objectNumber, objectKey });
  return ok();
}
