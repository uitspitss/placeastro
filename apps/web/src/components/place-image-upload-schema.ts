import { createPlaceImageSchema, objectNumberSchema } from '@placeastro/shared';
import { z } from 'zod';

// Cloudflare Images のバインディングが受け付ける入力の上限
const U7S_MAX_FILE_SIZE = 20_000_000;

const U7S_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const fileSchema = z
  .instanceof(File, { message: 'The file is required.' })
  .refine((file) => file.size > 0, 'The file is required.');

export const placeImageUploadSchema = z.discriminatedUnion('isU7s', [
  z.object({
    isU7s: z.literal(false),
    ...createPlaceImageSchema.shape,
    file: fileSchema,
  }),
  z.object({
    isU7s: z.literal(true),
    ...objectNumberSchema.shape,
    file: fileSchema
      .refine(
        (file) => U7S_FILE_TYPES.includes(file.type),
        'U7S images must be JPEG, PNG or WebP.',
      )
      .refine(
        (file) => file.size <= U7S_MAX_FILE_SIZE,
        'U7S images must be 20 MB or smaller.',
      ),
  }),
]);

export type PlaceImageUpload = z.infer<typeof placeImageUploadSchema>;
