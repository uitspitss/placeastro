import type { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { describe, expect, it, vi } from 'vitest';
import { getUploadUrl } from './place-image-service';

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(),
}));

const mockedGetSignedUrl = vi.mocked(getSignedUrl);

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
