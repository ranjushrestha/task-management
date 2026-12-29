import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import type { ThemeColors } from "../../../constant/themes";
import { useTheme } from "../../../context/ThemeContext";
import useCurrentUserId from "../../../hooks/useCurrentUserId";
import TaskCard from "../components/TaskCard";
import useTasks from "../hooks/useTasks";
import type { Task, TaskPriority, TaskStatus } from "../types/task.types";

type ViewMode = "list" | "kanban";

type DueDateFilter = "all" | "overdue" | "today" | "upcoming" | "no_due_date";

type SortOption = "newest" | "oldest" | "due_date" | "priority";

type Filters = {
  status: TaskStatus | "all";
  priority: TaskPriority | "all";
  category: Task["category"] | "all";
  dueDate: DueDateFilter;
};

const PRIORITY_ORDER: Record<TaskPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const DEFAULT_FILTERS: Filters = {
  status: "all",
  priority: "all",
  category: "all",
  dueDate: "all",
};

const getDateOnly = (date: string) => {
  const [year, month, day] = date.split("T")[0].split("-").map(Number);

  return new Date(year, month - 1, day);
};

const getToday = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

const TaskScreen = () => {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const KANBAN_COLUMNS = [
    { status: "todo", label: "To Do", color: theme.warning },
    { status: "in_progress", label: "In Progress", color: theme.primary },
    { status: "completed", label: "Completed", color: theme.success },
  ] as const;
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  // Debounce search by 350ms
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim().toLowerCase());
    }, 350);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const currentUserId = useCurrentUserId();

  const {
    data: tasks,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useTasks(currentUserId ?? "");

  const allTasks = tasks ?? [];

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) => value !== DEFAULT_FILTERS[key as keyof Filters],
  ).length;

  const filteredTasks = useMemo(() => {
    const today = getToday();

    const result = allTasks.filter((task) => {
      // Search by title and description
      if (debouncedSearch) {
        const title = task.title?.toLowerCase() ?? "";
        const description = task.description?.toLowerCase() ?? "";

        const matchesSearch =
          title.includes(debouncedSearch) ||
          description.includes(debouncedSearch);

        if (!matchesSearch) {
          return false;
        }
      }

      // Status filter
      if (filters.status !== "all" && task.status !== filters.status) {
        return false;
      }

      // Priority filter
      if (filters.priority !== "all" && task.priority !== filters.priority) {
        return false;
      }

      // Category filter
      if (filters.category !== "all" && task.category !== filters.category) {
        return false;
      }

      // Due date filter
      if (filters.dueDate !== "all") {
        if (filters.dueDate === "no_due_date") {
          if (task.due_date) return false;
        } else {
          if (!task.due_date) return false;

          const dueDate = getDateOnly(task.due_date);
          dueDate.setHours(0, 0, 0, 0);

          if (filters.dueDate === "overdue") {
            if (dueDate >= today || task.status === "completed") {
              return false;
            }
          }

          if (filters.dueDate === "today") {
            if (dueDate.getTime() !== today.getTime()) {
              return false;
            }
          }

          if (filters.dueDate === "upcoming") {
            if (dueDate <= today) return false;
          }
        }
      }

      return true;
    });

    // Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case "newest":
          return (
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );

        case "oldest":
          return (
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          );

        case "due_date": {
          if (!a.due_date && !b.due_date) return 0;
          if (!a.due_date) return 1;
          if (!b.due_date) return -1;

          return (
            getDateOnly(a.due_date).getTime() -
            getDateOnly(b.due_date).getTime()
          );
        }

        case "priority":
          return PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority];

        default:
          return 0;
      }
    });

    return result;
  }, [allTasks, filters, sortBy, debouncedSearch]);

  const openTask = (id: string) => {
    router.push({
      pathname: "/tasks/[id]",
      params: { id },
    });
  };

  const renderTaskCard = (item: Task) => (
    <TaskCard
      title={item.title}
      description={item.description}
      estimated_hours={item.estimated_hours}
      priority={item.priority}
      status={item.status}
      category={item.category}
      due_date={item.due_date}
      reminder_at={item.reminder_at}
      onPress={() => openTask(item.id)}
    />
  );

  if (!currentUserId || isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Failed to load tasks.</Text>
        <Pressable onPress={() => refetch()}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Screen heading */}
      <View style={styles.headingRow}>
        <View>
          <Text style={styles.heading}>My Tasks</Text>
          <Text style={styles.subtitle}>
            {filteredTasks.length} tasks found
          </Text>
        </View>

        <Pressable
          style={styles.filterButton}
          onPress={() => setFilterModalVisible(true)}
        >
          <Ionicons name="options-outline" size={20} color={theme.primary} />
          <Text style={styles.filterButtonText}>Filter</Text>

          {activeFilterCount > 0 && (
            <View style={styles.filterCount}>
              <Text style={styles.filterCountText}>{activeFilterCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={20} color={theme.textMuted} />

        <TextInput
          style={styles.searchInput}
          placeholder="Search tasks by title or description..."
          placeholderTextColor={theme.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />

        {searchQuery.length > 0 && (
          <Pressable onPress={() => setSearchQuery("")} hitSlop={10}>
            <Ionicons name="close-circle" size={19} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      {/* View switch */}
      <View style={styles.switchContainer}>
        <Pressable
          style={[
            styles.switchButton,
            viewMode === "list" && styles.activeSwitchButton,
          ]}
          onPress={() => setViewMode("list")}
        >
          <Ionicons
            name="list-outline"
            size={18}
            color={
              viewMode === "list" ? theme.textOnPrimary : theme.textSecondary
            }
          />
          <Text
            style={[
              styles.switchText,
              viewMode === "list" && styles.activeSwitchText,
            ]}
          >
            List
          </Text>
        </Pressable>

        <Pressable
          style={[
            styles.switchButton,
            viewMode === "kanban" && styles.activeSwitchButton,
          ]}
          onPress={() => setViewMode("kanban")}
        >
          <Ionicons
            name="grid-outline"
            size={18}
            color={
              viewMode === "kanban" ? theme.textOnPrimary : theme.textSecondary
            }
          />
          <Text
            style={[
              styles.switchText,
              viewMode === "kanban" && styles.activeSwitchText,
            ]}
          >
            Kanban
          </Text>
        </Pressable>
      </View>

      {/* Sorting */}
      <View style={styles.sortRow}>
        <Text style={styles.sortLabel}>Sort by</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sortOptions}
        >
          {[
            { value: "newest", label: "Newest" },
            { value: "oldest", label: "Oldest" },
            { value: "due_date", label: "Due date" },
            { value: "priority", label: "Priority" },
          ].map((option) => (
            <Pressable
              key={option.value}
              style={[
                styles.sortChip,
                sortBy === option.value && styles.activeSortChip,
              ]}
              onPress={() => setSortBy(option.value as SortOption)}
            >
              <Text
                style={[
                  styles.sortChipText,
                  sortBy === option.value && styles.activeSortChipText,
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* List view */}
      {viewMode === "list" && (
        <FlatList
          data={filteredTasks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshing={isRefetching}
          onRefresh={refetch}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <View style={styles.listTaskRow}>
              {/* <View style={styles.completionIndicator}>
                <Ionicons
                  name={
                    item.status === "completed"
                      ? "checkmark-circle"
                      : "ellipse-outline"
                  }
                  size={23}
                  color={item.status === "completed" ? theme.success : theme.textMuted}
                />
              </View> */}

              <View style={styles.taskCardWrapper}>{renderTaskCard(item)}</View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons
                name="clipboard-outline"
                size={38}
                color={theme.textMuted}
              />
              <Text style={styles.emptyTitle}>No tasks found</Text>
              <Text style={styles.emptySubtitle}>
                {debouncedSearch
                  ? "Try a different search term."
                  : "Try changing your filters."}
              </Text>
            </View>
          }
        />
      )}

      {/* Kanban view */}
      {viewMode === "kanban" && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.kanbanContainer}
          keyboardShouldPersistTaps="handled"
        >
          {KANBAN_COLUMNS.map((column) => {
            const columnTasks = filteredTasks.filter(
              (task) => task.status === column.status,
            );

            return (
              <View key={column.status} style={styles.kanbanColumn}>
                <View style={styles.columnHeader}>
                  <View style={styles.columnTitleRow}>
                    <View
                      style={[
                        styles.columnDot,
                        { backgroundColor: column.color },
                      ]}
                    />
                    <Text style={styles.columnTitle}>{column.label}</Text>
                  </View>

                  <View style={styles.countBadge}>
                    <Text style={styles.countText}>{columnTasks.length}</Text>
                  </View>
                </View>

                <FlatList
                  data={columnTasks}
                  keyExtractor={(item) => item.id}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.columnTaskList}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => (
                    <View style={styles.kanbanTaskCard}>
                      {renderTaskCard(item)}
                    </View>
                  )}
                  ListEmptyComponent={
                    <View style={styles.emptyColumn}>
                      <Text style={styles.emptyColumnText}>No tasks</Text>
                    </View>
                  }
                />
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Filter modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Filter Tasks</Text>
                <Text style={styles.modalSubtitle}>
                  Narrow down your task list
                </Text>
              </View>

              <Pressable
                onPress={() => setFilterModalVisible(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={22} color={theme.icon} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <FilterGroup
                styles={styles}
                title="Status"
                options={[
                  { label: "All", value: "all" },
                  { label: "To Do", value: "todo" },
                  { label: "In Progress", value: "in_progress" },
                  { label: "Completed", value: "completed" },
                ]}
                selected={filters.status}
                onSelect={(value) =>
                  updateFilter("status", value as Filters["status"])
                }
              />

              <FilterGroup
                styles={styles}
                title="Priority"
                options={[
                  { label: "All", value: "all" },
                  { label: "Low", value: "low" },
                  { label: "Medium", value: "medium" },
                  { label: "High", value: "high" },
                  { label: "Critical", value: "critical" },
                ]}
                selected={filters.priority}
                onSelect={(value) =>
                  updateFilter("priority", value as Filters["priority"])
                }
              />

              <FilterGroup
                styles={styles}
                title="Category"
                options={[
                  { label: "All", value: "all" },
                  { label: "Personal", value: "personal" },
                  { label: "Work", value: "work" },
                  { label: "Other", value: "other" },
                ]}
                selected={filters.category}
                onSelect={(value) =>
                  updateFilter("category", value as Filters["category"])
                }
              />

              <FilterGroup
                styles={styles}
                title="Due date"
                options={[
                  { label: "All", value: "all" },
                  { label: "Overdue", value: "overdue" },
                  { label: "Today", value: "today" },
                  { label: "Upcoming", value: "upcoming" },
                  { label: "No due date", value: "no_due_date" },
                ]}
                selected={filters.dueDate}
                onSelect={(value) =>
                  updateFilter("dueDate", value as DueDateFilter)
                }
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                style={styles.resetButton}
                onPress={() => setFilters(DEFAULT_FILTERS)}
              >
                <Text style={styles.resetButtonText}>Reset</Text>
              </Pressable>

              <Pressable
                style={styles.applyButton}
                onPress={() => setFilterModalVisible(false)}
              >
                <Text style={styles.applyButtonText}>
                  Show {filteredTasks.length} tasks
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

type FilterGroupProps = {
  styles: ReturnType<typeof createStyles>;
  title: string;
  options: { label: string; value: string }[];
  selected: string;
  onSelect: (value: string) => void;
};

const FilterGroup = ({
  styles,
  title,
  options,
  selected,
  onSelect,
}: FilterGroupProps) => (
  <View style={styles.filterGroup}>
    <Text style={styles.filterGroupTitle}>{title}</Text>

    <View style={styles.filterOptions}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          onPress={() => onSelect(option.value)}
          style={[
            styles.filterOption,
            selected === option.value && styles.selectedFilterOption,
          ]}
        >
          <Text
            style={[
              styles.filterOptionText,
              selected === option.value && styles.selectedFilterOptionText,
            ]}
          >
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  </View>
);

export default TaskScreen;

const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      paddingTop: 50,
      paddingHorizontal: 16,
      backgroundColor: theme.background,
    },

    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },

    headingRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 20,
    },

    heading: {
      fontSize: 27,
      fontWeight: "700",
      color: theme.text,
    },

    subtitle: {
      color: theme.textSecondary,
      fontSize: 13,
      marginTop: 4,
    },

    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 13,
      paddingHorizontal: 13,
      height: 48,
      marginBottom: 17,
    },

    searchInput: {
      flex: 1,
      height: "100%",
      color: theme.text,
      fontSize: 13,
    },

    filterButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
    },

    filterButtonText: {
      color: theme.primary,
      fontWeight: "600",
      fontSize: 13,
    },

    filterCount: {
      width: 19,
      height: 19,
      borderRadius: 10,
      backgroundColor: theme.primary,
      alignItems: "center",
      justifyContent: "center",
    },

    filterCountText: {
      color: theme.textOnPrimary,
      fontSize: 10,
      fontWeight: "700",
    },

    switchContainer: {
      flexDirection: "row",
      backgroundColor: theme.surface,
      borderRadius: 13,
      padding: 4,
      marginBottom: 17,
    },

    switchButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 11,
      borderRadius: 10,
    },

    activeSwitchButton: {
      backgroundColor: theme.primary,
    },

    switchText: {
      fontSize: 14,
      fontWeight: "600",
      color: theme.textSecondary,
    },

    activeSwitchText: {
      color: theme.textOnPrimary,
    },

    sortRow: {
      marginBottom: 15,
    },

    sortLabel: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: "600",
      marginBottom: 9,
    },

    sortOptions: {
      gap: 8,
    },

    sortChip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
    },

    activeSortChip: {
      backgroundColor: theme.surface,
      borderColor: theme.primary,
    },

    sortChipText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },

    activeSortChipText: {
      color: theme.primary,
      fontWeight: "700",
    },

    list: {
      flexGrow: 1,
      paddingBottom: 25,
    },

    listTaskRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 12,
    },

    completionIndicator: {
      paddingLeft: 2,
    },

    taskCardWrapper: {
      flex: 1,
    },

    kanbanContainer: {
      gap: 12,
      paddingBottom: 20,
    },

    kanbanColumn: {
      width: 285,
      backgroundColor: theme.surface,
      borderRadius: 18,
      padding: 12,
    },

    columnHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 15,
      paddingHorizontal: 3,
    },

    columnTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    columnDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
    },

    columnTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: theme.text,
    },

    countBadge: {
      minWidth: 25,
      height: 25,
      borderRadius: 13,
      backgroundColor: theme.card,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 7,
    },

    countText: {
      fontSize: 11,
      fontWeight: "700",
      color: theme.textSecondary,
    },

    columnTaskList: {
      flexGrow: 1,
      paddingBottom: 12,
    },

    kanbanTaskCard: {
      marginBottom: 11,
    },

    emptyColumn: {
      paddingVertical: 25,
      alignItems: "center",
    },

    emptyColumnText: {
      color: theme.textMuted,
      fontSize: 13,
    },

    emptyState: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 65,
    },

    emptyTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: theme.text,
      marginTop: 12,
    },

    emptySubtitle: {
      color: theme.textMuted,
      fontSize: 13,
      marginTop: 5,
    },

    errorText: {
      color: theme.text,
    },

    retryText: {
      color: theme.primary,
      marginTop: 12,
      fontWeight: "600",
    },

    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: theme.overlay,
    },

    modalContent: {
      maxHeight: "85%",
      backgroundColor: theme.modalBackground,
      borderTopLeftRadius: 25,
      borderTopRightRadius: 25,
      paddingHorizontal: 20,
      paddingTop: 23,
      paddingBottom: 25,
    },

    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 20,
    },

    modalTitle: {
      fontSize: 21,
      fontWeight: "700",
      color: theme.text,
    },

    modalSubtitle: {
      color: theme.textSecondary,
      fontSize: 12,
      marginTop: 4,
    },

    closeButton: {
      width: 35,
      height: 35,
      borderRadius: 18,
      backgroundColor: theme.surface,
      justifyContent: "center",
      alignItems: "center",
    },

    filterGroup: {
      marginBottom: 23,
    },

    filterGroupTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: theme.text,
      marginBottom: 11,
    },

    filterOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },

    filterOption: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 20,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
    },

    selectedFilterOption: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },

    filterOptionText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },

    selectedFilterOptionText: {
      color: theme.textOnPrimary,
      fontWeight: "700",
    },

    modalFooter: {
      flexDirection: "row",
      gap: 10,
      paddingTop: 15,
    },

    resetButton: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.surface,
      borderRadius: 12,
      paddingVertical: 14,
    },

    resetButtonText: {
      color: theme.textSecondary,
      fontWeight: "700",
    },

    applyButton: {
      flex: 2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.primary,
      borderRadius: 12,
      paddingVertical: 14,
    },

    applyButtonText: {
      color: theme.textOnPrimary,
      fontWeight: "700",
    },
  });
