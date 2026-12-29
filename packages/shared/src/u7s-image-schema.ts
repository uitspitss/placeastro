import { z } from 'zod';
import { objectNumberSchema } from './object-number';

export const registerU7sImageSchema = objectNumberSchema.and(
  z.object({ uploadId: z.string().uuid() }),
);

export type RegisterU7sImage = z.infer<typeof registerU7sImageSchema>;
