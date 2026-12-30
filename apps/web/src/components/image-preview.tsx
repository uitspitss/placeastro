import { type ImageSize, toImageUrl } from '@/lib/image-url';
import { placeImageQueries } from '@/lib/place-image-queries';
import { u7sImageQueries } from '@/lib/u7s-image-queries';
import { cn } from '@/lib/utils';
import { type Catalogue, catalogues } from '@placeastro/shared';
import { Button } from '@placeastro/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ImageUrlCard } from './image-url-card';
import { PreviewImage } from './preview-image';
import { initialPreviewObject, toPreviewObjects } from './preview-objects';

const PUBLIC_ORIGIN = 'https://placeastro.u7s.dev';

const catalogueNames: Record<Catalogue, string> = {
  M: 'M',
  NGC: 'NGC',
  IC: 'IC',
  SH2: 'Sh2',
};

type Preset = ImageSize & { name: string };

const landscape: Preset = { name: 'Landscape', width: 720, height: 480 };

const presets: Preset[] = [
  { name: 'Square', width: 400, height: 400 },
  landscape,
  { name: 'OGP', width: 1200, height: 630 },
  { name: 'Portrait', width: 480, height: 720 },
];

const headingClass =
  'text-xs font-medium uppercase tracking-widest text-muted-foreground';

const focusClass =
  'outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50';

type Props = {
  /** プレビュー画像の取得元。表示する URL は、どの環境でも本番のものにする */
  apiUrl: string;
};

export function ImagePreview({ apiUrl }: Props) {
  const placeImages = useQuery(placeImageQueries.list());
  const u7sImages = useQuery(u7sImageQueries.list());
  const lists = [placeImages, u7sImages];
  const isPending = lists.some((list) => list.isPending);
  const failedLists = lists.filter((list) => list.isLoadingError);

  const [selectedPath, setSelectedPath] = useState<string>();
  const [size, setSize] = useState(landscape);
  const objectSelectId = useId();

  const objects = toPreviewObjects(placeImages.data, u7sImages.data);
  const selected =
    objects.find(({ path }) => path === selectedPath) ??
    initialPreviewObject(objects);
  const alt = [selected.name, selected.commonName].filter(Boolean).join(' ');

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <h2 className={headingClass}>Catalog</h2>
          <div className="grid grid-cols-4 gap-2">
            {catalogues.map(({ code }) => {
              const first = objects.find(({ catalogue }) => catalogue === code);
              const isSelected = selected.catalogue === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={isPending || !first}
                  onClick={() => {
                    if (first && !isSelected) setSelectedPath(first.path);
                  }}
                  className={cn(
                    'h-11 cursor-pointer rounded-lg border border-border bg-card font-[family-name:var(--font-mono)] text-sm transition-colors hover:border-primary/50',
                    'disabled:cursor-not-allowed disabled:hover:border-border',
                    !first &&
                      'border-dashed bg-transparent text-muted-foreground',
                    isSelected &&
                      'border-primary font-semibold text-primary disabled:hover:border-primary',
                    focusClass,
                  )}
                >
                  {catalogueNames[code]}
                </button>
              );
            })}
          </div>
          <label
            htmlFor={objectSelectId}
            className="text-xs text-muted-foreground"
          >
            Object
          </label>
          <select
            id={objectSelectId}
            value={selected.path}
            onChange={(event) => setSelectedPath(event.target.value)}
            disabled={isPending}
            aria-busy={isPending}
            className={cn(
              'h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm disabled:opacity-60',
              focusClass,
            )}
          >
            {objects
              .filter(({ catalogue }) => catalogue === selected.catalogue)
              .map(({ path, label }) => (
                <option key={path} value={path}>
                  {label}
                </option>
              ))}
          </select>
          {failedLists.length > 0 && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg border border-destructive bg-destructive/10 px-3 py-2 text-xs"
            >
              Some objects could not be loaded.
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  for (const list of failedLists) list.refetch();
                }}
              >
                Retry
              </Button>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className={headingClass}>Size</h2>
          <div className="grid grid-cols-2 gap-2">
            {presets.map((preset) => {
              const isSelected = preset.name === size.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSize(preset)}
                  className={cn(
                    'flex min-h-[52px] cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3 py-1.5 text-left transition-colors hover:border-primary/50',
                    isSelected && 'border-primary text-primary',
                    focusClass,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-[18px] shrink-0 items-center justify-center"
                  >
                    <span
                      className={cn(
                        'rounded-[2px] border-[1.5px] border-current',
                        preset.width >= preset.height ? 'w-full' : 'h-full',
                      )}
                      style={{ aspectRatio: preset.width / preset.height }}
                    />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium">{preset.name}</span>
                    <span className="font-[family-name:var(--font-mono)] text-xs text-muted-foreground">
                      {preset.width} × {preset.height}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <PreviewImage
          src={toImageUrl(apiUrl, selected.path, size)}
          alt={alt}
          size={size}
        />
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
          <span>
            <strong className="font-semibold">{selected.name}</strong>{' '}
            <span className="text-muted-foreground">{selected.commonName}</span>
          </span>
          <span className="font-[family-name:var(--font-mono)] text-xs text-muted-foreground">
            {size.width} × {size.height}
          </span>
        </div>
        <ImageUrlCard
          url={toImageUrl(PUBLIC_ORIGIN, selected.path, size)}
          size={size}
          alt={alt}
        />
      </div>
    </div>
  );
}
