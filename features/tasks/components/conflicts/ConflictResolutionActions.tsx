import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useTheme } from "../../../../context/ThemeContext";

export default function ConflictResolutionActions({
  onCancel,
  onSave,
  loading,
  disabled,
}: {
  onCancel: () => void;
  onSave: () => void;
  loading: boolean;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onCancel}
        style={[styles.button, { borderColor: theme.border }]}
      >
        <Text style={{ color: theme.text }}>Cancel</Text>
      </Pressable>
      <Pressable
        disabled={loading || disabled}
        onPress={onSave}
        style={[
          styles.button,
          styles.primary,
          {
            backgroundColor: theme.primary,
            opacity: loading || disabled ? 0.6 : 1,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.primaryText}>Save resolution</Text>
        )}
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, marginTop: 8, marginBottom: 28 },
  button: {
    flex: 1,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { borderWidth: 0 },
  primaryText: { color: "#fff", fontWeight: "700" },
});
