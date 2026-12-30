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

  test('U7S をアップロードすると一覧に並び、差し替えもできる', async ({
    page,
  }) => {
    await page.goto('/docs/upload');

    const submit = async (button: string, name = '') => {
      await page.getByLabel('U7S (my own photo)').check();
      await page.getByLabel('Number').fill('45');
      await page.getByLabel('Name').fill(name);
      await page.getByLabel('Image').setInputFiles('public/sepia.jpeg');
      const stored = page.waitForResponse(
        (res) => res.request().method() === 'PUT',
      );
      await page.getByRole('button', { name: button }).click();
      expect((await stored).status()).toBe(204);
    };

    await submit('Upload image', 'Seven Sisters');
    const image = page.getByRole('img', { name: 'U7S M45' });
    await expect(image).toBeVisible();
    // 元画像が保存され、変換して配信されるところまで通っていることの確認
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(800);

    await submit('Replace image');
    await expect(image).toHaveCount(1);

    const info = await page.request.get('/u7s/m/45/info');
    expect(await info.json()).toEqual({
      name: 'M45',
      // 2 回目は空欄で送ったので、1 回目の通称が残る
      commonName: 'Seven Sisters',
      credit: null,
      sourceUrl: null,
    });
  });
});
