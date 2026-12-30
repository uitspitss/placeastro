import { ImagePreview } from '@/components/image-preview';
import { createFileRoute } from '@tanstack/react-router';

const API_URL = import.meta.env.VITE_API_URL ?? '';

export const Route = createFileRoute('/')({
  component: Landing,
});

const otherEndpoints = [
  { path: '/random?w=600&h=480', label: 'Random image with dimensions' },
  { path: '/m/74/info', label: 'Name, credit and source as JSON' },
  {
    path: '/u7s/m/45',
    label: 'Photographed by the author, no credit overlay',
  },
];

function Landing() {
  return (
    <div className="flex flex-col">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 pt-14 pb-16">
        <div className="flex flex-col gap-3">
          <h1 className="font-[family-name:var(--font-display)] text-5xl font-bold italic leading-none tracking-tight sm:text-6xl">
            placeastro
          </h1>
          <p className="text-lg leading-relaxed text-muted-foreground">
            Placeholder images from the cosmos. Pick an object and a size, then
            copy the URL.
          </p>
        </div>
        <ImagePreview apiUrl={API_URL} />
      </div>

      <section className="border-t border-border/50 pt-12 pb-16">
        <div className="mx-auto max-w-5xl px-6">
          <h2 className="mb-5 font-[family-name:var(--font-display)] text-3xl font-semibold italic tracking-tight">
            Other endpoints
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {otherEndpoints.map(({ path, label }) => (
              <div
                key={path}
                className="flex flex-col gap-1 rounded-lg border border-border bg-card px-4 py-3.5"
              >
                <code className="font-[family-name:var(--font-mono)] text-sm text-primary">
                  {path}
                </code>
                <span className="text-xs text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border/50 py-8">
        <div className="mx-auto flex max-w-5xl items-center px-6">
          <span className="font-[family-name:var(--font-display)] text-sm italic text-muted-foreground">
            placeastro
          </span>
        </div>
      </footer>
    </div>
  );
}
