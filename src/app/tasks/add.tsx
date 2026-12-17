import { router } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import TaskForm from "../../../features/tasks/components/TaskForm";
import useTaskForm from "../../../features/tasks/hooks/useTaskForm";
import useCurrentUserId from "../../../hooks/useCurrentUserId";
import { supabase } from "../../../lib/supabase";

const Add = () => {
  const currentUserId = useCurrentUserId();
  const addTask = useTaskForm(currentUserId ?? "");

  if (!currentUserId) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color="#D54215" />
      </View>
    );
  }
  const handleSave = async (data: any) => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    console.log("Authenticated UUID:", user?.id);
    console.log("Auth error:", error);
    console.log("Current user UUID:", currentUserId);

    addTask.mutate(
      {
        ...data,
        user_id: currentUserId,
      },
      {
        onSuccess: () => {
          router.push("/(tabs)/task");
        },
      },
    );
  };

  return (
    <View style={styles.container}>
      <TaskForm onSave={handleSave} />
    </View>
  );
};

export default Add;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 80,
    paddingHorizontal: 16,
  },
});
