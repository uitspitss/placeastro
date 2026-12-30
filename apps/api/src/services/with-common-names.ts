import { type ObjectNumber, formatObjectNumber } from '@placeastro/shared';
import type { CommonName } from '../repositories/common-names';

type Numbered = Pick<ObjectNumber, 'catalogue' | 'catalogueNumber'>;

export function withCommonNames<Image extends Numbered>(
  images: Image[],
  names: CommonName[],
): (Image & { commonName: string | null })[] {
  const byObject = new Map(
    names.map((name) => [formatObjectNumber(name), name.commonName]),
  );
  return images.map((image) => ({
    ...image,
    commonName: byObject.get(formatObjectNumber(image)) ?? null,
  }));
}
