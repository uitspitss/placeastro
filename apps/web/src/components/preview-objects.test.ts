import { describe, expect, it } from 'vitest';
import {
  defaultPreviewObject,
  initialPreviewObject,
  toPreviewObjects,
} from './preview-objects';

const image = (
  catalogue: 'M' | 'NGC' | 'IC' | 'SH2',
  catalogueNumber: string,
  commonName: string | null = null,
) => ({ catalogue, catalogueNumber, commonName });

const labels = (...args: Parameters<typeof toPreviewObjects>) =>
  toPreviewObjects(...args).map(({ label }) => label);

describe('toPreviewObjects', () => {
  it('パス、番号、通称、選択肢の表示を組み立てる', () => {
    expect(toPreviewObjects([image('M', '42', 'Orion Nebula')], [])).toEqual([
      {
        path: 'm/42',
        catalogue: 'M',
        name: 'M42',
        commonName: 'Orion Nebula',
        label: 'M42 Orion Nebula',
      },
    ]);
  });

  it('通称がなければ番号だけを表示する', () => {
    expect(labels([image('SH2', '155')], [])).toEqual(['Sh2-155']);
  });

  it('番号の順に並べ、U7S は同じ番号のほかの画像のすぐ後に置く', () => {
    expect(
      labels(
        [image('M', '101'), image('M', '45', 'Pleiades'), image('M', '5')],
        [image('M', '45', 'Pleiades'), image('M', '6')],
      ),
    ).toEqual(['M5', 'M6 (U7S)', 'M45 Pleiades', 'M45 Pleiades (U7S)', 'M101']);
  });

  it('同じ番号の画像が複数あっても 1 つにまとめる', () => {
    expect(labels([image('M', '42'), image('M', '42')], [])).toEqual(['M42']);
  });

  it('U7S 以外の一覧がなければ、M42 と U7S を選べるようにする', () => {
    expect(labels(undefined, [image('M', '45')])).toEqual([
      'M42 Orion Nebula',
      'M45 (U7S)',
    ]);
    expect(labels(undefined, undefined)).toEqual(['M42 Orion Nebula']);
  });
});

describe('initialPreviewObject', () => {
  it('M42 があれば M42 にする', () => {
    const objects = toPreviewObjects([image('M', '1'), image('M', '42')], []);
    expect(initialPreviewObject(objects).name).toBe('M42');
  });

  it('M42 がなければ先頭の天体にする', () => {
    const objects = toPreviewObjects([image('M', '16'), image('M', '1')], []);
    expect(initialPreviewObject(objects).name).toBe('M1');
  });

  it('一覧が空なら M42 にする', () => {
    expect(initialPreviewObject([])).toBe(defaultPreviewObject);
  });
});
