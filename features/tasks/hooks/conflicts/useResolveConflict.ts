import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ParsedSyncConflict } from "../../sync/conflicts/conflict.types";
import { resolveConflictManually } from "../../sync/conflicts/conflictResolutionService";
import { syncNow } from "../../sync/syncEngine";

export function useResolveConflict() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      conflict,
      payload,
    }: {
      conflict: ParsedSyncConflict;
      payload: Record<string, unknown>;
    }) => {
      await resolveConflictManually(conflict, payload);
      await syncNow();
    },
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["sync-conflicts", variables.conflict.user_id],
        }),
        queryClient.invalidateQueries({
          queryKey: [
            "sync-conflict",
            variables.conflict.user_id,
            variables.conflict.id,
          ],
        }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
      ]);
    },
  });
}
