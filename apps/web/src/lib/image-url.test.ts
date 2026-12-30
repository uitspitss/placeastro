import { describe, expect, it } from 'vitest';
import { toImageHtml, toImagePath, toImageUrl } from './image-url';

describe('toImagePath', () => {
  it.each([
    [{ catalogue: 'M', catalogueNumber: '42' }, false, 'm/42'],
    [{ catalogue: 'SH2', catalogueNumber: '155' }, false, 'sh2/155'],
    [{ catalogue: 'M', catalogueNumber: '45' }, true, 'u7s/m/45'],
    [{ catalogue: 'M', catalogueNumber: '42-a b' }, false, 'm/42-a%20b'],
  ] as const)('%o (U7S: %s) は %s', (objectNumber, isU7s, path) => {
    expect(toImagePath(objectNumber, { isU7s })).toBe(path);
  });
});

describe('toImageUrl', () => {
  const size = { width: 720, height: 480 };

  it('寸法を w と h で付ける', () => {
    expect(toImageUrl('https://example.invalid', 'm/42', size)).toBe(
      'https://example.invalid/m/42?w=720&h=480',
    );
  });

  it('origin が空なら同じオリジンのパスになる', () => {
    expect(toImageUrl('', 'm/42', size)).toBe('/m/42?w=720&h=480');
  });
});

describe('toImageHtml', () => {
  it('属性の値をエスケープする', () => {
    expect(
      toImageHtml({
        url: 'https://example.invalid/m/42?w=720&h=480',
        size: { width: 720, height: 480 },
        alt: 'M1 "<A&B>"',
      }),
    ).toBe(
      '<img src="https://example.invalid/m/42?w=720&amp;h=480" width="720" height="480" alt="M1 &quot;&lt;A&amp;B&gt;&quot;">',
    );
  });
});
