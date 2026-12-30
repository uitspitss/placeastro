import type { client } from '@/lib/client';
import { toImagePath } from '@/lib/image-url';
import { type Catalogue, formatObjectNumber } from '@placeastro/shared';

type ListedImage = Pick<
  Awaited<ReturnType<typeof client.placeImages.list>>[number],
  'catalogue' | 'catalogueNumber' | 'commonName'
>;

type PreviewObject = {
  /** 選択肢の値を兼ねる。U7S とほかの画像で番号が同じでも重ならない */
  path: string;
  catalogue: Catalogue;
  name: string;
  commonName: string | null;
  label: string;
};

function toPreviewObject(image: ListedImage, isU7s: boolean): PreviewObject {
  const { catalogue, commonName } = image;
  const name = formatObjectNumber(image);
  return {
    path: toImagePath(image, { isU7s }),
    catalogue,
    name,
    commonName,
    label: [name, commonName, isU7s && '(U7S)'].filter(Boolean).join(' '),
  };
}

const orion: ListedImage = {
  catalogue: 'M',
  catalogueNumber: '42',
  commonName: 'Orion Nebula',
};

/** 一覧を取得する前や、取得できないときにも表示する */
export const defaultPreviewObject = toPreviewObject(orion, false);

/** 取得できていない一覧は undefined で渡す */
export function toPreviewObjects(
  placeImages: ListedImage[] = [orion],
  u7sImages: ListedImage[] = [],
): PreviewObject[] {
  const sorted = [
    ...placeImages.map((image) => ({ image, isU7s: false })),
    ...u7sImages.map((image) => ({ image, isU7s: true })),
  ].toSorted((a, b) =>
    a.image.catalogueNumber.localeCompare(b.image.catalogueNumber, 'en', {
      numeric: true,
    }),
  );
  // place_images には同じ天体の番号の画像を複数登録できるが、URL は 1 つしかない
  const byPath = new Map(
    sorted.map(({ image, isU7s }) => {
      const object = toPreviewObject(image, isU7s);
      return [object.path, object];
    }),
  );
  return [...byPath.values()];
}

export function initialPreviewObject(objects: PreviewObject[]): PreviewObject {
  return (
    objects.find(({ path }) => path === defaultPreviewObject.path) ??
    objects[0] ??
    defaultPreviewObject
  );
}
