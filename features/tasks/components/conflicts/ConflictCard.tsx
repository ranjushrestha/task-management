import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../../../context/ThemeContext";
import type { ParsedSyncConflict } from "../../sync/conflicts/conflict.types";

export default function ConflictCard({
  conflict,
  onPress,
}: {
  conflict: ParsedSyncConflict;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const title = String(
    conflict.local_payload.title ??
      conflict.server_payload.title ??
      conflict.local_payload.content ??
      conflict.entity_id,
  );
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <View style={styles.row}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.open, { color: theme.warning }]}>
          Needs review
        </Text>
      </View>
      <Text style={[styles.meta, { color: theme.textMuted }]}>
        {conflict.entity_type.toUpperCase()} · v{conflict.base_version} → server
        v{conflict.server_version}
      </Text>
      <Text
        style={[styles.fields, { color: theme.textSecondary }]}
        numberOfLines={2}
      >
        {conflict.conflicting_fields.length
          ? `Conflicting fields: ${conflict.conflicting_fields.join(", ")}`
          : "Version changed. Review the local and server values."}
      </Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 7,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  title: { flex: 1, fontSize: 16, fontWeight: "700" },
  open: { fontSize: 12, fontWeight: "700" },
  meta: { fontSize: 12 },
  fields: { fontSize: 13 },
});
