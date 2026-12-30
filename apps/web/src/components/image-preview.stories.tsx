import { client } from '@/lib/client';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, mocked, spyOn, userEvent, waitFor } from 'storybook/test';
import { ImagePreview } from './image-preview';

/**
 * ネットワークに依存させないため、画像はインライン SVG の data URI にする。
 * 末尾の # より後ろは無視されるので、パスと寸法を続けても同じ画像になる
 */
const stubOrigin = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice"><rect width="300" height="200" fill="hsl(280 40% 20%)"/><circle cx="150" cy="100" r="60" fill="hsl(36 72% 54%)"/></svg>',
)}#`;

const placeImage = (
  catalogue: 'M' | 'NGC',
  catalogueNumber: string,
  commonName: string | null,
) => ({
  id: `${catalogue}${catalogueNumber}`,
  url: 'https://example.invalid/image.jpg',
  credits: 'NASA',
  sourceUrl: 'https://example.invalid/',
  catalogue,
  catalogueNumber,
  commonName,
  createdAt: '2024-01-01 00:00:00',
  updatedAt: '2024-01-01 00:00:00',
  deletedAt: null,
});

const pleiades = {
  catalogue: 'M' as const,
  catalogueNumber: '45',
  commonName: 'Pleiades',
  registeredAt: '2024-01-01 00:00:00',
};

const pending = () => new Promise<never>(() => {});

const meta = {
  component: ImagePreview,
  tags: ['ai-generated'],
  args: { apiUrl: stubOrigin },
  beforeEach: () => {
    mocked(client.placeImages.list).mockResolvedValue([
      placeImage('M', '2', null),
      placeImage('M', '42', 'Orion Nebula'),
      placeImage('M', '45', 'Pleiades'),
      placeImage('NGC', '7293', 'Helix Nebula'),
    ]);
    mocked(client.u7sImages.list).mockResolvedValue([pleiades]);
  },
} satisfies Meta<typeof ImagePreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByLabelText('Object')).toBeEnabled());
    await expect(canvas.getByRole('button', { name: 'NGC' })).toBeEnabled();
    // 画像のないカタログ
    await expect(canvas.getByRole('button', { name: 'IC' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Sh2' })).toBeDisabled();
  },
};

export const Selecting: Story = {
  play: async ({ canvas }) => {
    const select = canvas.getByLabelText('Object');
    await waitFor(() => expect(select).toBeEnabled());

    await userEvent.selectOptions(select, 'M45 Pleiades (U7S)');
    await userEvent.click(canvas.getByRole('button', { name: /Portrait/ }));
    await expect(
      canvas.getByText('https://placeastro.u7s.dev/u7s/m/45?w=480&h=720'),
    ).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: /Portrait/ }),
    ).toHaveAttribute('aria-pressed', 'true');

    // 選択中のカタログを押し直しても、天体の選択は変わらない
    await userEvent.click(canvas.getByRole('button', { name: 'M' }));
    await expect(select).toHaveValue('u7s/m/45');

    await userEvent.click(canvas.getByRole('button', { name: 'NGC' }));
    await expect(select).toHaveValue('ngc/7293');
    await expect(
      canvas.getByText('https://placeastro.u7s.dev/ngc/7293?w=480&h=720'),
    ).toBeVisible();
  },
};

export const Copying: Story = {
  play: async ({ canvas }) => {
    const writeText = spyOn(navigator.clipboard, 'writeText');
    writeText.mockResolvedValue();

    await userEvent.click(canvas.getByRole('button', { name: 'Copy HTML' }));
    await expect(writeText).toHaveBeenLastCalledWith(
      '<img src="https://placeastro.u7s.dev/m/42?w=720&amp;h=480" width="720" height="480" alt="M42 Orion Nebula">',
    );
    await expect(
      await canvas.findByRole('button', { name: 'Copied' }),
    ).toBeVisible();

    writeText.mockRejectedValue(new Error('denied'));
    await userEvent.click(canvas.getByRole('button', { name: 'Copy URL' }));
    await expect(
      await canvas.findByRole('button', { name: 'Copy failed' }),
    ).toBeVisible();

    // 選び直すと、前の結果の表示は残らない
    await userEvent.click(canvas.getByRole('button', { name: /Square/ }));
    await expect(
      canvas.getByRole('button', { name: 'Copy URL' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: 'Copy HTML' }),
    ).toBeVisible();
  },
};

export const FixedFrame: Story = {
  play: async ({ canvas }) => {
    const image = await canvas.findByRole('img');
    const topBelowFrame = () =>
      canvas.getByText(/^Change w and h/).getBoundingClientRect().top;
    const top = topBelowFrame();

    for (const [name, ratio] of [
      [/Portrait/, 480 / 720],
      [/OGP/, 1200 / 630],
      [/Square/, 1],
    ] as const) {
      await userEvent.click(canvas.getByRole('button', { name }));
      const { width, height } = canvas.getByRole('img').getBoundingClientRect();
      await expect(width / height).toBeCloseTo(ratio, 1);
      await expect(topBelowFrame()).toBe(top);
    }
    await expect(image).not.toBeInTheDocument();
  },
};

export const LoadingList: Story = {
  beforeEach: () => {
    mocked(client.placeImages.list).mockImplementation(pending);
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Object')).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'M' })).toBeDisabled();

    // 一覧を待たずに、M42 のサイズは選べる
    await userEvent.click(canvas.getByRole('button', { name: /Square/ }));
    await expect(
      canvas.getByText('https://placeastro.u7s.dev/m/42?w=400&h=400'),
    ).toBeVisible();
  },
};

export const FailedList: Story = {
  beforeEach: () => {
    mocked(client.placeImages.list).mockRejectedValueOnce(new Error('offline'));
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'Some objects could not be loaded.',
    );
    const labels = () =>
      canvas.getAllByRole('option').map((option) => option.textContent);
    await expect(labels()).toEqual(['M42 Orion Nebula', 'M45 Pleiades (U7S)']);

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(labels()).toContain('M2'));
    await expect(canvas.queryByRole('alert')).toBeNull();
  },
};

export const FailedImage: Story = {
  args: { apiUrl: 'data:image/png,broken#' },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      'This image could not be loaded.',
    );
    await expect(
      canvas.getByText('https://placeastro.u7s.dev/m/42?w=720&h=480'),
    ).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Retry' })).toBeVisible();
  },
};
