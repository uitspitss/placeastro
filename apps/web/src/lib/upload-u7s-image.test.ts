import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlreadyRegisteredError, uploadU7sImage } from './upload-u7s-image';

const image = {
  catalogue: 'M',
  catalogueNumber: '45',
  file: new File(['x'], 'm45.jpg', { type: 'image/jpeg' }),
  replace: true,
};

const respond = (status: number) => {
  const fetch = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(status === 204 ? null : 'message', { status }),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe('uploadU7sImage', () => {
  it('元画像と、差し替えるかどうかを送る', async () => {
    const fetch = respond(204);
    await uploadU7sImage(image);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/u7s-images\/m\/45\?replace=true$/),
      expect.objectContaining({ method: 'PUT', body: image.file }),
    );
  });

  it('409 はほかの失敗と区別できる', async () => {
    respond(409);
    await expect(uploadU7sImage(image)).rejects.toThrow(AlreadyRegisteredError);
    respond(500);
    await expect(uploadU7sImage(image)).rejects.not.toThrow(
      AlreadyRegisteredError,
    );
  });
});
