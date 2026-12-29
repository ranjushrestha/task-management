import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../../../context/ThemeContext";

export default function ConflictValueComparison({
  label,
  value,
}: {
  label: string;
  value: unknown;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.value, { color: theme.text }]}>
        {value == null || value === "" ? "(empty)" : String(value)}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { paddingVertical: 7, gap: 4 },
  label: { fontSize: 11, textTransform: "uppercase" },
  value: { fontSize: 13 },
});
