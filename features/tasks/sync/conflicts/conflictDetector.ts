import type { ConflictEntityType } from "./conflict.types";
import { areValuesEqual, EDITABLE_FIELDS } from "./threeWayMerge";

/** Returns fields changed differently on both sides of the same base snapshot. */
export function detectConflictingFields(
  entityType: ConflictEntityType,
  base: Record<string, unknown>,
  local: Record<string, unknown>,
  server: Record<string, unknown>,
): string[] {
  return EDITABLE_FIELDS[entityType].filter(
    (field) =>
      !areValuesEqual(base[field], local[field]) &&
      !areValuesEqual(base[field], server[field]) &&
      !areValuesEqual(local[field], server[field]),
  );
}
