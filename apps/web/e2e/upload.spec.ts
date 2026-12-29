import { expect, test } from '@playwright/test';

test.describe('未ログイン', () => {
  // このブロックだけ storageState を捨ててセッション無しにする
  test.use({ storageState: { cookies: [], origins: [] } });

  test('/docs/upload は /docs/login に飛ばされる', async ({ page }) => {
    await page.goto('/docs/upload');

    await expect(page).toHaveURL(/\/docs\/login$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});

test.describe('ログイン済み', () => {
  test('/docs/upload が開く', async ({ page }) => {
    await page.goto('/docs/upload');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Upload' }),
    ).toBeVisible();
  });

  test('カタログ一覧が oRPC 経由でシードを返す', async ({ page }) => {
    await page.goto('/docs/upload');

    // seed.sql の credits。DB → API → oRPC → 描画 まで通っていることの確認
    await expect(page.getByText('Adam Evans')).toBeVisible();
  });

  test('U7S を登録すると一覧に並び、info を返す', async ({ page }) => {
    // R2 への PUT は実際のバケットに出ていくので通さず、登録の RPC だけを呼ぶ
    const res = await page.request.post('/api/rpc/u7sImages/register', {
      data: {
        json: {
          catalogue: 'M',
          catalogueNumber: '45',
          uploadId: '00000000-0000-4000-8000-000000000000',
        },
      },
    });
    expect(res.status()).toBe(200);

    await page.goto('/docs/upload');
    await expect(page.getByText('U7S M45')).toBeVisible();

    const info = await page.request.get('/u7s/m/45/info');
    expect(await info.json()).toEqual({
      name: 'M45',
      credit: null,
      sourceUrl: null,
    });
  });
});
