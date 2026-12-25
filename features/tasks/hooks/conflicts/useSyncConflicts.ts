import { useQuery } from "@tanstack/react-query";
import { getOpenConflicts } from "../../repositories/conflicts/conflictLocalRepository";

export function useSyncConflicts(userId: string | undefined) {
  return useQuery({
    queryKey: ["sync-conflicts", userId],
    queryFn: () => getOpenConflicts(userId!),
    enabled: Boolean(userId),
    refetchInterval: 5000,
  });
}
