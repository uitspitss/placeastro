import { createApp } from './app';
import { createD1CommonNames } from './repositories/d1-common-names';
import { createD1ImageCatalogue } from './repositories/d1-image-catalogue';
import { createD1U7sImages } from './repositories/d1-u7s-images';

export default createApp((env) => ({
  imageCatalogue: createD1ImageCatalogue(env.DB),
  u7sImages: createD1U7sImages(env.DB),
  commonNames: createD1CommonNames(env.DB),
}));
