import { z } from 'zod';

export const catalogues = [
  { code: 'M', label: 'Messier (M)' },
  { code: 'NGC', label: 'NGC' },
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

export type ObjectNumber = z.infer<typeof objectNumberSchema>;
