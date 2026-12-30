import { objectCommonNames } from '@placeastro/database';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { CommonNames } from './common-names';
import { skipInvalidRows } from './skip-invalid-rows';

export function createD1CommonNames(d1: D1Database): CommonNames {
  const db = drizzle(d1);

  return {
    async list() {
      const rows = await db.select().from(objectCommonNames);
      return skipInvalidRows(
        'object_common_names',
        rows,
        ({ catalogue, catalogueNumber }) => `${catalogue}/${catalogueNumber}`,
      );
    },

    async findByObjectNumber({ catalogue, catalogueNumber }) {
      const [row] = await db
        .select({ commonName: objectCommonNames.commonName })
        .from(objectCommonNames)
        .where(
          and(
            eq(objectCommonNames.catalogue, catalogue),
            eq(objectCommonNames.catalogueNumber, catalogueNumber),
          ),
        );
      return row?.commonName;
    },

    async save({ catalogue, catalogueNumber, commonName }) {
      await db
        .insert(objectCommonNames)
        .values({ catalogue, catalogueNumber, commonName })
        .onConflictDoUpdate({
          target: [
            objectCommonNames.catalogue,
            objectCommonNames.catalogueNumber,
          ],
          set: { commonName },
        });
    },
  };
}
