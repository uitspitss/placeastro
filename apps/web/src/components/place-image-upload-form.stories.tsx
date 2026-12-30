import { client } from '@/lib/client';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, mocked, spyOn, userEvent, waitFor } from 'storybook/test';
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
        commonName: 'Pleiades',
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

export const SavingName: Story = {
  play: async ({ canvas }) => {
    mocked(client.commonNames.save).mockRejectedValue(new Error('offline'));
    const alert = spyOn(window, 'alert').mockImplementation(() => {});

    await userEvent.type(canvas.getByLabelText('Number'), '42');
    await userEvent.type(canvas.getByLabelText('Name'), 'Orion Nebula');
    await userEvent.type(canvas.getByLabelText('Credits'), 'NASA');
    await userEvent.type(
      canvas.getByLabelText('Source URL'),
      'https://example.invalid/',
    );
    await userEvent.upload(
      canvas.getByLabelText('Image'),
      new File(['image'], 'orion.jpg', { type: 'image/jpeg' }),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Upload image' }));

    await waitFor(() => expect(alert).toHaveBeenCalled());
    await expect(client.commonNames.save).toHaveBeenCalledWith({
      catalogue: 'M',
      catalogueNumber: '42',
      commonName: 'Orion Nebula',
    });
    // 通称を保存できなければ、画像も登録しない
    await expect(client.placeImages.create).not.toHaveBeenCalled();
  },
};
