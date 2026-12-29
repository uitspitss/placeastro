import { queryOptions } from '@tanstack/react-query';
import { client } from './client';

const all = () => ['u7sImage'] as const;

/** key と queryFn を対にして持つ理由は placeImageQueries と同じ */
export const u7sImageQueries = {
  all,
  list: () =>
    queryOptions({
      queryKey: [...all(), 'list'] as const,
      queryFn: () => client.u7sImages.list(),
    }),
};
