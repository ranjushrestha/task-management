import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Animated,
  Easing,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "../../../context/AuthContext";
import useCurrentUserId from "../../../hooks/useCurrentUserId";
import useTasks from "../../tasks/hooks/useTasks";
import type { Task } from "../../tasks/types/task.types";

const COLORS = {
  background: "#F7F7FC",
  lavender: "#B8BDF0",
  primary: "#6269B7",
  dark: "#29283B",
  muted: "#9291A1",
  white: "#FFFFFF",
};

// Animated counter
const AnimatedCounter = ({ value }: { value: number }) => {
  const animatedValue = useRef(new Animated.Value(0)).current;
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const listener = animatedValue.addListener(({ value }) => {
      setDisplayValue(Math.round(value));
    });

    animatedValue.setValue(0);

    Animated.timing(animatedValue, {
      toValue: value,
      duration: 1000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    return () => {
      animatedValue.removeListener(listener);
    };
  }, [value, animatedValue]);

  return (
    <Text style={styles.statCount}>
      {displayValue.toString().padStart(2, "0")}
    </Text>
  );
};

// Animated progress bar
const AnimatedProgressBar = ({
  progress,
  color = COLORS.primary,
}: {
  progress: number;
  color?: string;
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(animatedValue, {
      toValue: Math.min(Math.max(progress, 0), 100),
      duration: 1000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, animatedValue]);

  const width = animatedValue.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });

  return (
    <View style={styles.progressTrack}>
      <Animated.View
        style={[
          styles.progressFill,
          {
            width,
            backgroundColor: color,
          },
        ]}
      />
    </View>
  );
};

// Skeleton loading component
const DashboardSkeleton = () => {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View style={{ opacity }}>
      <View style={styles.skeletonHeader}>
        <View style={styles.skeletonAvatar} />
        <View style={{ gap: 7 }}>
          <View style={[styles.skeletonLine, { width: 80 }]} />
          <View style={[styles.skeletonLine, { width: 120 }]} />
        </View>
      </View>

      <View style={styles.skeletonHero}>
        <View style={[styles.skeletonLine, { width: "75%", height: 35 }]} />
        <View style={[styles.skeletonLine, { width: "55%", height: 35 }]} />
        <View style={[styles.skeletonLine, { width: "85%" }]} />
      </View>

      <View style={styles.statsGrid}>
        {[1, 2, 3, 4].map((item) => (
          <View key={item} style={styles.skeletonCard}>
            <View style={[styles.skeletonLine, { width: 85 }]} />
            <View style={[styles.skeletonLine, { width: 45, height: 30 }]} />
          </View>
        ))}
      </View>

      <View style={styles.skeletonTask}>
        <View style={[styles.skeletonLine, { width: 90 }]} />
        <View style={[styles.skeletonLine, { width: "80%", height: 20 }]} />
        <View style={[styles.skeletonLine, { width: "60%" }]} />
      </View>

      <View style={styles.skeletonTask}>
        <View style={[styles.skeletonLine, { width: 90 }]} />
        <View style={[styles.skeletonLine, { width: "70%", height: 20 }]} />
      </View>
    </Animated.View>
  );
};

const isSameDay = (first: Date, second: Date) =>
  first.getFullYear() === second.getFullYear() &&
  first.getMonth() === second.getMonth() &&
  first.getDate() === second.getDate();

const formatTime = (date: string) => {
  return new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const HomeScreen = () => {
  const currentUserId = useCurrentUserId();
  const { session } = useAuth();

  const {
    data: tasks = [],
    isLoading,
    isError,
    refetch,
  } = useTasks(currentUserId ?? "");

  const [refreshing, setRefreshing] = useState(false);

  // Pull-to-refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);

    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  const userName =
    session?.user?.user_metadata?.full_name ||
    session?.user?.user_metadata?.name ||
    session?.user?.email?.split("@")[0] ||
    "there";

  const firstName = userName.split(" ")[0];

  const today = new Date();

  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const statistics = useMemo(() => {
    const todayTasks = tasks.filter((task) => {
      if (!task.due_date) return false;
      return isSameDay(new Date(task.due_date), today);
    });

    const todoTasks = tasks.filter((task) => task.status === "todo");

    const inProgressTasks = tasks.filter(
      (task) => task.status === "in_progress",
    );

    const overdueTasks = tasks.filter((task) => {
      if (!task.due_date || task.status === "completed") {
        return false;
      }

      return new Date(task.due_date) < startOfToday;
    });

    return [
      {
        title: "Today",
        count: todayTasks.length,
        icon: "calendar-outline" as const,
        color: "#6269B7",
        description: "Tasks due today",
      },
      {
        title: "To Do",
        count: todoTasks.length,
        icon: "clipboard-outline" as const,
        color: "#8B78C8",
        description: "Waiting to start",
      },
      {
        title: "In Progress",
        count: inProgressTasks.length,
        icon: "hourglass-outline" as const,
        color: "#D29B50",
        description: "Currently working",
      },
      {
        title: "Overdue",
        count: overdueTasks.length,
        icon: "alert-circle-outline" as const,
        color: "#D46D75",
        description: "Past due date",
      },
    ];
  }, [tasks]);

  const completedTasks = tasks.filter(
    (task) => task.status === "completed",
  ).length;

  const totalTasks = tasks.length;

  const completionPercentage =
    totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

  const todayTasks = useMemo(() => {
    return tasks
      .filter((task) => {
        if (!task.due_date) return false;

        return (
          isSameDay(new Date(task.due_date), today) &&
          task.status !== "completed"
        );
      })
      .sort(
        (a, b) =>
          new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime(),
      );
  }, [tasks]);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "critical":
        return "#D95C68";
      case "high":
        return "#E69A79";
      case "medium":
        return "#D5A64F";
      default:
        return "#72A88B";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "in_progress":
        return "In Progress";
      case "completed":
        return "Completed";
      default:
        return "To Do";
    }
  };

  const renderTask = (task: Task) => (
    <Pressable
      key={task.id}
      style={({ pressed }) => [styles.taskCard, pressed && { opacity: 0.85 }]}
      onPress={() => router.push(`/tasks/${task.id}` as any)}
    >
      <View style={styles.taskHeader}>
        <View style={styles.taskTimeContainer}>
          <Ionicons name="time-outline" size={14} color={COLORS.muted} />
          <Text style={styles.taskTime}>{formatTime(task.due_date!)}</Text>
        </View>

        <View style={styles.taskPriority}>
          <View
            style={[
              styles.priorityDot,
              {
                backgroundColor: getPriorityColor(task.priority),
              },
            ]}
          />
          <Text style={styles.priorityText}>
            {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
          </Text>
        </View>
      </View>

      <Text style={styles.taskTitle} numberOfLines={2}>
        {task.title}
      </Text>

      {!!task.description && (
        <Text style={styles.taskDescription} numberOfLines={1}>
          {task.description}
        </Text>
      )}

      <View style={styles.taskFooter}>
        <View style={styles.taskCategory}>
          <Text style={styles.categoryText}>{task.category}</Text>
        </View>

        <View style={styles.taskStatus}>
          <Text style={styles.taskStatusText}>
            {getStatusLabel(task.status)}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.muted} />
        </View>
      </View>
    </Pressable>
  );

  const renderError = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIcon}>
        <Ionicons name="cloud-offline-outline" size={27} color="#D46D75" />
      </View>

      <Text style={styles.emptyTitle}>Couldn't load tasks</Text>

      <Text style={styles.emptyDescription}>
        Something went wrong while loading your tasks. Please try again.
      </Text>

      <Pressable style={styles.createButton} onPress={() => refetch()}>
        <Ionicons name="refresh" size={17} color="#FFFFFF" />
        <Text style={styles.createButtonText}>Try Again</Text>
      </Pressable>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <DashboardSkeleton />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.userInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {firstName.charAt(0).toUpperCase()}
              </Text>
            </View>

            <View>
              <Text style={styles.greetingSmall}>Good day,</Text>
              <Text style={styles.userName}>{firstName}</Text>
            </View>
          </View>

          <Pressable
            style={styles.settingsButton}
            onPress={() => router.navigate("/(tabs)/profile" as any)}
          >
            <Ionicons name="settings-outline" size={21} color={COLORS.dark} />
          </Pressable>
        </View>

        {/* Hero */}
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>
            Start <Text style={styles.heroBold}>today's</Text>
            {"\n"}tasks.
          </Text>

          <Text style={styles.heroSubtitle}>
            Small steps today, big progress tomorrow.
          </Text>
        </View>

        {/* Statistics */}
        {!isError && (
          <>
            <View style={styles.statsGrid}>
              {statistics.map((item, index) => (
                <View
                  key={item.title}
                  style={[
                    styles.statCard,
                    index % 2 === 1 && styles.secondColumnCard,
                  ]}
                >
                  <View style={styles.statTop}>
                    <View style={styles.statIcon}>
                      <Ionicons name={item.icon} size={17} color={item.color} />
                    </View>

                    <Text style={styles.statTitle}>{item.title}</Text>
                  </View>

                  <View style={styles.statBottom}>
                    <AnimatedCounter value={item.count} />
                    <Text style={styles.statDescription}>
                      {item.description}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Overall progress */}
            <View style={styles.progressCard}>
              <View style={styles.progressHeader}>
                <View>
                  <Text style={styles.progressTitle}>Your progress</Text>
                  <Text style={styles.progressSubtitle}>
                    Keep moving forward!
                  </Text>
                </View>

                <Text style={styles.progressPercentage}>
                  {completionPercentage}%
                </Text>
              </View>

              <AnimatedProgressBar progress={completionPercentage} />

              <View style={styles.progressFooter}>
                <Text style={styles.progressFooterText}>
                  {completedTasks} of {totalTasks} tasks completed
                </Text>

                <Ionicons name="checkmark-circle" size={17} color="#72A88B" />
              </View>
            </View>
          </>
        )}

        {/* Today's tasks */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Today's tasks</Text>
            <Text style={styles.sectionSubtitle}>Your schedule for today</Text>
          </View>

          <Pressable
            style={styles.viewAllButton}
            onPress={() => router.navigate("/(tabs)/task" as any)}
          >
            <Text style={styles.viewAllText}>View All</Text>
            <Ionicons name="arrow-forward" size={15} color={COLORS.primary} />
          </Pressable>
        </View>

        {/* Error state */}
        {isError ? (
          renderError()
        ) : todayTasks.length > 0 ? (
          <View style={styles.taskList}>
            {todayTasks.slice(0, 3).map(renderTask)}
          </View>
        ) : (
          /* Empty state */
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="checkmark-done-outline"
                size={27}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.emptyTitle}>You're all caught up!</Text>

            <Text style={styles.emptyDescription}>
              No tasks scheduled for today. Enjoy your free time or create a new
              task.
            </Text>

            <Pressable
              style={styles.createButton}
              onPress={() => router.push("/tasks/add")}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={styles.createButtonText}>Create Task</Text>
            </Pressable>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
  },

  // Header

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 27,
  },

  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },

  avatar: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: "#E4C9B9",
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontSize: 19,
    fontWeight: "700",
    color: "#76564A",
  },

  greetingSmall: {
    fontSize: 11,
    color: COLORS.muted,
    marginBottom: 2,
  },

  userName: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.dark,
  },

  settingsButton: {
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EEEEF4",
  },

  // Hero

  hero: {
    marginBottom: 21,
  },

  heroTitle: {
    fontSize: 34,
    fontWeight: "400",
    lineHeight: 42,
    color: "#666AAB",
    letterSpacing: -1,
  },

  heroBold: {
    fontWeight: "800",
    color: COLORS.dark,
  },

  heroSubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 8,
  },

  // Statistics

  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 20,
  },

  statCard: {
    width: "48%",
    minHeight: 119,
    backgroundColor: COLORS.lavender,
    borderRadius: 19,
    padding: 13,
    justifyContent: "space-between",
  },

  secondColumnCard: {
    backgroundColor: "#E9E8F8",
  },

  statTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  statIcon: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  statTitle: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4E506C",
    flexShrink: 1,
  },

  statBottom: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    flexWrap: "wrap",
  },

  statCount: {
    fontSize: 27,
    fontWeight: "500",
    color: COLORS.dark,
    letterSpacing: -1,
  },

  statDescription: {
    fontSize: 9,
    color: "#77778E",
  },

  // Progress

  progressCard: {
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 17,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: "#EFEEF4",
  },

  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },

  progressTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.dark,
  },

  progressSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },

  progressPercentage: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.primary,
  },

  progressTrack: {
    height: 9,
    borderRadius: 10,
    backgroundColor: "#ECEBF5",
    overflow: "hidden",
  },

  progressFill: {
    height: "100%",
    borderRadius: 10,
  },

  progressFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 11,
  },

  progressFooterText: {
    fontSize: 10,
    color: COLORS.muted,
  },

  // Section

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.dark,
  },

  sectionSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },

  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  viewAllText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.primary,
  },

  // Task cards

  taskList: {
    gap: 12,
  },

  taskCard: {
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EFEEF4",
  },

  taskHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  taskTimeContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  taskTime: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: "500",
  },

  taskPriority: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  priorityDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },

  priorityText: {
    fontSize: 10,
    color: COLORS.muted,
    fontWeight: "600",
  },

  taskTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.dark,
  },

  taskDescription: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 5,
  },

  taskFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
  },

  taskCategory: {
    backgroundColor: "#F0EFF9",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },

  categoryText: {
    fontSize: 10,
    color: COLORS.primary,
    fontWeight: "600",
    textTransform: "capitalize",
  },

  taskStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  taskStatusText: {
    fontSize: 10,
    color: COLORS.muted,
  },

  // Empty and error states

  emptyContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 25,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EFEEF4",
  },

  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#EFEEFA",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.dark,
    marginBottom: 6,
  },

  emptyDescription: {
    fontSize: 11,
    color: COLORS.muted,
    textAlign: "center",
    lineHeight: 18,
  },

  createButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 16,
  },

  createButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },

  // Skeletons

  skeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 30,
  },

  skeletonAvatar: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: "#E4E3ED",
  },

  skeletonHero: {
    gap: 10,
    marginBottom: 25,
  },

  skeletonLine: {
    height: 11,
    borderRadius: 6,
    backgroundColor: "#E4E3ED",
  },

  skeletonCard: {
    width: "48%",
    height: 119,
    borderRadius: 19,
    backgroundColor: "#E8E7F2",
    padding: 13,
    justifyContent: "space-between",
  },

  skeletonTask: {
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 17,
    gap: 13,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#EFEEF4",
  },
});
