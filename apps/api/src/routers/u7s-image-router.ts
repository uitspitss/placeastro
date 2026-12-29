import { objectNumberSchema, registerU7sImageSchema } from '@placeastro/shared';
import { getS3Client } from '../lib/s3';
import { privateProcedure, publicProcedure } from '../orpc';
import {
  getU7sUploadUrl,
  registerU7sImage,
} from '../services/u7s-image-service';

export const u7sImageRouter = {
  list: publicProcedure.handler(async ({ context }) => {
    const images = await context.u7sImages.list();
    // 認証なしで呼べるので、非公開バケットの objectKey は返さない
    return images.map(({ catalogue, catalogueNumber, registeredAt }) => ({
      catalogue,
      catalogueNumber,
      registeredAt,
    }));
  }),

  register: privateProcedure
    .input(registerU7sImageSchema)
    .handler(({ context, input }) =>
      registerU7sImage(context.u7sImages, input),
    ),

  getUploadUrl: privateProcedure
    .input(objectNumberSchema)
    .handler(({ context, input }) =>
      getU7sUploadUrl(getS3Client(), context.env.U7S_R2_BUCKET, input),
    ),
};
