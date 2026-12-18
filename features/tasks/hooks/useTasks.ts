import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import type { Task } from "../types/task.types";

const useTasks = (currentUserId: string) => {
  return useQuery({
    queryKey: ["tasks", "list", currentUserId],

    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", currentUserId);

      if (error) {
        throw error;
      }

      return (data ?? []) as Task[];
    },

    enabled: !!currentUserId,
  });
};

export default useTasks;
