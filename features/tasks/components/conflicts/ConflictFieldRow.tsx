import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../../../context/ThemeContext";

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "(empty)";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function ConflictFieldRow({
  field,
  baseValue,
  localValue,
  serverValue,
  selected,
  onSelect,
}: {
  field: string;
  baseValue: unknown;
  localValue: unknown;
  serverValue: unknown;
  selected: "LOCAL" | "SERVER";
  onSelect: (value: "LOCAL" | "SERVER") => void;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.container,
        { borderColor: theme.border, backgroundColor: theme.card },
      ]}
    >
      <Text style={[styles.field, { color: theme.text }]}>
        {field.replaceAll("_", " ")}
      </Text>
      <Text style={[styles.label, { color: theme.textMuted }]}>Original</Text>
      <Text style={[styles.value, { color: theme.textSecondary }]}>
        {display(baseValue)}
      </Text>
      <View style={styles.options}>
        <Pressable
          onPress={() => onSelect("LOCAL")}
          style={[
            styles.option,
            {
              borderColor: selected === "LOCAL" ? theme.primary : theme.border,
              backgroundColor:
                selected === "LOCAL" ? `${theme.primary}18` : "transparent",
            },
          ]}
        >
          <Text style={[styles.optionLabel, { color: theme.textMuted }]}>
            This device
          </Text>
          <Text style={[styles.value, { color: theme.text }]}>
            {display(localValue)}
          </Text>
          <Text style={[styles.choose, { color: theme.primary }]}>
            {selected === "LOCAL" ? "Selected" : "Keep local"}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => onSelect("SERVER")}
          style={[
            styles.option,
            {
              borderColor: selected === "SERVER" ? theme.primary : theme.border,
              backgroundColor:
                selected === "SERVER" ? `${theme.primary}18` : "transparent",
            },
          ]}
        >
          <Text style={[styles.optionLabel, { color: theme.textMuted }]}>
            Other device / server
          </Text>
          <Text style={[styles.value, { color: theme.text }]}>
            {display(serverValue)}
          </Text>
          <Text style={[styles.choose, { color: theme.primary }]}>
            {selected === "SERVER" ? "Selected" : "Keep server"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
    marginBottom: 12,
    gap: 6,
  },
  field: { fontSize: 15, fontWeight: "700", textTransform: "capitalize" },
  label: { fontSize: 11, textTransform: "uppercase", marginTop: 4 },
  value: { fontSize: 13, lineHeight: 19 },
  options: { flexDirection: "row", gap: 8, marginTop: 8 },
  option: { flex: 1, borderWidth: 1.5, borderRadius: 9, padding: 9, gap: 5 },
  optionLabel: { fontSize: 10, textTransform: "uppercase" },
  choose: { fontSize: 12, fontWeight: "700" },
});
