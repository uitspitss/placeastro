import { currentTimestamp } from '../lib/current-timestamp';
import type { ImageCatalogue, PlaceImage } from './image-catalogue';

export function createMemoryImageCatalogue(
  initialImages: readonly PlaceImage[] = [],
): ImageCatalogue {
  const images = [...initialImages];

  return {
    async list() {
      return images.toSorted((a, b) =>
        a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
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
      const now = currentTimestamp();
      images.push({
        id: crypto.randomUUID(),
        ...image,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    },
  };
}
