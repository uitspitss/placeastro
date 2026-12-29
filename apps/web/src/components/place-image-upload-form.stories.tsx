import { client } from '@/lib/client';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, mocked, userEvent } from 'storybook/test';
import { PlaceImageUploadForm } from './place-image-upload-form';

const meta = {
  component: PlaceImageUploadForm,
  tags: ['ai-generated'],
  beforeEach: () => {
    mocked(client.u7sImages.list).mockResolvedValue([
      {
        catalogue: 'M',
        catalogueNumber: '45',
        registeredAt: '2024-01-01 00:00:00',
      },
    ]);
  },
} satisfies Meta<typeof PlaceImageUploadForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const ReplacingU7s: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Credits')).toBeVisible();

    await userEvent.type(canvas.getByLabelText('Number'), '45');
    await expect(canvas.queryByRole('status')).toBeNull();

    await userEvent.click(canvas.getByLabelText('U7S (my own photo)'));
    await expect(canvas.queryByLabelText('Credits')).toBeNull();
    await expect(canvas.queryByLabelText('Source URL')).toBeNull();
    await expect(await canvas.findByRole('status')).toHaveTextContent(
      'U7S M45 is already registered',
    );
    await expect(
      canvas.getByRole('button', { name: 'Replace image' }),
    ).toBeVisible();
  },
};
