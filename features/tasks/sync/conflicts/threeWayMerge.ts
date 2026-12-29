import type { ConflictEntityType, MergeResult } from "./conflict.types";

export const EDITABLE_FIELDS: Record<ConflictEntityType, readonly string[]> = {
  task: [
    "title",
    "description",
    "priority",
    "status",
    "category",
    "due_date",
    "reminder_at",
    "estimated_hours",
    "completed_at",
  ],
  subtask: ["title", "is_completed"],
  comment: ["content"],
};

export function areValuesEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Three-way merge: keep the side that changed when the other side did not. */
export function threeWayMerge(
  entityType: ConflictEntityType,
  base: Record<string, unknown>,
  local: Record<string, unknown>,
  server: Record<string, unknown>,
): MergeResult {
  const merged: Record<string, unknown> = { ...server };
  const conflictingFields: string[] = [];
  const automaticallyMergedFields: string[] = [];

  for (const field of EDITABLE_FIELDS[entityType]) {
    const localChanged = !areValuesEqual(base[field], local[field]);
    const serverChanged = !areValuesEqual(base[field], server[field]);

    if (localChanged && !serverChanged) {
      merged[field] = local[field];
      automaticallyMergedFields.push(field);
    } else if (!localChanged && serverChanged) {
      merged[field] = server[field];
    } else if (localChanged && serverChanged) {
      if (areValuesEqual(local[field], server[field])) {
        merged[field] = local[field];
      } else {
        // Keep server as a safe preview default. The UI must ask the user.
        merged[field] = server[field];
        conflictingFields.push(field);
      }
    }
  }

  return { merged, conflictingFields, automaticallyMergedFields };
}
