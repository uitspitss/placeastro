import { placeImages } from '@placeastro/database';
import { objectNumberSchema } from '@placeastro/shared';
import { and, desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { ImageCatalogue, PlaceImage } from './image-catalogue';
import { skipInvalidRows } from './skip-invalid-rows';

type Row = typeof placeImages.$inferSelect;

function toPlaceImage(row: Row): PlaceImage {
  return { ...row, ...objectNumberSchema.parse(row) };
}

export function createD1ImageCatalogue(d1: D1Database): ImageCatalogue {
  const db = drizzle(d1);

  return {
    async list() {
      const rows = await db
        .select()
        .from(placeImages)
        .orderBy(desc(placeImages.createdAt));
      return skipInvalidRows('place_images', rows, ({ id }) => id);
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
