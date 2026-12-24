import { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { useTheme } from "../../../context/ThemeContext";

const TaskReminder = () => {
  const [notifications, setNotifications] = useState(true);
  const { theme } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.textContainer}>
          <Text style={[styles.title, { color: theme.text }]}>Reminders</Text>

          <Text style={[styles.subtitle, { color: theme.secondaryText }]}>
            Receive reminders about upcoming tasks
          </Text>
        </View>

        <Switch
          value={notifications}
          onValueChange={setNotifications}
          trackColor={{
            false: "#D1D5DB",
            true: "#C4B5FD",
          }}
          thumbColor={notifications ? "#FFFFFF" : "#C4B5FD"}
          ios_backgroundColor="#D1D5DB"
        />
      </View>
    </View>
  );
};

export default TaskReminder;

const styles = StyleSheet.create({
  container: {
    marginTop: 24,
    marginBottom: 24,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  textContainer: {
    flex: 1,
    gap: 5,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
});
