import { currentTimestamp } from '../lib/current-timestamp';
import type { U7sImage, U7sImages } from './u7s-images';

export function createMemoryU7sImages(
  initialImages: readonly U7sImage[] = [],
): U7sImages {
  let images = [...initialImages];

  return {
    async list() {
      return images.toSorted((a, b) =>
        b.registeredAt.localeCompare(a.registeredAt),
      );
    },

    async findByObjectNumber({ catalogue, catalogueNumber }) {
      return images.find(
        (image) =>
          image.catalogue === catalogue &&
          image.catalogueNumber === catalogueNumber,
      );
    },

    async register(image) {
      images = images.filter(
        ({ catalogue, catalogueNumber }) =>
          catalogue !== image.catalogue ||
          catalogueNumber !== image.catalogueNumber,
      );
      images.push({ ...image, registeredAt: currentTimestamp() });
    },
  };
}
