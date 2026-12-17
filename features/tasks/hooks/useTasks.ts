import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";

const useTasks = (currentUserId: string) => {
  return useQuery({
    queryKey: ["tasks", "list", currentUserId],

    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", currentUserId);

      if (error) {
        throw error;
      }

      return (data ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        priority: row.priority,
        status: row.status,
        category: row.category,
        due_date: row.due_date,
        reminder_at: row.reminder_at,
        estimated_hours: row.estimated_hours,
      }));
    },

    enabled: !!currentUserId,
  });
};

export default useTasks;
