import { u7sImages } from '@placeastro/database';
import { objectNumberSchema } from '@placeastro/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { skipInvalidRows } from './skip-invalid-rows';
import type { U7sImage, U7sImages } from './u7s-images';

function toU7sImage(row: typeof u7sImages.$inferSelect): U7sImage {
  return { ...row, ...objectNumberSchema.parse(row) };
}

export function createD1U7sImages(d1: D1Database): U7sImages {
  const db = drizzle(d1);

  return {
    async list() {
      const rows = await db
        .select()
        .from(u7sImages)
        .orderBy(desc(u7sImages.registeredAt));
      return skipInvalidRows(
        'u7s_images',
        rows,
        ({ catalogue, catalogueNumber }) => `${catalogue}/${catalogueNumber}`,
      );
    },

    async findByObjectNumber({ catalogue, catalogueNumber }) {
      const [row] = await db
        .select()
        .from(u7sImages)
        .where(
          and(
            eq(u7sImages.catalogue, catalogue),
            eq(u7sImages.catalogueNumber, catalogueNumber),
          ),
        );
      return row && toU7sImage(row);
    },

    async register({ catalogue, catalogueNumber, objectKey }) {
      await db
        .insert(u7sImages)
        .values({ catalogue, catalogueNumber, objectKey })
        .onConflictDoUpdate({
          target: [u7sImages.catalogue, u7sImages.catalogueNumber],
          set: { objectKey, registeredAt: sql`(current_timestamp)` },
        });
    },
  };
}
