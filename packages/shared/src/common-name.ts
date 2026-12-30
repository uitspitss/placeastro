import { z } from 'zod';
import { newObjectNumberSchema } from './object-number';

export const COMMON_NAME_MAX_LENGTH = 100;

export const saveCommonNameSchema = newObjectNumberSchema.and(
  z.object({
    commonName: z.string().trim().min(1).max(COMMON_NAME_MAX_LENGTH),
  }),
);
