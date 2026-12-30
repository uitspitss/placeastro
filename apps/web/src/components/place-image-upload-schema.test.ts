import { describe, expect, it } from 'vitest';
import { placeImageUploadSchema } from './place-image-upload-schema';

const file = (size: number, type: string) =>
  new File([new Uint8Array(size)], 'image', { type });

const u7s = {
  isU7s: true,
  catalogue: 'M',
  catalogueNumber: '45',
  commonName: '',
  credits: '',
  sourceUrl: '',
  file: file(1, 'image/jpeg'),
};

const messages = (input: unknown) =>
  placeImageUploadSchema.safeParse(input).error?.issues.map((i) => i.message);

describe('placeImageUploadSchema', () => {
  it('U7S はクレジットと出典がなくても通る', () => {
    expect(messages(u7s)).toBeUndefined();
  });

  it('通称は空でもよく、前後の空白を除く', () => {
    const commonNameOf = (commonName: string) =>
      placeImageUploadSchema.parse({ ...u7s, commonName }).commonName;
    expect(commonNameOf('')).toBe('');
    expect(commonNameOf('  ')).toBe('');
    expect(commonNameOf(' Pleiades ')).toBe('Pleiades');
    expect(messages({ ...u7s, commonName: 'a'.repeat(101) })).toHaveLength(1);
  });

  it('U7S でなければクレジットと出典が要る', () => {
    const { error } = placeImageUploadSchema.safeParse({
      ...u7s,
      isU7s: false,
    });
    expect(error?.issues.map(({ path }) => path[0])).toEqual([
      'credits',
      'sourceUrl',
    ]);
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])(
    'U7S は %s を 20 MB まで受け付ける',
    (type) => {
      expect(
        messages({ ...u7s, file: file(20_000_000, type) }),
      ).toBeUndefined();
    },
  );

  it.each([
    ['20 MB を超える', file(20_000_001, 'image/jpeg'), '20 MB'],
    ['TIFF の', file(1, 'image/tiff'), 'JPEG, PNG or WebP'],
  ])('U7S は%sファイルを拒否する', (_, tooLargeOrUnsupported, message) => {
    expect(messages({ ...u7s, file: tooLargeOrUnsupported })).toEqual([
      expect.stringContaining(message),
    ]);
  });
});
