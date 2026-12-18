import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

import TaskForm, {
    TaskFormData,
} from "../../../../features/tasks/components/TaskForm";
import useTaskUpdate from "../../../../features/tasks/hooks/useTaskUpdate";
import type {
    Subtask,
    Task,
} from "../../../../features/tasks/types/task.types";
import useCurrentUserId from "../../../../hooks/useCurrentUserId";
import { supabase } from "../../../../lib/supabase";

const EditTask = () => {
  const { id } = useLocalSearchParams<{ id: string }>();
  const currentUserId = useCurrentUserId();
  const updateTask = useTaskUpdate();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["task-edit", id, currentUserId],
    enabled: Boolean(id && currentUserId),
    queryFn: async () => {
      const { data: task, error: taskError } = await supabase
        .from("tasks")
        .select("*")
        .eq("id", id)
        .eq("user_id", currentUserId!)
        .single();

      if (taskError) throw taskError;

      const { data: subtasks, error: subtaskError } = await supabase
        .from("subtasks")
        .select("*")
        .eq("task_id", id)
        .order("created_at", { ascending: true });

      if (subtaskError) throw subtaskError;

      return {
        task: task as Task,
        subtasks: (subtasks ?? []) as Subtask[],
      };
    },
  });

  const handleSave = async (formData: TaskFormData) => {
    try {
      await updateTask.mutateAsync({
        taskId: id,
        data: formData,
      });

      Alert.alert("Success", "Task updated successfully.");
      //   router.back();
    } catch (error) {
      console.log("Update task error:", error);
      Alert.alert(
        "Update failed",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  if (!currentUserId || isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#D54215" />
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={40} color="#DC2626" />
        <Text style={styles.errorText}>Unable to load this task.</Text>
        <Text onPress={() => router.back()} style={styles.backText}>
          Go back
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Edit Task</Text>

      <TaskForm
        key={data.task.id}
        initialTask={data.task}
        initialSubtasks={data.subtasks}
        onSave={handleSave}
      />
    </View>
  );
};

export default EditTask;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 60,
    paddingHorizontal: 16,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  heading: {
    fontSize: 22,
    fontWeight: "700",
    color: "#34383B",
    marginBottom: 20,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 15,
  },
  backText: {
    color: "#5B63B7",
    fontWeight: "600",
    padding: 10,
  },
});
