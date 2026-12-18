import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import type { TaskFormData } from "../components/TaskForm";
import type { Task } from "../types/task.types";

type UpdateTaskVariables = {
  taskId: string;
  data: TaskFormData;
};

const useTaskUpdate = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      taskId,
      data,
    }: UpdateTaskVariables): Promise<Task> => {
      const { data: updatedTask, error } = await supabase.rpc(
        "update_task_with_subtasks",
        {
          p_task_id: taskId,
          p_title: data.title,
          p_description: data.description ?? null,
          p_priority: data.priority,
          p_status: data.status,
          p_category: data.category,
          p_due_date: data.due_date ?? null,
          p_reminder_at: data.reminder_at ?? null,
          p_estimated_hours: data.estimated_hours ?? null,
          p_subtasks: data.subtasks,
        },
      );

      if (error) {
        throw error;
      }

      if (!updatedTask) {
        throw new Error("Task update returned no data.");
      }

      return updatedTask as Task;
    },

    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["tasks"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["task", variables.taskId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["task-edit", variables.taskId],
        }),
      ]);
    },
  });
};

export default useTaskUpdate;
