import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { FileDropField } from './file-drop-field';

const photo = (name: string) =>
  new File([new Uint8Array(1_500_000)], name, { type: 'image/jpeg' });

const meta = {
  component: FileDropField,
  tags: ['ai-generated'],
  args: {
    label: 'Image',
    file: undefined,
    accept: 'image/*',
    onChange: fn(),
  },
  render: function Render(args) {
    const [file, setFile] = useState(args.file);
    return (
      <FileDropField
        {...args}
        file={file}
        onChange={(next) => {
          args.onChange(next);
          setFile(next);
        }}
      />
    );
  },
} satisfies Meta<typeof FileDropField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const WithError: Story = {
  args: { error: 'The file is required.' },
};

export const ChooseAndRemove: Story = {
  play: async ({ args, canvas }) => {
    const m45 = photo('m45.jpg');
    // 外したあとに同じファイルを選び直せることまで見る
    for (let i = 0; i < 2; i++) {
      await userEvent.upload(canvas.getByLabelText('Image'), m45);
      await expect(args.onChange).toHaveBeenLastCalledWith(m45);
      await expect(canvas.getByText('m45.jpg (1.5 MB)')).toBeVisible();

      await userEvent.click(
        canvas.getByRole('button', { name: 'Remove image' }),
      );
      await expect(args.onChange).toHaveBeenLastCalledWith(undefined);
      await expect(canvas.queryByText(/m45\.jpg/)).toBeNull();
    }
  },
};

export const Drop: Story = {
  play: async ({ args, canvas }) => {
    const m31 = photo('m31.jpg');
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(m31);
    const zone = canvas.getByText('Drop an image here, or click to choose');

    // fireEvent は DataTransfer の中のファイルを引き継がない
    const drag = (type: string) =>
      zone.dispatchEvent(
        new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }),
      );

    // false は preventDefault されたこと。されないとブラウザがファイルを開く
    await expect(drag('dragover')).toBe(false);
    await waitFor(() => expect(zone).toHaveAttribute('data-dragging', 'true'));
    await expect(drag('drop')).toBe(false);
    await waitFor(() => expect(zone).toHaveAttribute('data-dragging', 'false'));
    await expect(args.onChange).toHaveBeenCalledWith(m31);
    await expect(await canvas.findByText('m31.jpg (1.5 MB)')).toBeVisible();
  },
};
