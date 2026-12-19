import { z } from 'zod';

export const placeImageErrorSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('NOT_FOUND'), message: z.string() }),
  z.object({ type: z.literal('INVALID_OBJECT_NUMBER'), message: z.string() }),
]);

export type PlaceImageError = z.infer<typeof placeImageErrorSchema>;

export type ImageNotFound = Extract<PlaceImageError, { type: 'NOT_FOUND' }>;
