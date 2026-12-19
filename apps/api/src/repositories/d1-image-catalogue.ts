import { placeImages } from '@placeastro/database';
import { objectNumberSchema } from '@placeastro/shared';
import { captureException } from '@sentry/hono/cloudflare';
import { and, desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { ImageCatalogue, PlaceImage } from './image-catalogue';

type Row = typeof placeImages.$inferSelect;

function toPlaceImage(row: Row): PlaceImage {
  return { ...row, ...objectNumberSchema.parse(row) };
}

// DB には天体の番号の制約がない。1 行の不備で一覧と /random の全体を止めない
function toPlaceImages(rows: Row[]): PlaceImage[] {
  const images: PlaceImage[] = [];
  const invalidIds: string[] = [];
  for (const row of rows) {
    const parsed = objectNumberSchema.safeParse(row);
    if (parsed.success) images.push({ ...row, ...parsed.data });
    else invalidIds.push(row.id);
  }
  if (invalidIds.length > 0) {
    const error = new Error(
      `Skipped place_images rows with invalid object numbers: ${invalidIds.join(', ')}`,
    );
    console.error(error.message);
    captureException(error);
  }
  return images;
}

export function createD1ImageCatalogue(d1: D1Database): ImageCatalogue {
  const db = drizzle(d1);

  return {
    async list() {
      const rows = await db
        .select()
        .from(placeImages)
        .orderBy(desc(placeImages.createdAt));
      return toPlaceImages(rows);
    },

    async findByObjectNumber({ catalogue, catalogueNumber }) {
      const [row] = await db
        .select()
        .from(placeImages)
        .where(
          and(
            eq(placeImages.catalogue, catalogue),
            eq(placeImages.catalogueNumber, catalogueNumber),
          ),
        );
      return row && toPlaceImage(row);
    },

    async register(image) {
      await db
        .insert(placeImages)
        .values({ id: crypto.randomUUID(), ...image });
    },
  };
}
