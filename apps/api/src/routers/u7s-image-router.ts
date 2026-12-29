import { publicProcedure } from '../orpc';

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
};
