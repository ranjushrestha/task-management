import { router } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useTheme } from "../../../context/ThemeContext";
import TaskForm, {
  TaskFormData,
} from "../../../features/tasks/components/TaskForm";
import useTaskForm from "../../../features/tasks/hooks/useTaskForm";
import useCurrentUserId from "../../../hooks/useCurrentUserId";

const Add = () => {
  const currentUserId = useCurrentUserId();
  const addTask = useTaskForm(currentUserId);
  const { theme } = useTheme();
  if (!currentUserId) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#D54215" />
      </View>
    );
  }

  const handleSave = async (data: TaskFormData) => {
    try {
      await addTask.mutateAsync({
        ...data,
        subtasks: data.subtasks.map((item) => item.title),
      });

      router.replace("/(tabs)/task");
    } catch (error) {
      console.log("Add task error:", error);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgc }]}>
      <TaskForm onSave={handleSave} />
    </View>
  );
};
export default Add;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 40,
    paddingHorizontal: 8,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
