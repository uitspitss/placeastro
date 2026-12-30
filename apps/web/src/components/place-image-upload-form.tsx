import { client } from '@/lib/client';
import { placeImageQueries } from '@/lib/place-image-queries';
import { u7sImageQueries } from '@/lib/u7s-image-queries';
import { AlreadyRegisteredError, uploadU7sImage } from '@/lib/upload-u7s-image';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  U7S_ORIGINAL_TYPES,
  catalogues,
  formatObjectNumber,
} from '@placeastro/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { FileDropField } from './file-drop-field';
import {
  type PlaceImageUpload,
  placeImageUploadSchema,
} from './place-image-upload-schema';

type FormValues = {
  isU7s: boolean;
  catalogue: string;
  catalogueNumber: string;
  commonName: string;
  credits: string;
  sourceUrl: string;
  file: File | undefined;
};

const defaultValues: FormValues = {
  isU7s: false,
  catalogue: 'M',
  catalogueNumber: '',
  commonName: '',
  credits: '',
  sourceUrl: '',
  file: undefined,
};

async function upload({
  data,
  replace,
}: { data: PlaceImageUpload; replace: boolean }) {
  const { catalogue, catalogueNumber, commonName, file } = data;

  const saveCommonName = async () => {
    if (commonName) {
      await client.commonNames.save({ catalogue, catalogueNumber, commonName });
    }
  };

  if (data.isU7s) {
    // 画像より後に保存する。先にすると、登録済みで差し替えをやめても通称が変わる
    await uploadU7sImage({ catalogue, catalogueNumber, file, replace });
    await saveCommonName();
    return;
  }

  // 画像より先に保存する。後にすると、通称だけ失敗して送り直したときに画像が重複する
  await saveCommonName();
  const { uploadUrl, imgixUrl } = await client.placeImages.getUploadUrl({
    key: `${catalogue}/${crypto.randomUUID()}`,
  });
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!res.ok) throw new Error('Failed to upload file');
  await client.placeImages.create({
    catalogue,
    catalogueNumber,
    credits: data.credits,
    sourceUrl: data.sourceUrl,
    url: imgixUrl,
  });
}

export function PlaceImageUploadForm() {
  // form.reset() のあとは register() を呼び直す必要がある。React Compiler は
  // その結果をメモ化するので、2 枚目からの入力がフォームに届かなくなる
  'use no memo';

  const queryClient = useQueryClient();

  const form = useForm<FormValues, unknown, PlaceImageUpload>({
    resolver: zodResolver(placeImageUploadSchema),
    defaultValues,
  });
  const [isU7s, catalogue, catalogueNumber] = useWatch({
    control: form.control,
    name: ['isU7s', 'catalogue', 'catalogueNumber'],
  });
  const u7sImages = useQuery(u7sImageQueries.list());
  const replaced = isU7s
    ? u7sImages.data?.find(
        (image) =>
          image.catalogue === catalogue &&
          image.catalogueNumber === catalogueNumber.trim(),
      )
    : undefined;
  const mutation = useMutation({
    mutationFn: upload,
  });

  const onSubmit = async (data: PlaceImageUpload) => {
    mutation.mutate(
      { data, replace: replaced !== undefined },
      {
        onSuccess: () => {
          form.reset({ ...defaultValues, isU7s: data.isU7s });
          // 通称はどちらの一覧にも出るので、両方を取り直す
          queryClient.invalidateQueries({ queryKey: u7sImageQueries.all() });
          queryClient.invalidateQueries({ queryKey: placeImageQueries.all() });
        },
        onError: (error) => {
          // 登録済みのときも、画像の後で通称だけ失敗したときも、一覧を取り直すと
          // 差し替えの表示が出るので、確かめてから送り直せる
          queryClient.invalidateQueries({ queryKey: u7sImageQueries.all() });
          if (error instanceof AlreadyRegisteredError) {
            alert(`${error.message}. Submit again to replace it.`);
            return;
          }
          console.error('Upload failed:', error);
          alert('Upload failed. Please try again.');
        },
      },
    );
  };

  return (
    <div className="code-card rounded-xl p-6">
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            {...form.register('isU7s')}
          />
          U7S (my own photo)
        </label>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="catalogue"
            className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
          >
            Catalogue
          </label>
          <select
            id="catalogue"
            className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm transition-colors focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/25"
            {...form.register('catalogue')}
          >
            <option value="">Select catalogue</option>
            {catalogues.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          {form.formState.errors.catalogue?.message && (
            <p className="text-xs text-destructive">
              {String(form.formState.errors.catalogue?.message)}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="catalogueNumber"
            className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
          >
            Number
          </label>
          <input
            type="text"
            id="catalogueNumber"
            placeholder="e.g. 42"
            className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm transition-colors placeholder:text-muted-foreground/50 focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/25"
            inputMode="numeric"
            {...form.register('catalogueNumber')}
          />
          {form.formState.errors.catalogueNumber?.message && (
            <p className="text-xs text-destructive">
              {String(form.formState.errors.catalogueNumber.message)}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="commonName"
            className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
          >
            Name
          </label>
          <input
            type="text"
            id="commonName"
            placeholder="e.g. Orion Nebula"
            aria-describedby="commonNameHint"
            className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm transition-colors placeholder:text-muted-foreground/50 focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/25"
            {...form.register('commonName')}
          />
          <p id="commonNameHint" className="text-xs text-muted-foreground">
            Optional. Leave empty to keep the current name.
          </p>
          {form.formState.errors.commonName?.message && (
            <p className="text-xs text-destructive">
              {String(form.formState.errors.commonName.message)}
            </p>
          )}
        </div>

        {replaced && (
          <output className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-xs">
            U7S {formatObjectNumber(replaced)} is already registered. Uploading
            will replace it.
          </output>
        )}

        {!isU7s && (
          <>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="credits"
                className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
              >
                Credits
              </label>
              <input
                type="text"
                id="credits"
                placeholder="Photographer name"
                className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm transition-colors placeholder:text-muted-foreground/50 focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/25"
                {...form.register('credits')}
              />
              {form.formState.errors.credits?.message && (
                <p className="text-xs text-destructive">
                  {String(form.formState.errors.credits.message)}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="sourceUrl"
                className="text-xs font-medium uppercase tracking-widest text-muted-foreground"
              >
                Source URL
              </label>
              <input
                type="text"
                id="sourceUrl"
                placeholder="https://..."
                className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm transition-colors placeholder:text-muted-foreground/50 focus:border-primary/50 focus:outline-none focus:ring-1 focus:ring-primary/25"
                {...form.register('sourceUrl')}
              />
              {form.formState.errors.sourceUrl?.message && (
                <p className="text-xs text-destructive">
                  {String(form.formState.errors.sourceUrl.message)}
                </p>
              )}
            </div>
          </>
        )}

        <Controller
          control={form.control}
          name="file"
          render={({ field, fieldState }) => (
            <FileDropField
              label="Image"
              file={field.value}
              accept={isU7s ? U7S_ORIGINAL_TYPES.join(',') : 'image/*'}
              error={fieldState.error?.message}
              onChange={field.onChange}
            />
          )}
        />

        <button
          type="submit"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
          disabled={mutation.isPending}
        >
          <Upload className="h-3.5 w-3.5" />
          {mutation.isPending
            ? 'Uploading...'
            : replaced
              ? 'Replace image'
              : 'Upload image'}
        </button>
      </form>
    </div>
  );
}
