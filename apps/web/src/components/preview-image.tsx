import type { ImageSize } from '@/lib/image-url';
import { cn } from '@/lib/utils';
import { Button } from '@placeastro/ui';
import { useState } from 'react';

type Props = {
  src: string;
  alt: string;
  size: ImageSize;
};

/** 枠の高さは固定する。画像の寸法に合わせると、サイズを選ぶたびにページが動く */
export function PreviewImage(props: Props) {
  const [attempt, setAttempt] = useState(0);

  return (
    <div className="h-[360px] rounded-xl border border-border bg-card p-5 sm:h-[520px]">
      <PreviewImageContent
        key={`${props.src} ${attempt}`}
        {...props}
        onRetry={() => setAttempt((current) => current + 1)}
      />
    </div>
  );
}

function PreviewImageContent({
  src,
  alt,
  size: { width, height },
  onRetry,
}: Props & { onRetry: () => void }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="flex h-full flex-col items-center justify-center gap-4 text-center text-sm"
      >
        <p>This image could not be loaded.</p>
        <Button variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center [container-type:size]">
      <div
        aria-busy={status === 'loading'}
        className={cn(
          'overflow-hidden rounded-sm',
          status === 'loading' && 'bg-secondary motion-safe:animate-pulse',
        )}
        style={{
          width: `min(100cqw, ${width}px, 100cqh * ${width / height})`,
          aspectRatio: `${width} / ${height}`,
        }}
      >
        <img
          src={src}
          alt={alt}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={cn(
            'block h-full w-full object-cover',
            status === 'loading' && 'opacity-0',
          )}
        />
      </div>
    </div>
  );
}
