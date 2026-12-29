import { z } from 'zod';

export const catalogues = [
  { code: 'M', label: 'Messier (M)' },
  { code: 'NGC', label: 'NGC' },
  { code: 'IC', label: 'IC' },
  { code: 'SH2', label: 'Sharpless (Sh2)' },
] as const;

export const catalogueSchema = z
  .string()
  .toUpperCase()
  .pipe(z.enum(catalogues.map(({ code }) => code)));

export type Catalogue = z.infer<typeof catalogueSchema>;

export const objectNumberSchema = z
  .object({
    catalogue: catalogueSchema,
    catalogueNumber: z.string().min(1),
  })
  .brand<'ObjectNumber'>();

/** 登録用。前後の空白が残ると、同じ天体が別の番号として登録される */
export const newObjectNumberSchema = z
  .object({
    catalogue: catalogueSchema,
    catalogueNumber: z.string().trim().min(1),
  })
  .brand<'ObjectNumber'>();

export type ObjectNumber = z.infer<typeof objectNumberSchema>;

export function formatObjectNumber({
  catalogue,
  catalogueNumber,
}: Pick<ObjectNumber, 'catalogue' | 'catalogueNumber'>): string {
  // カタログ名が数字で終わるので、続けて書くと番号との境目が分からない
  if (catalogue === 'SH2') return `Sh2-${catalogueNumber}`;
  return `${catalogue}${catalogueNumber}`;
}
