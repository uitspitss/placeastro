import { type ImageSize, toImageHtml } from '@/lib/image-url';
import { Button } from '@placeastro/ui';
import { useEffect, useState } from 'react';
import { useCopyToClipboard } from 'usehooks-ts';

type Props = {
  url: string;
  size: ImageSize;
  alt: string;
};

export function ImageUrlCard({ url, size, alt }: Props) {
  const html = toImageHtml({ url, size, alt });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3.5">
        <code className="min-w-0 flex-[1_1_260px] font-[family-name:var(--font-mono)] text-sm text-primary [overflow-wrap:anywhere]">
          {url}
        </code>
        {/* 選び直したら「Copied」を消すため、コピーする文字列ごとに作り直す */}
        <div className="flex gap-2">
          <CopyButton key={url} text={url} label="Copy URL" />
          <CopyButton
            key={html}
            text={html}
            label="Copy HTML"
            variant="outline"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Change w and h to any size from 1 to 2000.
      </p>
    </div>
  );
}

function CopyButton({
  text,
  label,
  variant,
}: { text: string; label: string; variant?: 'outline' }) {
  const [, copy] = useCopyToClipboard();
  const [result, setResult] = useState<'Copied' | 'Copy failed'>();

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 2000);
    return () => clearTimeout(timer);
  }, [result]);

  return (
    <Button
      size="lg"
      variant={variant}
      onClick={async () =>
        setResult((await copy(text)) ? 'Copied' : 'Copy failed')
      }
    >
      {result ?? label}
    </Button>
  );
}
