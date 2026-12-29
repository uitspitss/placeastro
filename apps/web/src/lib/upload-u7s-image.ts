const API_URL = import.meta.env.VITE_API_URL ?? '';

export class AlreadyRegisteredError extends Error {
  override name = 'AlreadyRegisteredError';
}

export async function uploadU7sImage({
  catalogue,
  catalogueNumber,
  file,
  replace,
}: {
  catalogue: string;
  catalogueNumber: string;
  file: File;
  replace: boolean;
}): Promise<void> {
  const path = `${catalogue.toLowerCase()}/${encodeURIComponent(catalogueNumber)}`;
  const res = await fetch(
    `${API_URL}/api/u7s-images/${path}?replace=${replace}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
      credentials: 'include',
    },
  );
  if (res.status === 409) throw new AlreadyRegisteredError(await res.text());
  if (!res.ok) throw new Error(await res.text());
}
