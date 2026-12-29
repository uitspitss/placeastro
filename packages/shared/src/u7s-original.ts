/** U7S の元画像として受け付ける形式 */
export const U7S_ORIGINAL_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

/** Cloudflare Images のバインディングが受け付ける入力の上限 */
export const U7S_ORIGINAL_MAX_BYTES = 20_000_000;
