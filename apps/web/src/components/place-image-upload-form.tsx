import Uppy from '@uppy/core';
import { Dashboard, useUppyState } from '@uppy/react';
import { useEffect, useState } from 'react';
import '@uppy/core/dist/style.min.css';
import '@uppy/dashboard/dist/style.min.css';
import { client } from '@/lib/client';
import { placeImageQueries } from '@/lib/place-image-queries';
import { u7sImageQueries } from '@/lib/u7s-image-queries';
import { zodResolver } from '@hookform/resolvers/zod';
import { catalogues, formatObjectNumber } from '@placeastro/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import {
  type PlaceImageUpload,
  placeImageUploadSchema,
} from './place-image-upload-schema';

type FormValues = {
  isU7s: boolean;
  catalogue: string;
  catalogueNumber: string;
  credits: string;
  sourceUrl: string;
  file: File | undefined;
};

const defaultValues: FormValues = {
  isU7s: false,
  catalogue: 'M',
  catalogueNumber: '',
  credits: '',
  sourceUrl: '',
  file: undefined,
};

async function putFile(uploadUrl: string, file: File) {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!res.ok) throw new Error('Failed to upload file');
}

async function upload(data: PlaceImageUpload) {
  const { catalogue, catalogueNumber, file } = data;

  if (data.isU7s) {
    const { uploadUrl, uploadId } = await client.u7sImages.getUploadUrl({
      catalogue,
      catalogueNumber,
    });
    await putFile(uploadUrl, file);
    await client.u7sImages.register({ catalogue, catalogueNumber, uploadId });
    return;
  }

  const { uploadUrl, imgixUrl } = await client.placeImages.getUploadUrl({
    key: `${catalogue}/${crypto.randomUUID()}`,
  });
  await putFile(uploadUrl, file);
  await client.placeImages.create({
    catalogue,
    catalogueNumber,
    credits: data.credits,
    sourceUrl: data.sourceUrl,
    url: imgixUrl,
  });
}

export function PlaceImageUploadForm() {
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
          image.catalogueNumber === catalogueNumber,
      )
    : undefined;
  const [uppy] = useState(() => new Uppy());
  const files = useUppyState(uppy, (state) => state.files);
  const mutation = useMutation({
    mutationFn: upload,
  });

  const onSubmit = async (data: PlaceImageUpload) => {
    mutation.mutate(data, {
      onSuccess: () => {
        form.reset({ ...defaultValues, isU7s: data.isU7s });
        uppy.clear();
        queryClient.invalidateQueries({
          queryKey: data.isU7s
            ? u7sImageQueries.all()
            : placeImageQueries.all(),
        });
      },
      onError: (error) => {
        console.error('Upload failed:', error);
        alert('Upload failed. Please try again.');
      },
    });
  };

  useEffect(() => {
    if (!files) {
      alert('Please select a file to upload.');
      return;
    }

    const file = Object.values(files).map((value) => value.data)[0];
    if (!file || !(file instanceof File)) return;

    form.setValue('file', file);
  }, [files, form.setValue]);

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

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Image
          </span>
          <Dashboard uppy={uppy} height={200} />
          {form.formState.errors.file?.message && (
            <p className="text-xs text-destructive">
              {String(form.formState.errors.file.message)}
            </p>
          )}
        </div>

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
