import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../../../context/ThemeContext";

export default function ConflictSummary({
  baseVersion,
  serverVersion,
  localVersion,
}: {
  baseVersion: number;
  serverVersion: number;
  localVersion: number;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <Text style={[styles.heading, { color: theme.text }]}>
        Why this conflict happened
      </Text>
      <Text style={[styles.copy, { color: theme.textSecondary }]}>
        This device edited version {baseVersion}, but the server has already
        advanced to version {serverVersion}. Your local edit is version{" "}
        {localVersion}. Choose which value to keep for each conflicting field.
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    gap: 6,
  },
  heading: { fontSize: 14, fontWeight: "700" },
  copy: { fontSize: 13, lineHeight: 19 },
});
