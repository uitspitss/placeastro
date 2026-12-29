import { type ObjectNumber, objectNumberSchema } from '@placeastro/shared';
import { captureException } from '@sentry/hono/cloudflare';

// DB には天体の番号の制約がない。1 行の不備で一覧と /random の全体を止めない
export function skipInvalidRows<
  Row extends { catalogue: string; catalogueNumber: string },
>(
  table: string,
  rows: Row[],
  identify: (row: Row) => string,
): (Row & ObjectNumber)[] {
  const valid: (Row & ObjectNumber)[] = [];
  const invalidIds: string[] = [];
  for (const row of rows) {
    const parsed = objectNumberSchema.safeParse(row);
    if (parsed.success) valid.push({ ...row, ...parsed.data });
    else invalidIds.push(identify(row));
  }
  if (invalidIds.length > 0) {
    const error = new Error(
      `Skipped ${table} rows with invalid object numbers: ${invalidIds.join(', ')}`,
    );
    console.error(error.message);
    captureException(error);
  }
  return valid;
}
