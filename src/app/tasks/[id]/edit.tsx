import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";

import TaskForm, {
  TaskFormData,
} from "../../../../features/tasks/components/TaskForm";

import useTaskUpdate from "../../../../features/tasks/hooks/useTaskUpdate";

import { getTaskDetailsLocally } from "../../../../features/tasks/repositories/taskLocalRepository";

import type { ThemeColors } from "../../../../constant/themes";
import { useTheme } from "../../../../context/ThemeContext";
import useCurrentUserId from "../../../../hooks/useCurrentUserId";

const EditTask = () => {
  const { id } = useLocalSearchParams<{ id: string }>();

  const { theme } = useTheme();
  const styles = createStyles(theme);

  const currentUserId = useCurrentUserId();
  const updateTask = useTaskUpdate();

  // Read task and subtasks from SQLite.
  const { data, isLoading, isError } = useQuery({
    queryKey: ["task-edit", id, currentUserId],
    enabled: Boolean(id && currentUserId),

    queryFn: async () => {
      if (!id) {
        throw new Error("Task ID is required.");
      }

      const result = await getTaskDetailsLocally(id);

      if (!result || !result.task) {
        throw new Error("Task not found.");
      }

      return {
        task: result.task,
        subtasks: result.subtasks ?? [],
      };
    },
  });

  // Save task
  const handleSave = async (formData: TaskFormData) => {
    try {
      await updateTask.mutateAsync({
        taskId: id,
        data: formData,
      });

      Alert.alert("Success", "Task updated successfully.");
      router.back();
    } catch (error) {
      console.log("Update task error:", error);

      Alert.alert(
        "Update failed",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  // Loading
  if (!currentUserId || isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>Loading task...</Text>
      </View>
    );
  }

  // Error
  if (isError || !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={40} color={theme.error} />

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

// Theme-aware styles
const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingTop: 60,
      paddingHorizontal: 16,
      backgroundColor: theme.background,
    },

    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      backgroundColor: theme.background,
    },

    heading: {
      fontSize: 22,
      fontWeight: "700",
      color: theme.text,
      marginBottom: 20,
    },

    loadingText: {
      fontSize: 14,
      color: theme.textMuted,
    },

    errorText: {
      color: theme.error,
      fontSize: 15,
    },

    backText: {
      color: theme.primary,
      fontWeight: "600",
      padding: 10,
    },
  });
