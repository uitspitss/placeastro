import type { client } from '@/lib/client';
import { formatObjectNumber } from '@placeastro/shared';
import type { PlaceImageListItem } from './place-image-list-state';

type PlaceImages = Awaited<ReturnType<typeof client.placeImages.list>>;
type U7sImages = Awaited<ReturnType<typeof client.u7sImages.list>>;

/** 2 つの一覧を合わせ、登録の新しい順に並べる */
export function toPlaceImageListItems(
  placeImages: Pick<
    PlaceImages[number],
    'id' | 'url' | 'credits' | 'sourceUrl' | 'createdAt'
  >[],
  u7sImages: Pick<
    U7sImages[number],
    'catalogue' | 'catalogueNumber' | 'registeredAt'
  >[],
  apiUrl: string,
): PlaceImageListItem[] {
  const items = [
    ...placeImages.map(({ id, url, credits, sourceUrl, createdAt }) => ({
      registeredAt: createdAt,
      item: { id, url, title: credits, sourceUrl },
    })),
    ...u7sImages.map((image) => {
      const path = `u7s/${image.catalogue.toLowerCase()}/${encodeURIComponent(image.catalogueNumber)}`;
      return {
        registeredAt: image.registeredAt,
        item: {
          id: path,
          // v は API では使わない。差し替えた直後に、キャッシュされた古い画像を出さないため
          url: `${apiUrl}/${path}?w=800&h=600&v=${encodeURIComponent(image.registeredAt)}`,
          title: `U7S ${formatObjectNumber(image)}`,
          sourceUrl: null,
        },
      };
    }),
  ];
  return items
    .toSorted((a, b) => b.registeredAt.localeCompare(a.registeredAt))
    .map(({ item }) => item);
}
