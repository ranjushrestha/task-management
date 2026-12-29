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
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "../../../context/AuthContext";
import { useTheme } from "../../../context/ThemeContext";
import useCurrentUserId from "../../../hooks/useCurrentUserId";
import useTasks from "../../tasks/hooks/useTasks";
import type { Task } from "../../tasks/types/task.types";

// Animated counter
const AnimatedCounter = ({
  value,
  color,
}: {
  value: number;
  color: string;
}) => {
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
    <Text style={[styles.statCount, { color }]}>
      {displayValue.toString().padStart(2, "0")}
    </Text>
  );
};

// Animated progress bar
const AnimatedProgressBar = ({
  progress,
  color,
  trackColor,
}: {
  progress: number;
  color: string;
  trackColor: string;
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
    <View style={[styles.progressTrack, { backgroundColor: trackColor }]}>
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
const DashboardSkeleton = ({
  theme,
}: {
  theme: ReturnType<typeof useTheme>["theme"];
}) => {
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
        <View
          style={[styles.skeletonAvatar, { backgroundColor: theme.skeleton }]}
        />

        <View style={{ gap: 7 }}>
          <View
            style={[
              styles.skeletonLine,
              { width: 80, backgroundColor: theme.skeleton },
            ]}
          />
          <View
            style={[
              styles.skeletonLine,
              { width: 120, backgroundColor: theme.skeleton },
            ]}
          />
        </View>
      </View>

      <View style={styles.skeletonHero}>
        <View
          style={[
            styles.skeletonLine,
            { width: "75%", height: 35, backgroundColor: theme.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            { width: "55%", height: 35, backgroundColor: theme.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            { width: "85%", backgroundColor: theme.skeleton },
          ]}
        />
      </View>

      <View style={styles.statsGrid}>
        {[1, 2, 3, 4].map((item) => (
          <View
            key={item}
            style={[styles.skeletonCard, { backgroundColor: theme.skeleton }]}
          >
            <View
              style={[
                styles.skeletonLine,
                { width: 85, backgroundColor: theme.skeletonHighlight },
              ]}
            />
            <View
              style={[
                styles.skeletonLine,
                {
                  width: 45,
                  height: 30,
                  backgroundColor: theme.skeletonHighlight,
                },
              ]}
            />
          </View>
        ))}
      </View>

      <View
        style={[
          styles.skeletonTask,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
          },
        ]}
      >
        <View
          style={[
            styles.skeletonLine,
            { width: 90, backgroundColor: theme.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            { width: "80%", height: 20, backgroundColor: theme.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            { width: "60%", backgroundColor: theme.skeleton },
          ]}
        />
      </View>

      <View
        style={[
          styles.skeletonTask,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
          },
        ]}
      >
        <View
          style={[
            styles.skeletonLine,
            { width: 90, backgroundColor: theme.skeleton },
          ]}
        />
        <View
          style={[
            styles.skeletonLine,
            { width: "70%", height: 20, backgroundColor: theme.skeleton },
          ]}
        />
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
  const { theme } = useTheme();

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
        color: theme.primary,
        description: "Tasks due today",
      },
      {
        title: "To Do",
        count: todoTasks.length,
        icon: "clipboard-outline" as const,
        color: theme.medium,
        description: "Waiting to start",
      },
      {
        title: "In Progress",
        count: inProgressTasks.length,
        icon: "hourglass-outline" as const,
        color: theme.pending,
        description: "Currently working",
      },
      {
        title: "Overdue",
        count: overdueTasks.length,
        icon: "alert-circle-outline" as const,
        color: theme.error,
        description: "Past due date",
      },
    ];
  }, [tasks, theme]);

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
        return theme.critical;
      case "high":
        return theme.high;
      case "medium":
        return theme.medium;
      default:
        return theme.low;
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
      style={({ pressed }) => [
        styles.taskCard,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
      onPress={() => router.push(`/tasks/${task.id}` as any)}
    >
      <View style={styles.taskHeader}>
        <View style={styles.taskTimeContainer}>
          <Ionicons name="time-outline" size={14} color={theme.icon} />
          <Text style={[styles.taskTime, { color: theme.textMuted }]}>
            {formatTime(task.due_date!)}
          </Text>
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
          <Text style={[styles.priorityText, { color: theme.textSecondary }]}>
            {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
          </Text>
        </View>
      </View>

      <Text style={[styles.taskTitle, { color: theme.text }]} numberOfLines={2}>
        {task.title}
      </Text>

      {!!task.description && (
        <Text
          style={[styles.taskDescription, { color: theme.textMuted }]}
          numberOfLines={1}
        >
          {task.description}
        </Text>
      )}

      <View style={styles.taskFooter}>
        <View
          style={[styles.taskCategory, { backgroundColor: theme.selected }]}
        >
          <Text style={[styles.categoryText, { color: theme.primary }]}>
            {task.category}
          </Text>
        </View>

        <View style={styles.taskStatus}>
          <Text style={[styles.taskStatusText, { color: theme.textMuted }]}>
            {getStatusLabel(task.status)}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={theme.iconMuted} />
        </View>
      </View>
    </Pressable>
  );

  const renderError = () => (
    <View
      style={[
        styles.emptyContainer,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      <View
        style={[styles.emptyIcon, { backgroundColor: theme.errorBackground }]}
      >
        <Ionicons name="cloud-offline-outline" size={27} color={theme.error} />
      </View>

      <Text style={[styles.emptyTitle, { color: theme.text }]}>
        Couldn't load tasks
      </Text>

      <Text style={[styles.emptyDescription, { color: theme.textMuted }]}>
        Something went wrong while loading your tasks. Please try again.
      </Text>

      <Pressable
        style={[styles.createButton, { backgroundColor: theme.primary }]}
        onPress={() => refetch()}
      >
        <Ionicons name="refresh" size={17} color={theme.textOnPrimary} />
        <Text style={[styles.createButtonText, { color: theme.textOnPrimary }]}>
          Try Again
        </Text>
      </Pressable>
    </View>
  );

  if (isLoading) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top"]}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <DashboardSkeleton theme={theme} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.userInfo}>
            <View style={[styles.avatar, { backgroundColor: theme.selected }]}>
              <Text style={[styles.avatarText, { color: theme.headingAccent }]}>
                {firstName.charAt(0).toUpperCase()}
              </Text>
            </View>

            <View>
              <Text style={[styles.greetingSmall, { color: theme.textMuted }]}>
                Good day,
              </Text>
              <Text style={[styles.userName, { color: theme.text }]}>
                {firstName}
              </Text>
            </View>
          </View>

          <Pressable
            style={[
              styles.settingsButton,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
            onPress={() => router.navigate("/(tabs)/profile" as any)}
          >
            <Ionicons name="settings-outline" size={21} color={theme.icon} />
          </Pressable>
        </View>

        {/* Hero */}
        <View style={styles.hero}>
          <Text style={[styles.heroTitle, { color: theme.headingAccent }]}>
            Start{" "}
            <Text style={[styles.heroBold, { color: theme.text }]}>
              today's
            </Text>
            {"\n"}tasks.
          </Text>

          <Text style={[styles.heroSubtitle, { color: theme.textMuted }]}>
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
                    {
                      backgroundColor:
                        index % 2 === 0
                          ? theme.statCard
                          : theme.secondaryBackground,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.statTop}>
                    <View
                      style={[
                        styles.statIcon,
                        { backgroundColor: theme.surface },
                      ]}
                    >
                      <Ionicons name={item.icon} size={17} color={item.color} />
                    </View>

                    <Text
                      style={[styles.statTitle, { color: theme.textSecondary }]}
                    >
                      {item.title}
                    </Text>
                  </View>

                  <View style={styles.statBottom}>
                    <AnimatedCounter value={item.count} color={theme.text} />
                    <Text
                      style={[
                        styles.statDescription,
                        { color: theme.textMuted },
                      ]}
                    >
                      {item.description}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Overall progress */}
            <View
              style={[
                styles.progressCard,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.progressHeader}>
                <View>
                  <Text style={[styles.progressTitle, { color: theme.text }]}>
                    Your progress
                  </Text>
                  <Text
                    style={[
                      styles.progressSubtitle,
                      { color: theme.textMuted },
                    ]}
                  >
                    Keep moving forward!
                  </Text>
                </View>

                <Text
                  style={[styles.progressPercentage, { color: theme.primary }]}
                >
                  {completionPercentage}%
                </Text>
              </View>

              <AnimatedProgressBar
                progress={completionPercentage}
                color={theme.progressFill}
                trackColor={theme.progressTrack}
              />

              <View style={styles.progressFooter}>
                <Text
                  style={[
                    styles.progressFooterText,
                    { color: theme.textMuted },
                  ]}
                >
                  {completedTasks} of {totalTasks} tasks completed
                </Text>

                <Ionicons
                  name="checkmark-circle"
                  size={17}
                  color={theme.success}
                />
              </View>
            </View>
          </>
        )}

        {/* Today's tasks */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Today's tasks
            </Text>
            <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
              Your schedule for today
            </Text>
          </View>

          <Pressable
            style={styles.viewAllButton}
            onPress={() => router.navigate("/(tabs)/task" as any)}
          >
            <Text style={[styles.viewAllText, { color: theme.primary }]}>
              View All
            </Text>
            <Ionicons name="arrow-forward" size={15} color={theme.primary} />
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
          <View
            style={[
              styles.emptyContainer,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
          >
            <View
              style={[styles.emptyIcon, { backgroundColor: theme.selected }]}
            >
              <Ionicons
                name="checkmark-done-outline"
                size={27}
                color={theme.primary}
              />
            </View>

            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              You're all caught up!
            </Text>

            <Text style={[styles.emptyDescription, { color: theme.textMuted }]}>
              No tasks scheduled for today. Enjoy your free time or create a new
              task.
            </Text>

            <Pressable
              style={[styles.createButton, { backgroundColor: theme.primary }]}
              onPress={() => router.push("/tasks/add")}
            >
              <Ionicons name="add" size={18} color={theme.textOnPrimary} />
              <Text
                style={[
                  styles.createButtonText,
                  { color: theme.textOnPrimary },
                ]}
              >
                Create Task
              </Text>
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
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontSize: 19,
    fontWeight: "700",
  },

  greetingSmall: {
    fontSize: 11,
    marginBottom: 2,
  },

  userName: {
    fontSize: 16,
    fontWeight: "700",
  },

  settingsButton: {
    width: 42,
    height: 42,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },

  // Hero
  hero: {
    marginBottom: 21,
  },

  heroTitle: {
    fontSize: 34,
    fontWeight: "400",
    lineHeight: 42,
    letterSpacing: -1,
  },

  heroBold: {
    fontWeight: "800",
  },

  heroSubtitle: {
    fontSize: 12,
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
    borderRadius: 19,
    padding: 13,
    justifyContent: "space-between",
    borderWidth: 1,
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
    alignItems: "center",
    justifyContent: "center",
  },

  statTitle: {
    fontSize: 11,
    fontWeight: "600",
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
    letterSpacing: -1,
  },

  statDescription: {
    fontSize: 9,
  },

  // Progress
  progressCard: {
    borderRadius: 19,
    padding: 17,
    marginBottom: 28,
    borderWidth: 1,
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
  },

  progressSubtitle: {
    fontSize: 11,
    marginTop: 4,
  },

  progressPercentage: {
    fontSize: 22,
    fontWeight: "800",
  },

  progressTrack: {
    height: 9,
    borderRadius: 10,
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
  },

  sectionSubtitle: {
    fontSize: 11,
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
  },

  // Task cards
  taskList: {
    gap: 12,
  },

  taskCard: {
    borderRadius: 19,
    padding: 16,
    borderWidth: 1,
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
    fontWeight: "600",
  },

  taskTitle: {
    fontSize: 17,
    fontWeight: "700",
  },

  taskDescription: {
    fontSize: 11,
    marginTop: 5,
  },

  taskFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
  },

  taskCategory: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },

  categoryText: {
    fontSize: 10,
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
  },

  // Empty and error states
  emptyContainer: {
    borderRadius: 19,
    padding: 25,
    alignItems: "center",
    borderWidth: 1,
  },

  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 6,
  },

  emptyDescription: {
    fontSize: 11,
    textAlign: "center",
    lineHeight: 18,
  },

  createButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 16,
  },

  createButtonText: {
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
  },

  skeletonHero: {
    gap: 10,
    marginBottom: 25,
  },

  skeletonLine: {
    height: 11,
    borderRadius: 6,
  },

  skeletonCard: {
    width: "48%",
    height: 119,
    borderRadius: 19,
    padding: 13,
    justifyContent: "space-between",
  },

  skeletonTask: {
    borderRadius: 19,
    padding: 17,
    gap: 13,
    marginBottom: 12,
    borderWidth: 1,
  },
});
