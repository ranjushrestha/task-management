import { useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { darkTheme, lightTheme } from "../../../constant/themes";
import { useTheme } from "../../../context/ThemeContext";

type DailyProgress = {
  date: string;
  completed: number;
};

type ProgressScreenProps = {
  totalTasks?: number;
  completedTasks?: number;
  inProgressTasks?: number;
  todoTasks?: number;
  weeklyData?: DailyProgress[];
};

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

const ProgressChart = ({
  totalTasks = 0,
  completedTasks = 0,
  inProgressTasks = 0,
  todoTasks = 0,
  weeklyData = [],
}: ProgressScreenProps) => {
  const { theme: themeMode } = useTheme();

  const theme = themeMode === "dark" ? darkTheme : lightTheme;

  const styles = createStyles(theme);

  const [selectedDate, setSelectedDate] = useState(getDateKey(new Date()));

  const weekDays = useMemo(() => getWeekDays(new Date()), []);

  const chartData = useMemo(() => {
    const safeWeeklyData = Array.isArray(weeklyData) ? weeklyData : [];

    return weekDays.map((date) => {
      const dateKey = getDateKey(date);

      const record = safeWeeklyData.find((item) => item.date === dateKey);

      return {
        date: dateKey,
        day: date.toLocaleDateString("en-US", {
          weekday: "short",
        }),
        number: date.getDate(),
        completed: record?.completed ?? 0,
      };
    });
  }, [weekDays, weeklyData]);

  const maxCompleted = Math.max(...chartData.map((item) => item.completed), 1);

  const selectedDay = chartData.find((item) => item.date === selectedDate);

  const completionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const selectedDateLabel = new Date(
    `${selectedDate}T12:00:00`,
  ).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.iconButton} activeOpacity={0.7}>
            <Text style={styles.headerIcon}>‹</Text>
          </TouchableOpacity>

          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconButton} activeOpacity={0.7}>
              <Text style={styles.headerIcon}>⚙</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.iconButton} activeOpacity={0.7}>
              <Text style={styles.headerIcon}>♧</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Title */}
        <View style={styles.titleContainer}>
          <Text style={styles.title}>Your Progress</Text>

          <Text style={styles.subtitle}>{selectedDateLabel}</Text>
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
                      ? theme.primary
                      : theme.secondaryBackground,
                  },
                ]}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.dayName,
                    {
                      color: isSelected ? theme.textOnPrimary : theme.textMuted,
                    },
                  ]}
                >
                  {day.day}
                </Text>

                <Text
                  style={[
                    styles.dayNumber,
                    {
                      color: isSelected ? theme.textOnPrimary : theme.text,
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
              <Text style={styles.chartTitle}>Weekly activity</Text>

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
                            ? theme.primary
                            : theme.chartGrid,
                        },
                      ]}
                    />
                  </View>

                  <Text
                    style={[
                      styles.barLabel,
                      {
                        color: isSelected ? theme.primary : theme.textMuted,
                        fontWeight: isSelected ? "700" : "400",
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
            {selectedDay?.completed ?? 0} tasks completed on{" "}
            {selectedDay?.day ?? "selected day"}
          </Text>
        </View>

        {/* Statistics */}
        <View style={styles.statsGrid}>
          {/* Completed */}
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: theme.completedBackground,
              },
            ]}
          >
            <Text style={[styles.statNumber, { color: theme.completed }]}>
              {completedTasks}
            </Text>

            <Text style={styles.statLabel}>Completed tasks</Text>

            <Text style={styles.statIcon}>✓</Text>
          </View>

          {/* Total */}
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: theme.infoBackground,
              },
            ]}
          >
            <Text style={[styles.statNumber, { color: theme.info }]}>
              {totalTasks}
            </Text>

            <Text style={styles.statLabel}>Total tasks</Text>

            <Text style={styles.statIcon}>▤</Text>
          </View>

          {/* In progress */}
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: theme.inProgressBackground,
              },
            ]}
          >
            <Text style={[styles.statNumber, { color: theme.inProgress }]}>
              {inProgressTasks}
            </Text>

            <Text style={styles.statLabel}>In progress</Text>

            <Text style={styles.statIcon}>◷</Text>
          </View>

          {/* To do */}
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: theme.todoBackground,
              },
            ]}
          >
            <Text style={[styles.statNumber, { color: theme.todo }]}>
              {todoTasks}
            </Text>

            <Text style={styles.statLabel}>To do</Text>

            <Text style={styles.statIcon}>○</Text>
          </View>
        </View>

        {/* Completion rate */}
        <View style={styles.completionCard}>
          <View style={styles.completionHeader}>
            <Text style={styles.completionTitle}>Completion rate</Text>

            <Text style={styles.completionPercentage}>{completionRate}%</Text>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${completionRate}%`,
                },
              ]}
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

export default ProgressChart;

const createStyles = (theme: typeof lightTheme) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.background,
    },

    container: {
      flex: 1,
      backgroundColor: theme.background,
    },

    content: {
      paddingHorizontal: 20,
      paddingBottom: 30,
    },

    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 8,
      marginBottom: 24,
    },

    headerActions: {
      flexDirection: "row",
      gap: 12,
    },

    iconButton: {
      width: 42,
      height: 42,
      borderRadius: 24,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      justifyContent: "center",
      alignItems: "center",
    },

    headerIcon: {
      fontSize: 24,
      color: theme.icon,
    },

    titleContainer: {
      marginBottom: 20,
    },

    title: {
      fontSize: 27,
      fontWeight: "700",
      color: theme.text,
      letterSpacing: -0.8,
    },

    subtitle: {
      fontSize: 14,
      color: theme.textMuted,
      marginTop: 7,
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
      backgroundColor: theme.statCard,
      borderWidth: 1,
      borderColor: theme.border,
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
      color: theme.text,
    },

    chartSubtitle: {
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 4,
    },

    chartIcon: {
      height: 38,
      width: 38,
      borderRadius: 20,
      backgroundColor: theme.primary,
      justifyContent: "center",
      alignItems: "center",
    },

    chartArrow: {
      fontSize: 23,
      color: theme.textOnPrimary,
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
      color: theme.textMuted,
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
      color: theme.textSecondary,
      fontWeight: "500",
    },

    statIcon: {
      fontSize: 18,
      color: theme.icon,
      alignSelf: "flex-end",
    },

    completionCard: {
      backgroundColor: theme.statCard,
      borderWidth: 1,
      borderColor: theme.border,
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
      color: theme.text,
    },

    completionPercentage: {
      fontSize: 23,
      fontWeight: "700",
      color: theme.primary,
    },

    progressTrack: {
      height: 9,
      borderRadius: 10,
      backgroundColor: theme.progressTrack,
      overflow: "hidden",
    },

    progressFill: {
      height: "100%",
      borderRadius: 10,
      backgroundColor: theme.progressFill,
    },

    completionSubtitle: {
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 10,
    },
  });
