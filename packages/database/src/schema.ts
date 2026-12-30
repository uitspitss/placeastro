import { sql } from 'drizzle-orm';
import { index, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { timestamps } from './columns.helpers';

export const placeImages = sqliteTable(
  'place_images',
  {
    id: text().primaryKey().notNull(),
    url: text().notNull(),
    credits: text().notNull(),
    sourceUrl: text('source_url').notNull(),
    catalogue: text().notNull(),
    catalogueNumber: text('catalogue_number').notNull(),
    ...timestamps,
  },
  (table) => [
    index('catalogue_idx').on(table.catalogue),
    index('catalogue_number_idx').on(table.catalogueNumber),
  ],
);

export const u7sImages = sqliteTable(
  'u7s_images',
  {
    catalogue: text().notNull(),
    catalogueNumber: text('catalogue_number').notNull(),
    objectKey: text('object_key').notNull(),
    /** 差し替えると、差し替えた日時になる */
    registeredAt: text('registered_at')
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    primaryKey({ columns: [table.catalogue, table.catalogueNumber] }),
  ],
);

export const objectCommonNames = sqliteTable(
  'object_common_names',
  {
    catalogue: text().notNull(),
    catalogueNumber: text('catalogue_number').notNull(),
    commonName: text('common_name').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.catalogue, table.catalogueNumber] }),
  ],
);
