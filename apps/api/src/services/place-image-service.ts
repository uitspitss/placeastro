import type { S3Client } from '@aws-sdk/client-s3';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { placeImages } from '@placeastro/database';
import {
  type Catalogue,
  type CreatePlaceImageSchemaType,
  type ObjectNumber,
  type PlaceImageError,
  catalogueSchema,
} from '@placeastro/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { ResultAsync, errAsync, okAsync } from 'neverthrow';

type PlaceImage = Omit<typeof placeImages.$inferSelect, 'catalogue'> & {
  catalogue: Catalogue;
};

type ImageNotFound = Extract<PlaceImageError, { type: 'NOT_FOUND' }>;

function toPlaceImage(row: typeof placeImages.$inferSelect): PlaceImage {
  return { ...row, catalogue: catalogueSchema.parse(row.catalogue) };
}

export async function listPlaceImages(
  db: DrizzleD1Database,
): Promise<PlaceImage[]> {
  const rows = await db
    .select()
    .from(placeImages)
    .orderBy(desc(placeImages.createdAt));
  return rows.map(toPlaceImage);
}

export function getPlaceImageByObjectNumber(
  db: DrizzleD1Database,
  { catalogue, catalogueNumber }: ObjectNumber,
): ResultAsync<PlaceImage, ImageNotFound> {
  // DB の障害は想定外の失敗なので値にせず、reject のまま呼び出し元へ抜けさせる
  return ResultAsync.fromSafePromise(
    db
      .select()
      .from(placeImages)
      .where(
        and(
          eq(placeImages.catalogue, catalogue),
          eq(placeImages.catalogueNumber, catalogueNumber),
        ),
      ),
  ).andThen(([row]) =>
    row
      ? okAsync(toPlaceImage(row))
      : errAsync<never, ImageNotFound>({
          type: 'NOT_FOUND',
          message: `Image not found: ${catalogue}/${catalogueNumber}`,
        }),
  );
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
