import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";

const useTaskDelete = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (taskId: string) => {
      const { error } = await supabase.from("tasks").delete().eq("id", taskId);

      if (error) {
        throw error;
      }
    },

    onSuccess: async (_, taskId) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["tasks"],
        }),

        queryClient.removeQueries({
          queryKey: ["task", taskId],
        }),

        queryClient.removeQueries({
          queryKey: ["task-edit", taskId],
        }),
      ]);
    },
  });
};

export default useTaskDelete;
