import { describe, expect, it } from 'vitest';
import { toPlaceImageListItems } from './to-place-image-list-items';

const placeImage = (id: string, createdAt: string) => ({
  id,
  url: `https://example.invalid/${id}.jpg`,
  credits: 'NASA',
  sourceUrl: 'https://example.invalid/',
  createdAt,
});

describe('toPlaceImageListItems', () => {
  it('U7S を混ぜて、登録の新しい順に並べる', () => {
    const items = toPlaceImageListItems(
      [
        placeImage('newest', '2024-01-03 00:00:00'),
        placeImage('oldest', '2024-01-01 00:00:00'),
      ],
      [
        {
          catalogue: 'M',
          catalogueNumber: '45',
          registeredAt: '2024-01-02 00:00:00',
        },
      ],
      '',
    );
    expect(items.map(({ id }) => id)).toEqual(['newest', 'u7s/m/45', 'oldest']);
    expect(items[0]).toMatchObject({
      title: 'NASA',
      sourceUrl: 'https://example.invalid/',
    });
    expect(items[1]).toEqual({
      id: 'u7s/m/45',
      url: '/u7s/m/45?w=800&h=600&v=2024-01-02%2000%3A00%3A00',
      title: 'U7S M45',
      sourceUrl: null,
    });
  });
});
