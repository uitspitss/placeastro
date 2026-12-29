import { z } from 'zod';
import { newObjectNumberSchema } from './object-number';

const attributionSchema = z.object({
  credits: z.string().min(1),
  sourceUrl: z.string().url(),
});

export const createPlaceImageSchema = attributionSchema.extend(
  newObjectNumberSchema.shape,
);

// shape を展開すると天体の番号のブランドが落ちるので、and で合成して残す
export const registerPlaceImageSchema = newObjectNumberSchema.and(
  attributionSchema.extend({ url: z.string().url() }),
);

export type RegisterPlaceImage = z.infer<typeof registerPlaceImageSchema>;

export const getUploadUrlSchema = z.object({
  key: z.string().min(1),
});

export type GetUploadUrlSchemaType = z.infer<typeof getUploadUrlSchema>;
