import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { router } from "expo-router";
import useCurrentUserId from "../../../hooks/useCurrentUserId";
import TaskCard from "../components/TaskCard";
import useTasks from "../hooks/useTasks";

const TaskScreen = () => {
  const currentUserId = useCurrentUserId();

  const {
    data: tasks,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useTasks(currentUserId ?? "");

  if (!currentUserId || isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#D54215" />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={styles.center}>
        <Text>Failed to load tasks.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={tasks ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <TaskCard
            title={item.title}
            description={item.description}
            estimated_hours={item.estimated_hours}
            priority={item.priority}
            status={item.status}
            category={item.category}
            due_date={item.due_date}
            reminder_at={item.reminder_at}
            onPress={() =>
              router.push({
                pathname: "/tasks/[id]",
                params: { id: item.id },
              })
            }
          />
        )}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text>No tasks found.</Text>
          </View>
        }
      />
    </View>
  );
};

export default TaskScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 50,
    paddingHorizontal: 16,
    backgroundColor: "#F4F3FC",
  },

  list: {
    flexGrow: 1,
    paddingBottom: 20,
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
