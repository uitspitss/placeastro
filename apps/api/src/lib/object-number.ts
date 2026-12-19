import {
  type ObjectNumber,
  type PlaceImageError,
  objectNumberSchema,
} from '@placeastro/shared';
import { type Result, err, ok } from 'neverthrow';

type InvalidObjectNumber = Extract<
  PlaceImageError,
  { type: 'INVALID_OBJECT_NUMBER' }
>;

export function parseObjectNumber(
  catalogue: string,
  catalogueNumber: string,
): Result<ObjectNumber, InvalidObjectNumber> {
  const parsed = objectNumberSchema.safeParse({ catalogue, catalogueNumber });
  if (parsed.success) return ok(parsed.data);

  const isNumberInvalid = parsed.error.issues.some(
    ({ path }) => path[0] === 'catalogueNumber',
  );
  return err({
    type: 'INVALID_OBJECT_NUMBER',
    message: isNumberInvalid
      ? `Invalid object number: ${catalogue}/${catalogueNumber}`
      : `Unknown catalogue: ${catalogue.toUpperCase()}`,
  });
}
