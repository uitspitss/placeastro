import { saveCommonNameSchema } from '@placeastro/shared';
import { privateProcedure } from '../orpc';

export const commonNameRouter = {
  save: privateProcedure
    .input(saveCommonNameSchema)
    .handler(async ({ context, input }) => {
      return context.commonNames.save(input);
    }),
};
