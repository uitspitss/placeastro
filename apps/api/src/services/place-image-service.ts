import type { S3Client } from '@aws-sdk/client-s3';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { placeImages } from '@placeastro/database';
import type {
  CreatePlaceImageSchemaType,
  PlaceImageError,
} from '@placeastro/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { ResultAsync, errAsync, okAsync } from 'neverthrow';

type PlaceImage = typeof placeImages.$inferSelect;

export async function listPlaceImages(
  db: DrizzleD1Database,
): Promise<PlaceImage[]> {
  return db.select().from(placeImages).orderBy(desc(placeImages.createdAt));
}

export function getPlaceImageByKey(
  db: DrizzleD1Database,
  key: string,
): ResultAsync<PlaceImage, PlaceImageError> {
  const [catalogue, catalogueNumber] = key.split('/');
  if (!catalogue || !catalogueNumber) {
    return errAsync({
      type: 'INVALID_KEY',
      message: `Invalid key format: ${key}`,
    });
  }
  if (catalogue !== 'M' && catalogue !== 'NGC') {
    return errAsync({
      type: 'INVALID_KEY',
      message: `Unknown catalogue: ${catalogue}`,
    });
  }

  // DB の障害は想定外の失敗なので値にせず、reject のまま呼び出し元へ抜けさせる
  return ResultAsync.fromSafePromise(
    db
      .select()
      .from(placeImages)
      .where(
        and(
          eq(placeImages.catalogue, catalogue as 'M' | 'NGC'),
          eq(placeImages.catalogueNumber, catalogueNumber),
        ),
      ),
  ).andThen((results) => {
    const image = results[0];
    return image
      ? okAsync(image)
      : errAsync<never, PlaceImageError>({
          type: 'NOT_FOUND',
          message: `Image not found: ${key}`,
        });
  });
}

export async function createPlaceImage(
  db: DrizzleD1Database,
  input: CreatePlaceImageSchemaType & { url: string },
): Promise<void> {
  await db.insert(placeImages).values({ id: crypto.randomUUID(), ...input });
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
