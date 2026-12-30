import type { ObjectNumber } from '@placeastro/shared';

export type ImageSize = { width: number; height: number };

export function toImagePath(
  {
    catalogue,
    catalogueNumber,
  }: Pick<ObjectNumber, 'catalogue' | 'catalogueNumber'>,
  { isU7s }: { isU7s: boolean },
): string {
  const path = `${catalogue.toLowerCase()}/${encodeURIComponent(catalogueNumber)}`;
  return isU7s ? `u7s/${path}` : path;
}

export function toImageUrl(
  origin: string,
  path: string,
  { width, height }: ImageSize,
): string {
  return `${origin}/${path}?w=${width}&h=${height}`;
}

const escapeAttribute = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

export function toImageHtml({
  url,
  size: { width, height },
  alt,
}: { url: string; size: ImageSize; alt: string }): string {
  return `<img src="${escapeAttribute(url)}" width="${width}" height="${height}" alt="${escapeAttribute(alt)}">`;
}
