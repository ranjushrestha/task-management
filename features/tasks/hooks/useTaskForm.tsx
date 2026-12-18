import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import type { CreateTaskInput, Task } from "../types/task.types";

const useTaskForm = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (task: CreateTaskInput): Promise<Task> => {
      const { data, error } = await supabase.rpc("create_task_with_subtasks", {
        p_title: task.title,
        p_description: task.description ?? null,
        p_priority: task.priority,
        p_status: task.status,
        p_category: task.category,
        p_due_date: task.due_date ?? null,
        p_reminder_at: task.reminder_at ?? null,
        p_estimated_hours: task.estimated_hours ?? null,
        p_subtasks: task.subtasks ?? [],
      });

      if (error) {
        throw error;
      }

      if (!data) {
        throw new Error("Task creation returned no data.");
      }

      return data as Task;
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["tasks"],
      });
    },
  });
};

export default useTaskForm;
