import type { S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { describe, expect, it, vi } from 'vitest';
import {
  createPlaceImage,
  getPlaceImageByKey,
  getUploadUrl,
} from './place-image-service';

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: vi.fn(),
}));

const mockedGetSignedUrl = vi.mocked(getSignedUrl);

function makeMockDb(rows: unknown[] = []) {
  return {
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(rows),
        orderBy: vi.fn().mockResolvedValue(rows),
      }),
    }),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue(undefined),
    }),
  } as unknown as DrizzleD1Database;
}

describe('getPlaceImageByKey', () => {
  it('スラッシュなしのキーは INVALID_KEY を返す', async () => {
    const result = await getPlaceImageByKey(makeMockDb(), 'M42');
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe('INVALID_KEY');
    }
  });

  it('空の catalogue は INVALID_KEY を返す', async () => {
    const result = await getPlaceImageByKey(makeMockDb(), '/42');
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe('INVALID_KEY');
    }
  });

  it('未知のカタログ (IC) は INVALID_KEY を返す', async () => {
    const result = await getPlaceImageByKey(makeMockDb(), 'IC/434');
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe('INVALID_KEY');
    }
  });

  it('DB に存在しない場合は NOT_FOUND を返す', async () => {
    const result = await getPlaceImageByKey(makeMockDb([]), 'M/42');
    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.type).toBe('NOT_FOUND');
    }
  });

  it('正常なキーでデータがある場合は Ok を返す', async () => {
    const row = {
      id: '1',
      catalogue: 'M',
      catalogueNumber: '42',
      url: 'https://example.com/img.jpg',
      credits: 'NASA',
      sourceUrl: 'https://nasa.gov',
      createdAt: '2024-01-01',
      updatedAt: '2024-01-01',
      deletedAt: null,
    };
    const result = await getPlaceImageByKey(makeMockDb([row]), 'M/42');
    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value).toEqual(row);
    }
  });

  it('NGC カタログも正常動作する', async () => {
    const row = {
      id: '2',
      catalogue: 'NGC',
      catalogueNumber: '1234',
      url: 'https://example.com/img2.jpg',
      credits: 'ESA',
      sourceUrl: 'https://esa.int',
      createdAt: '2024-01-01',
      updatedAt: '2024-01-01',
      deletedAt: null,
    };
    const result = await getPlaceImageByKey(makeMockDb([row]), 'NGC/1234');
    expect(result.isOk()).toBe(true);
  });
});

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
