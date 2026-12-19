import type { S3Client } from '@aws-sdk/client-s3';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type {
  ImageNotFound,
  ObjectNumber,
  PlaceImageError,
} from '@placeastro/shared';
import { ResultAsync, errAsync, okAsync } from 'neverthrow';
import { parseObjectNumber } from '../lib/object-number';
import type {
  ImageCatalogue,
  PlaceImage,
} from '../repositories/image-catalogue';

function getPlaceImageByObjectNumber(
  imageCatalogue: ImageCatalogue,
  objectNumber: ObjectNumber,
): ResultAsync<PlaceImage, ImageNotFound> {
  const { catalogue, catalogueNumber } = objectNumber;
  // 保存先の障害は想定外の失敗なので値にせず、reject のまま呼び出し元へ抜けさせる
  return ResultAsync.fromSafePromise(
    imageCatalogue.findByObjectNumber(objectNumber),
  ).andThen((image) =>
    image
      ? okAsync(image)
      : errAsync<never, ImageNotFound>({
          type: 'NOT_FOUND',
          message: `Image not found: ${catalogue}/${catalogueNumber}`,
        }),
  );
}

export function parseAndGetPlaceImage(
  imageCatalogue: ImageCatalogue,
  catalogue: string,
  catalogueNumber: string,
): ResultAsync<PlaceImage, PlaceImageError> {
  return parseObjectNumber(catalogue, catalogueNumber).asyncAndThen(
    (objectNumber) => getPlaceImageByObjectNumber(imageCatalogue, objectNumber),
  );
}

export async function getUploadUrl(
  s3: S3Client,
  bucket: string,
  imgixHostname: string,
  input: { key: string },
): Promise<{ uploadUrl: string; imgixUrl: string }> {
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: bucket, Key: input.key }),
    { expiresIn: 60 },
  );
  return { uploadUrl, imgixUrl: `https://${imgixHostname}/${input.key}` };
}
