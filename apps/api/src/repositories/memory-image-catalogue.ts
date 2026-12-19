import type { ImageCatalogue, PlaceImage } from './image-catalogue';

/** D1 の current_timestamp と同じ形式にする */
function currentTimestamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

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
