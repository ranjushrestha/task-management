import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { lightTheme } from "../../../constant/themes";
import { useTheme } from "../../../context/ThemeContext";
import useCurrentUserId from "../../../hooks/useCurrentUserId";
import useTasks from "../../tasks/hooks/useTasks";

const getDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getWeekDays = (date: Date) => {
  const current = new Date(date);
  const day = current.getDay();
  const difference = day === 0 ? -6 : 1 - day;

  current.setDate(current.getDate() + difference);

  return Array.from({ length: 7 }, (_, index) => {
    const nextDate = new Date(current);
    nextDate.setDate(current.getDate() + index);
    return nextDate;
  });
};

const ProgressScreen = () => {
  const currentUserId = useCurrentUserId();
  const { theme: colors } = useTheme();

  const {
    data: tasks = [],
    isLoading,
    isError,
    refetch,
  } = useTasks(currentUserId ?? "");

  const [selectedDate, setSelectedDate] = useState(getDateKey(new Date()));

  const styles = createStyles(colors);

  // Task statistics
  const totalTasks = tasks.length;

  const completedTasks = tasks.filter(
    (task) => task.status === "completed",
  ).length;

  const todoTasks = tasks.filter((task) => task.status === "todo").length;

  const inProgressTasks = tasks.filter(
    (task) => task.status === "in_progress",
  ).length;

  const overdueTasks = tasks.filter((task) => {
    if (!task.due_date || task.status === "completed") {
      return false;
    }

    return new Date(task.due_date).getTime() < new Date().setHours(0, 0, 0, 0);
  }).length;

  const completionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Weekly completed tasks
  const weekDays = useMemo(() => getWeekDays(new Date()), []);

  const chartData = weekDays.map((date) => {
    const dateKey = getDateKey(date);

    const completed = tasks.filter((task) => {
      if (task.status !== "completed" || !task.completed_at) {
        return false;
      }

      return getDateKey(new Date(task.completed_at)) === dateKey;
    }).length;

    return {
      date: dateKey,
      day: date.toLocaleDateString("en-US", {
        weekday: "short",
      }),
      number: date.getDate(),
      completed,
    };
  });

  const maxCompleted = Math.max(...chartData.map((item) => item.completed), 1);

  const selectedDay = chartData.find((day) => day.date === selectedDate);

  const selectedDateLabel = new Date(
    `${selectedDate}T12:00:00`,
  ).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const handleRefresh = () => {
    refetch();
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading your progress...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Unable to load progress</Text>

          <Text style={styles.loadingText}>Please try again.</Text>

          <TouchableOpacity style={styles.retryButton} onPress={handleRefresh}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Your Progress</Text>

            <Text style={styles.subtitle}>{selectedDateLabel}</Text>
          </View>

          <View style={styles.headerIcon}>
            <Text style={styles.headerIconText}>↗</Text>
          </View>
        </View>

        {/* Weekly date selector */}
        <View style={styles.weekContainer}>
          {chartData.map((day) => {
            const isSelected = selectedDate === day.date;

            return (
              <TouchableOpacity
                key={day.date}
                onPress={() => setSelectedDate(day.date)}
                style={[
                  styles.dayItem,
                  {
                    backgroundColor: isSelected
                      ? colors.primary
                      : colors.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayName,
                    {
                      color: isSelected
                        ? colors.textOnPrimary
                        : colors.textMuted,
                    },
                  ]}
                >
                  {day.day}
                </Text>

                <Text
                  style={[
                    styles.dayNumber,
                    {
                      color: isSelected ? colors.textOnPrimary : colors.text,
                    },
                  ]}
                >
                  {day.number}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Weekly activity chart */}
        <View style={styles.chartCard}>
          <View style={styles.chartHeader}>
            <View>
              <Text style={[styles.chartTitle, { color: colors.text }]}>
                Weekly activity
              </Text>

              <Text style={styles.chartSubtitle}>
                Tasks completed this week
              </Text>
            </View>

            <View style={styles.chartIcon}>
              <Text style={styles.chartArrow}>↗</Text>
            </View>
          </View>

          <View style={styles.chart}>
            {chartData.map((day) => {
              const isSelected = selectedDate === day.date;

              const height = (day.completed / maxCompleted) * 100;

              return (
                <TouchableOpacity
                  key={day.date}
                  onPress={() => setSelectedDate(day.date)}
                  style={styles.barColumn}
                  activeOpacity={0.8}
                >
                  <View style={styles.barArea}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${Math.max(height, 3)}%`,
                          backgroundColor: isSelected
                            ? colors.primary
                            : colors.chartLabel,
                        },
                      ]}
                    />
                  </View>

                  <Text
                    style={[
                      styles.barLabel,
                      {
                        color: isSelected ? colors.primary : colors.textMuted,
                      },
                    ]}
                  >
                    {day.day}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.selectedDayInfo}>
            {selectedDay?.completed ?? 0} tasks completed on {selectedDay?.day}
          </Text>
        </View>

        {/* Statistics cards */}
        <View style={styles.statsGrid}>
          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.completedBackground },
            ]}
          >
            <Text style={[styles.statNumber, { color: colors.completed }]}>
              {completedTasks}
            </Text>

            <Text style={styles.statLabel}>Completed tasks</Text>

            <Text style={styles.statIcon}>✓</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.infoBackground },
            ]}
          >
            <Text style={[styles.statNumber, { color: colors.info }]}>
              {totalTasks}
            </Text>

            <Text style={styles.statLabel}>Total tasks</Text>

            <Text style={styles.statIcon}>▤</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.inProgressBackground },
            ]}
          >
            <Text style={[styles.statNumber, { color: colors.inProgress }]}>
              {inProgressTasks}
            </Text>

            <Text style={styles.statLabel}>In progress</Text>

            <Text style={styles.statIcon}>◷</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.todoBackground },
            ]}
          >
            <Text style={[styles.statNumber, { color: colors.todo }]}>
              {todoTasks}
            </Text>

            <Text style={styles.statLabel}>To do</Text>

            <Text style={styles.statIcon}>○</Text>
          </View>
        </View>

        {/* Overdue tasks */}
        <View style={styles.overdueCard}>
          <View>
            <Text style={styles.overdueTitle}>Overdue tasks</Text>

            <Text style={styles.overdueSubtitle}>
              Tasks past their due date
            </Text>
          </View>

          <Text style={styles.overdueNumber}>{overdueTasks}</Text>
        </View>

        {/* Completion rate */}
        <View style={styles.completionCard}>
          <View style={styles.completionHeader}>
            <Text style={styles.completionTitle}>Completion rate</Text>

            <Text style={styles.completionPercentage}>{completionRate}%</Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[styles.progressFill, { width: `${completionRate}%` }]}
            />
          </View>

          <Text style={styles.completionSubtitle}>
            {completedTasks} of {totalTasks} tasks completed
          </Text>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

export default ProgressScreen;

const createStyles = (colors: typeof lightTheme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },

    container: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      paddingHorizontal: 20,
      paddingBottom: 30,
    },

    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: 12,
      backgroundColor: colors.background,
    },

    loadingText: {
      color: colors.textMuted,
      fontSize: 13,
    },

    errorTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: "600",
    },

    retryButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 12,
    },

    retryText: {
      color: colors.textOnPrimary,
      fontWeight: "600",
    },

    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 12,
      marginBottom: 24,
    },

    title: {
      fontSize: 27,
      fontWeight: "700",
      color: colors.text,
      letterSpacing: -0.8,
    },

    subtitle: {
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 6,
    },

    headerIcon: {
      height: 42,
      width: 42,
      borderRadius: 22,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: "center",
      alignItems: "center",
    },

    headerIconText: {
      fontSize: 23,
      color: colors.text,
    },

    weekContainer: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 5,
      marginBottom: 18,
    },

    dayItem: {
      flex: 1,
      height: 58,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
      gap: 5,
    },

    dayName: {
      fontSize: 11,
    },

    dayNumber: {
      fontSize: 13,
      fontWeight: "600",
    },

    chartCard: {
      backgroundColor: colors.statCard,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 22,
      padding: 18,
      marginBottom: 12,
    },

    chartHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 24,
    },

    chartTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },

    chartSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 4,
    },

    chartIcon: {
      height: 38,
      width: 38,
      borderRadius: 20,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
    },

    chartArrow: {
      fontSize: 23,
      color: colors.textOnPrimary,
    },

    chart: {
      height: 170,
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 9,
    },

    barColumn: {
      flex: 1,
      alignItems: "center",
    },

    barArea: {
      flex: 1,
      width: "100%",
      justifyContent: "flex-end",
      alignItems: "center",
    },

    bar: {
      width: "100%",
      maxWidth: 48,
      minHeight: 5,
      borderRadius: 30,
    },

    barLabel: {
      fontSize: 11,
      marginTop: 9,
    },

    selectedDayInfo: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 14,
      textAlign: "center",
    },

    statsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginBottom: 12,
    },

    statCard: {
      width: "48%",
      flexGrow: 1,
      minHeight: 120,
      borderRadius: 20,
      padding: 15,
      justifyContent: "space-between",
    },

    statNumber: {
      fontSize: 32,
      fontWeight: "600",
    },

    statLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: "500",
    },

    statIcon: {
      fontSize: 18,
      color: colors.textMuted,
      alignSelf: "flex-end",
    },

    overdueCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      padding: 18,
      marginBottom: 12,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },

    overdueTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },

    overdueSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 5,
    },

    overdueNumber: {
      fontSize: 26,
      fontWeight: "700",
      color: colors.error,
    },

    completionCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 20,
      padding: 18,
    },

    completionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 15,
    },

    completionTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
    },

    completionPercentage: {
      fontSize: 23,
      fontWeight: "700",
      color: colors.primary,
    },

    progressTrack: {
      height: 9,
      borderRadius: 10,
      backgroundColor: colors.progressTrack,
      overflow: "hidden",
    },

    progressFill: {
      height: "100%",
      borderRadius: 10,
      backgroundColor: colors.progressFill,
    },

    completionSubtitle: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 10,
    },
  });
