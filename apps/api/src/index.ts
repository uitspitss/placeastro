import { createApp } from './app';
import { createD1ImageCatalogue } from './repositories/d1-image-catalogue';

export default createApp((env) => createD1ImageCatalogue(env.DB));
