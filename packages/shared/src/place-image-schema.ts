import { z } from 'zod';
import { objectNumberSchema } from './object-number';

export const createPlaceImageSchema = z.object({
  ...objectNumberSchema.shape,
  credits: z.string().min(1),
  sourceUrl: z.string().url(),
});

export type CreatePlaceImageSchemaType = z.infer<typeof createPlaceImageSchema>;

export const getUploadUrlSchema = z.object({
  key: z.string().min(1),
});

export type GetUploadUrlSchemaType = z.infer<typeof getUploadUrlSchema>;
