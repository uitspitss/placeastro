import { createPlaceImageSchema, getUploadUrlSchema } from '@placeastro/shared';
import { z } from 'zod';
import { parseObjectNumber } from '../lib/object-number';
import { unwrapOrThrow } from '../lib/result';
import { getS3Client } from '../lib/s3';
import { privateProcedure, publicProcedure } from '../orpc';
import {
  createPlaceImage,
  getPlaceImageByObjectNumber,
  getUploadUrl,
  listPlaceImages,
} from '../services/place-image-service';

export const placeImageRouter = {
  health: publicProcedure.handler(async () => 'OK' as const),

  list: publicProcedure.handler(async ({ context }) => {
    return listPlaceImages(context.db);
  }),

  getByKey: publicProcedure
    .input(z.object({ key: z.string() }))
    .handler(async ({ context, input }) => {
      const [catalogue = '', catalogueNumber = ''] = input.key.split('/');
      return unwrapOrThrow(
        await parseObjectNumber(catalogue, catalogueNumber).asyncAndThen(
          (objectNumber) =>
            getPlaceImageByObjectNumber(context.db, objectNumber),
        ),
      );
    }),

  create: privateProcedure
    .input(createPlaceImageSchema.merge(z.object({ url: z.string().url() })))
    .handler(async ({ context, input }) => {
      return createPlaceImage(context.db, input);
    }),

  getUploadUrl: privateProcedure
    .input(getUploadUrlSchema)
    .handler(async ({ context, input }) => {
      const { IMGIX_HOSTNAME, R2_BUCKET } = context.env;
      const s3 = getS3Client();
      return getUploadUrl(s3, R2_BUCKET, IMGIX_HOSTNAME, input);
    }),
};
