import {
  getUploadUrlSchema,
  registerPlaceImageSchema,
} from '@placeastro/shared';
import { z } from 'zod';
import { unwrapOrThrow } from '../lib/result';
import { getS3Client } from '../lib/s3';
import { privateProcedure, publicProcedure } from '../orpc';
import {
  getUploadUrl,
  parseAndGetPlaceImage,
} from '../services/place-image-service';
import { withCommonNames } from '../services/with-common-names';

export const placeImageRouter = {
  health: publicProcedure.handler(async () => 'OK' as const),

  list: publicProcedure.handler(async ({ context }) => {
    const [images, names] = await Promise.all([
      context.imageCatalogue.list(),
      context.commonNames.list(),
    ]);
    return withCommonNames(images, names);
  }),

  getByKey: publicProcedure
    .input(z.object({ key: z.string() }))
    .handler(async ({ context, input }) => {
      const [catalogue = '', catalogueNumber = ''] = input.key.split('/');
      return unwrapOrThrow(
        await parseAndGetPlaceImage(
          context.imageCatalogue,
          catalogue,
          catalogueNumber,
        ),
      );
    }),

  create: privateProcedure
    .input(registerPlaceImageSchema)
    .handler(async ({ context, input }) => {
      return context.imageCatalogue.register(input);
    }),

  getUploadUrl: privateProcedure
    .input(getUploadUrlSchema)
    .handler(async ({ context, input }) => {
      const { IMGIX_HOSTNAME, R2_BUCKET } = context.env;
      const s3 = getS3Client();
      return getUploadUrl(s3, R2_BUCKET, IMGIX_HOSTNAME, input);
    }),
};
