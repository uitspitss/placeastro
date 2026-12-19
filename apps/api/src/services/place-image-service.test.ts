import type { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { describe, expect, it, vi } from 'vitest';
import { createPlaceImage, getUploadUrl } from './place-image-service';

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(),
}));

const mockedGetSignedUrl = vi.mocked(getSignedUrl);

function makeMockDb() {
  return {
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue(undefined),
    }),
  } as unknown as DrizzleD1Database;
}

describe('createPlaceImage', () => {
  it('正常な入力で登録が完了する', async () => {
    await expect(
      createPlaceImage(makeMockDb(), {
        catalogue: 'M',
        catalogueNumber: '42',
        credits: 'NASA',
        sourceUrl: 'https://nasa.gov',
        url: 'https://example.com/img.jpg',
      }),
    ).resolves.toBeUndefined();
  });

  it('DB の障害は値にせず throw する', async () => {
    const db = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockRejectedValue(new Error('constraint violation')),
      }),
    } as unknown as DrizzleD1Database;
    await expect(
      createPlaceImage(db, {
        catalogue: 'M',
        catalogueNumber: '42',
        credits: 'NASA',
        sourceUrl: 'https://nasa.gov',
        url: 'https://example.com/img.jpg',
      }),
    ).rejects.toThrow('constraint violation');
  });
});

describe('getUploadUrl', () => {
  const mockS3 = {} as S3Client;
  const bucket = 'test-bucket';
  const imgixHostname = 'img.example.com';

  it('正常時は uploadUrl と imgixUrl を返す', async () => {
    mockedGetSignedUrl.mockResolvedValue('https://signed-url.example.com');
    await expect(
      getUploadUrl(mockS3, bucket, imgixHostname, { key: 'M/test-uuid' }),
    ).resolves.toEqual({
      uploadUrl: 'https://signed-url.example.com',
      imgixUrl: 'https://img.example.com/M/test-uuid',
    });
  });

  it('S3 の障害は値にせず throw する', async () => {
    mockedGetSignedUrl.mockRejectedValue(new Error('S3 failure'));
    await expect(
      getUploadUrl(mockS3, bucket, imgixHostname, { key: 'M/test-uuid' }),
    ).rejects.toThrow('S3 failure');
  });
});
