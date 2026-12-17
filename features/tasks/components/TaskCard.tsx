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
  due_date,
  reminder_at,
  assignees = [],
  onPress,
}: TaskCardProps) => {
  const formatTime = (date?: string | null) => {
    if (!date) return "No due time";

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) return "No due time";

    return parsedDate.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatDay = (date?: string | null) => {
    if (!date) return "No due date";

    const taskDate = new Date(date);
    const today = new Date();

    if (isNaN(taskDate.getTime())) return "No due date";

    if (taskDate.toDateString() === today.toDateString()) {
      return "Today";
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

  return (
    <Pressable style={styles.card} onPress={onPress}>
      {/* Top section */}
      <View style={styles.topRow}>
        <Text style={styles.dueTime}>{formatTime(due_date)}</Text>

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
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>

        {!!description && (
          <Text style={styles.description} numberOfLines={1}>
            {description}
          </Text>
        )}
      </View>

      {/* Bottom section */}
      <View style={styles.bottomRow}>
        <View style={styles.badges}>
          <View style={styles.dateBadge}>
            <Text style={styles.dateText}>{formatDay(due_date)}</Text>
          </View>

          <View style={styles.durationBadge}>
            <Text style={styles.durationText}>
              {formatDuration(estimated_hours)}
            </Text>
          </View>
        </View>

        <Pressable style={styles.arrowButton} onPress={onPress}>
          <Ionicons
            name="arrow-up"
            size={20}
            color="#FFFFFF"
            style={{ transform: [{ rotate: "45deg" }] }}
          />
        </Pressable>
      </View>
    </Pressable>
  );
};

export default TaskCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 16,
    margin: 14,
    minHeight: 195,
    justifyContent: "space-between",
  },

  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  dueTime: {
    fontSize: 11,
    color: "#777777",
    fontWeight: "500",
  },

  avatars: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#D9D9D9",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    marginLeft: -9,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  avatarImage: {
    width: "100%",
    height: "100%",
  },

  avatarInitial: {
    fontSize: 13,
    fontWeight: "600",
    color: "#555555",
  },

  moreAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#D9AD76",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -9,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  moreText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#FFFFFF",
  },

  info: {
    marginTop: 8,
  },

  title: {
    fontSize: 21,
    fontWeight: "600",
    color: "#222222",
  },

  description: {
    fontSize: 13,
    color: "#777777",
    marginTop: 4,
  },

  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
  },

  badges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  dateBadge: {
    backgroundColor: "#222222",
    paddingHorizontal: 19,
    paddingVertical: 12,
    borderRadius: 30,
  },

  dateText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "500",
  },

  durationBadge: {
    backgroundColor: "#F0F0F0",
    paddingHorizontal: 17,
    paddingVertical: 12,
    borderRadius: 30,
  },

  durationText: {
    color: "#555555",
    fontSize: 12,
    fontWeight: "500",
  },

  arrowButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#6269C5",
    alignItems: "center",
    justifyContent: "center",
  },
});
