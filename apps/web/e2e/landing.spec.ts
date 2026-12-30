import { expect, test } from '@playwright/test';

test('登録済みの天体とサイズを選ぶと、その画像の URL になる', async ({
  page,
}) => {
  await page.goto('/docs/');

  await expect(
    page.getByRole('heading', { level: 1, name: 'placeastro' }),
  ).toBeVisible();
  await expect(
    page.getByText('https://placeastro.u7s.dev/m/42?w=720&h=480'),
  ).toBeVisible();

  // seed.sql にある画像と通称。DB → API → oRPC → 選択肢 まで通っていることの確認
  await page
    .getByLabel('Object')
    .selectOption({ label: 'M51 Whirlpool Galaxy' });
  await page.getByRole('button', { name: 'NGC' }).click();
  await page
    .getByLabel('Object')
    .selectOption({ label: 'NGC7293 Helix Nebula' });
  await page.getByRole('button', { name: /OGP/ }).click();

  await expect(
    page.getByText('https://placeastro.u7s.dev/ngc/7293?w=1200&h=630'),
  ).toBeVisible();
  // 画像そのものは外部ホスト（imgix / placehold.co）に出ていくので、読み込みは待たない
  await expect(
    page.getByRole('img', { name: 'NGC7293 Helix Nebula' }),
  ).toHaveAttribute('src', '/ngc/7293?w=1200&h=630');
});
