import { applyConflictResolution } from "../../repositories/conflicts/conflictLocalRepository";
import type { ParsedSyncConflict } from "./conflict.types";
import { threeWayMerge } from "./threeWayMerge";

export async function resolveConflictAutomatically(
  conflict: ParsedSyncConflict,
): Promise<{ needsManual: boolean; conflictingFields: string[] }> {
  const result = threeWayMerge(
    conflict.entity_type,
    conflict.base_payload,
    conflict.local_payload,
    conflict.server_payload,
  );
  if (result.conflictingFields.length > 0)
    return { needsManual: true, conflictingFields: result.conflictingFields };
  await applyConflictResolution({
    conflict,
    strategy: "MANUAL",
    resolvedPayload: result.merged,
  });
  return { needsManual: false, conflictingFields: [] };
}

/** Applies field selections, preserving automatically merged non-conflicting fields. */
export async function resolveConflictManually(
  conflict: ParsedSyncConflict,
  selectedValues: Record<string, unknown>,
): Promise<void> {
  const merge = threeWayMerge(
    conflict.entity_type,
    conflict.base_payload,
    conflict.local_payload,
    conflict.server_payload,
  );
  const resolved = { ...merge.merged, ...selectedValues };
  await applyConflictResolution({
    conflict,
    strategy: "MANUAL",
    resolvedPayload: resolved,
  });
}

export async function resolveConflictLocalWins(
  conflict: ParsedSyncConflict,
): Promise<void> {
  await applyConflictResolution({
    conflict,
    strategy: "LOCAL_WINS",
    resolvedPayload: conflict.local_payload,
  });
}

export async function resolveConflictServerWins(
  conflict: ParsedSyncConflict,
): Promise<void> {
  await applyConflictResolution({ conflict, strategy: "SERVER_WINS" });
}
