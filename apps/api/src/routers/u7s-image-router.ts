import { publicProcedure } from '../orpc';
import { withCommonNames } from '../services/with-common-names';

export const u7sImageRouter = {
  list: publicProcedure.handler(async ({ context }) => {
    const [images, names] = await Promise.all([
      context.u7sImages.list(),
      context.commonNames.list(),
    ]);
    // 認証なしで呼べるので、非公開バケットの objectKey は返さない
    return withCommonNames(
      images.map(({ catalogue, catalogueNumber, registeredAt }) => ({
        catalogue,
        catalogueNumber,
        registeredAt,
      })),
      names,
    );
  }),
};
