import { type Result, err, ok } from 'neverthrow';

const MAX_DIMENSION = 2000;

export type Dimensions = { width: number; height: number };

export type InvalidDimensions = { type: 'INVALID_DIMENSIONS'; message: string };

function parseDimension(value: string): number | undefined {
  if (!/^\d+$/.test(value)) return undefined;
  const dimension = Number(value);
  return dimension >= 1 && dimension <= MAX_DIMENSION ? dimension : undefined;
}

export function parseDimensions({
  width,
  height,
}: { width: string; height: string }): Result<Dimensions, InvalidDimensions> {
  const w = parseDimension(width);
  const h = parseDimension(height);
  if (w === undefined || h === undefined) {
    return err({
      type: 'INVALID_DIMENSIONS',
      message: `w and h must be integers between 1 and ${MAX_DIMENSION}`,
    });
  }
  return ok({ width: w, height: h });
}
