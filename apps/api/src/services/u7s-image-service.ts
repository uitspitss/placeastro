import type { S3Client } from '@aws-sdk/client-s3';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  type ObjectNumber,
  type PlaceImageError,
  type RegisterU7sImage,
  formatObjectNumber,
} from '@placeastro/shared';
import { ResultAsync, errAsync, okAsync } from 'neverthrow';
import { parseObjectNumber } from '../lib/object-number';
import type { U7sImage, U7sImages } from '../repositories/u7s-images';

/** 差し替えた古い元画像をバケットから探せるよう、天体の番号でまとめる */
function toObjectKey(
  { catalogue, catalogueNumber }: ObjectNumber,
  uploadId: string,
): string {
  return `${catalogue}/${encodeURIComponent(catalogueNumber)}/${uploadId}`;
}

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

export async function getU7sUploadUrl(
  s3: S3Client,
  bucket: string,
  objectNumber: ObjectNumber,
): Promise<{ uploadUrl: string; uploadId: string }> {
  const uploadId = crypto.randomUUID();
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: bucket,
      Key: toObjectKey(objectNumber, uploadId),
    }),
    { expiresIn: 60 },
  );
  return { uploadUrl, uploadId };
}

export function registerU7sImage(
  u7sImages: U7sImages,
  { uploadId, ...objectNumber }: RegisterU7sImage,
): Promise<void> {
  return u7sImages.register({
    ...objectNumber,
    objectKey: toObjectKey(objectNumber, uploadId),
  });
}
