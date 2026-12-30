import { client } from '@/lib/client';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, mocked, spyOn, userEvent, waitFor } from 'storybook/test';
import { PlaceImageUploadForm } from './place-image-upload-form';

const registeredM45 = {
  catalogue: 'M' as const,
  catalogueNumber: '45',
  registeredAt: '2024-01-01 00:00:00',
  commonName: 'Pleiades',
};

const meta = {
  component: PlaceImageUploadForm,
  tags: ['ai-generated'],
  beforeEach: () => {
    mocked(client.u7sImages.list).mockResolvedValue([registeredM45]);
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
    mocked(client.commonNames.save).mockRejectedValueOnce(new Error('offline'));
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

export const U7sConflictKeepsName: Story = {
  // 一覧が古く、登録済みの M45 がまだ載っていない
  beforeEach: () => {
    mocked(client.u7sImages.list).mockResolvedValue([]);
  },
  play: async ({ canvas }) => {
    spyOn(window, 'fetch').mockResolvedValue(
      new Response('U7S M45 is already registered', { status: 409 }),
    );
    const alert = spyOn(window, 'alert').mockImplementation(() => {});

    await userEvent.click(canvas.getByLabelText('U7S (my own photo)'));
    await userEvent.type(canvas.getByLabelText('Number'), '45');
    await userEvent.type(canvas.getByLabelText('Name'), 'Seven Sisters');
    await userEvent.upload(
      canvas.getByLabelText('Image'),
      new File(['image'], 'm45.jpg', { type: 'image/jpeg' }),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Upload image' }));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'U7S M45 is already registered. Submit again to replace it.',
      ),
    );
    await expect(client.commonNames.save).not.toHaveBeenCalled();
  },
};

export const U7sNameFailureCanBeRetried: Story = {
  beforeEach: () => {
    mocked(client.u7sImages.list).mockResolvedValue([]);
  },
  play: async ({ canvas }) => {
    const upload = spyOn(window, 'fetch').mockImplementation(async () => {
      mocked(client.u7sImages.list).mockResolvedValue([registeredM45]);
      return new Response(null, { status: 204 });
    });
    mocked(client.commonNames.save).mockRejectedValueOnce(new Error('offline'));
    const alert = spyOn(window, 'alert').mockImplementation(() => {});

    await userEvent.click(canvas.getByLabelText('U7S (my own photo)'));
    await userEvent.type(canvas.getByLabelText('Number'), '45');
    await userEvent.type(canvas.getByLabelText('Name'), 'Seven Sisters');
    await userEvent.upload(
      canvas.getByLabelText('Image'),
      new File(['image'], 'm45.jpg', { type: 'image/jpeg' }),
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Upload image' }));

    await waitFor(() => expect(alert).toHaveBeenCalled());
    await expect(upload).toHaveBeenCalledOnce();
    // 画像は登録済みなので、送り直しは差し替えになる
    await expect(
      await canvas.findByRole('button', { name: 'Replace image' }),
    ).toBeVisible();
  },
};
