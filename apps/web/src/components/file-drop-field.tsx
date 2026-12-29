import { X } from 'lucide-react';
import { useState } from 'react';

type Props = {
  label: string;
  file: File | undefined;
  accept: string;
  error?: string;
  onChange: (file: File | undefined) => void;
};

const formatSize = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

export function FileDropField({ label, file, accept, error, onChange }: Props) {
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <label
        data-dragging={isDraggingOver}
        className="flex h-32 cursor-pointer items-center justify-center rounded-lg border border-dashed border-border bg-secondary px-4 text-center text-sm text-muted-foreground transition-colors focus-within:border-primary/50 hover:border-primary/50 data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/5"
        // dragover を止めないと、ブラウザが drop を発火せずファイルを開く
        onDragOver={(event) => {
          event.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDraggingOver(false);
          const dropped = event.dataTransfer.files[0];
          if (dropped) onChange(dropped);
        }}
      >
        <input
          type="file"
          aria-label={label}
          accept={accept}
          className="sr-only"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            // 空に戻さないと、外した直後に同じファイルを選んでも change が起きない
            event.target.value = '';
            if (selected) onChange(selected);
          }}
        />
        Drop an image here, or click to choose
      </label>
      {file && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate">
            {file.name} ({formatSize(file.size)})
          </span>
          <button
            type="button"
            aria-label="Remove image"
            className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground transition-colors hover:text-primary"
            onClick={() => onChange(undefined)}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
