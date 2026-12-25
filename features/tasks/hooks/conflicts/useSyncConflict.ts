import { useQuery } from "@tanstack/react-query";
import { getConflictById } from "../../repositories/conflicts/conflictLocalRepository";

export function useSyncConflict(id: string, userId: string | undefined) {
  return useQuery({
    queryKey: ["sync-conflict", userId, id],
    queryFn: () => getConflictById(id, userId!),
    enabled: Boolean(id && userId),
  });
}
