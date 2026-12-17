import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import { Task } from "../types/task.types";

const useTaskForm = (currentUserId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (task: Task) => {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      console.log("Session user:", sessionData.session?.user.id);
      console.log("Session error:", sessionError);
      console.log("Access token exists:", !!sessionData.session?.access_token);
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          user_id: currentUserId,
          title: task.title,
          description: task.description,
          priority: task.priority,
          status: task.status,
          category: task.category,
          due_date: task.due_date,
          reminder_at: task.reminder_at,
          estimated_hours: task.estimated_hours,
        })
        .select()
        .single();

      if (error) {
        console.log("Supabase insert error:", error);
        throw error;
      }

      return data;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "list", currentUserId],
      });
    },
  });
};

export default useTaskForm;
