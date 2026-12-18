import { Ionicons } from "@expo/vector-icons";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

type Assignee = {
  id: string;
  name: string;
  avatar_url?: string | null;
};

type TaskCardProps = {
  title: string;
  description?: string | null;
  estimated_hours?: number | null;
  priority?: string;
  status?: string;
  category?: string | null;
  due_date?: string | null;
  reminder_at?: string | null;
  assignees?: Assignee[];
  onPress?: () => void;
};

const TaskCard = ({
  title,
  description,
  estimated_hours,
  priority = "low",
  status = "todo",
  category,
  due_date,
  assignees = [],
  onPress,
}: TaskCardProps) => {
  const formatTime = (date?: string | null) => {
    if (!date) return null;

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) return null;

    return parsedDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatDay = (date?: string | null) => {
    if (!date) return "No due date";

    const taskDate = new Date(date);
    if (isNaN(taskDate.getTime())) return "No due date";

    const today = new Date();
    const tomorrow = new Date();
    tomorrow.setDate(today.getDate() + 1);

    if (taskDate.toDateString() === today.toDateString()) {
      return "Today";
    }

    if (taskDate.toDateString() === tomorrow.toDateString()) {
      return "Tomorrow";
    }

    return taskDate.toLocaleDateString([], {
      day: "numeric",
      month: "short",
    });
  };

  const formatDuration = (hours?: number | null) => {
    if (hours == null) return "Not estimated";
    if (hours === 0) return "0h";
    if (hours < 1) return `${Math.round(hours * 60)}m`;
    return `${hours}h`;
  };

  const priorityColors: Record<string, { bg: string; text: string }> = {
    low: { bg: "#E7F4EC", text: "#39845A" },
    medium: { bg: "#FFF3D9", text: "#AD7B21" },
    high: { bg: "#FCE8E6", text: "#C75A50" },
    critical: { bg: "#F8DDE0", text: "#A83245" },
  };

  const statusLabels: Record<string, string> = {
    todo: "To Do",
    in_progress: "In Progress",
    completed: "Completed",
  };

  const priorityStyle = priorityColors[priority] ?? priorityColors.low;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressedCard]}
      onPress={onPress}
    >
      {/* Top row */}
      <View style={styles.topRow}>
        <View
          style={[styles.priorityBadge, { backgroundColor: priorityStyle.bg }]}
        >
          <Text style={[styles.priorityText, { color: priorityStyle.text }]}>
            {priority.charAt(0).toUpperCase() + priority.slice(1)}
          </Text>
        </View>

        <View style={styles.avatars}>
          {assignees.slice(0, 3).map((person) => (
            <View key={person.id} style={styles.avatar}>
              {person.avatar_url ? (
                <Image
                  source={{ uri: person.avatar_url }}
                  style={styles.avatarImage}
                />
              ) : (
                <Text style={styles.avatarInitial}>
                  {person.name.charAt(0).toUpperCase()}
                </Text>
              )}
            </View>
          ))}

          {assignees.length > 3 && (
            <View style={styles.moreAvatar}>
              <Text style={styles.moreText}>+{assignees.length - 3}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Task information */}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>

        {!!description && (
          <Text style={styles.description} numberOfLines={2}>
            {description}
          </Text>
        )}
      </View>

      {/* Category and status */}
      <View style={styles.labelRow}>
        {!!category && (
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryText}>
              {category.charAt(0).toUpperCase() + category.slice(1)}
            </Text>
          </View>
        )}

        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>
            {statusLabels[status] ?? status}
          </Text>
        </View>
      </View>

      {/* Bottom row */}
      <View style={styles.bottomRow}>
        <View style={styles.dueInfo}>
          <Ionicons name="calendar-outline" size={14} color="#777687" />
          <Text style={styles.dateText}>{formatDay(due_date)}</Text>

          {formatTime(due_date) && (
            <Text style={styles.timeText}>{formatTime(due_date)}</Text>
          )}
        </View>

        <View style={styles.durationBadge}>
          <Ionicons name="time-outline" size={13} color="#777687" />
          <Text style={styles.durationText}>
            {formatDuration(estimated_hours)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
};

export default TaskCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: "#EEEDF3",
    minHeight: 175,
    justifyContent: "space-between",
  },

  pressedCard: {
    opacity: 0.85,
  },

  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  priorityBadge: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },

  priorityText: {
    fontSize: 11,
    fontWeight: "700",
  },

  avatars: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatar: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: "#D9D9D9",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    marginLeft: -8,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  avatarImage: {
    width: "100%",
    height: "100%",
  },

  avatarInitial: {
    fontSize: 11,
    fontWeight: "600",
    color: "#555555",
  },

  moreAvatar: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: "#6269C5",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -8,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  moreText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#FFFFFF",
  },

  info: {
    marginTop: 13,
  },

  title: {
    fontSize: 17,
    fontWeight: "700",
    color: "#29283B",
  },

  description: {
    fontSize: 12,
    color: "#898898",
    marginTop: 5,
    lineHeight: 18,
  },

  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 12,
  },

  categoryBadge: {
    backgroundColor: "#EFEEF8",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 15,
  },

  categoryText: {
    color: "#6269A8",
    fontSize: 10,
    fontWeight: "600",
  },

  statusBadge: {
    backgroundColor: "#F1F1F4",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 15,
  },

  statusText: {
    color: "#777687",
    fontSize: 10,
    fontWeight: "600",
  },

  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 15,
  },

  dueInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },

  dateText: {
    color: "#555464",
    fontSize: 11,
    fontWeight: "600",
  },

  timeText: {
    color: "#9998A5",
    fontSize: 10,
  },

  durationBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F3F2F7",
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 15,
  },

  durationText: {
    color: "#777687",
    fontSize: 10,
    fontWeight: "600",
  },
});
