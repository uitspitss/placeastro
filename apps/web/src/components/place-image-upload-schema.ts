import {
  U7S_ORIGINAL_MAX_BYTES,
  U7S_ORIGINAL_TYPES,
  createPlaceImageSchema,
  newObjectNumberSchema,
} from '@placeastro/shared';
import { z } from 'zod';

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
    ...newObjectNumberSchema.shape,
    file: fileSchema
      .refine(
        (file) => U7S_ORIGINAL_TYPES.includes(file.type),
        'U7S images must be JPEG, PNG or WebP.',
      )
      .refine(
        (file) => file.size <= U7S_ORIGINAL_MAX_BYTES,
        'U7S images must be 20 MB or smaller.',
      ),
  }),
]);

export type PlaceImageUpload = z.infer<typeof placeImageUploadSchema>;
