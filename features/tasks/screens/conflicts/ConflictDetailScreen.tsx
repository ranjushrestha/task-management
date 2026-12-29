import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "../../../../context/AuthContext";
import { useTheme } from "../../../../context/ThemeContext";
import ConflictFieldRow from "../../components/conflicts/ConflictFieldRow";
import ConflictResolutionActions from "../../components/conflicts/ConflictResolutionActions";
import ConflictSummary from "../../components/conflicts/ConflictSummary";
import { useResolveConflict } from "../../hooks/conflicts/useResolveConflict";
import { useSyncConflict } from "../../hooks/conflicts/useSyncConflict";
import { threeWayMerge } from "../../sync/conflicts/threeWayMerge";

export default function ConflictDetailScreen({
  conflictId,
}: {
  conflictId: string;
}) {
  const { session } = useAuth();
  const { theme } = useTheme();
  const query = useSyncConflict(conflictId, session?.user.id);
  const mutation = useResolveConflict();
  const conflict = query.data;
  const merge = useMemo(
    () =>
      conflict
        ? threeWayMerge(
            conflict.entity_type,
            conflict.base_payload,
            conflict.local_payload,
            conflict.server_payload,
          )
        : null,
    [conflict],
  );
  const [choices, setChoices] = useState<Record<string, "LOCAL" | "SERVER">>(
    {},
  );

  const fields = merge?.conflictingFields ?? [];
  const submit = async () => {
    if (!conflict || !merge) return;
    const selected: Record<string, unknown> = {};
    for (const field of fields)
      selected[field] =
        choices[field] === "LOCAL"
          ? conflict.local_payload[field]
          : conflict.server_payload[field];
    try {
      await mutation.mutateAsync({
        conflict,
        payload: { ...merge.merged, ...selected },
      });
      Alert.alert(
        "Resolution saved",
        "Your selected values are queued for synchronization. The conflict will close after Supabase confirms the update.",
        [{ text: "OK", onPress: () => router.back() }],
      );
    } catch (error) {
      Alert.alert(
        "Could not save resolution",
        error instanceof Error ? error.message : String(error),
      );
      console.error("Conflict resolve failed", error);
    }
  };

  if (query.isLoading)
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  if (query.isError || !conflict || !merge)
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>
          Conflict could not be loaded. It may already have been resolved.
        </Text>
      </View>
    );

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.title, { color: theme.headingAccent }]}>
        Resolve conflict
      </Text>
      <Text style={[styles.subtitle, { color: theme.textMuted }]}>
        {conflict.entity_type.toUpperCase()} ·{" "}
        {String(
          conflict.local_payload.title ??
            conflict.server_payload.title ??
            conflict.entity_id,
        )}
      </Text>
      <ConflictSummary
        baseVersion={conflict.base_version}
        serverVersion={conflict.server_version}
        localVersion={conflict.local_version}
      />
      {fields.length === 0 ? (
        <View
          style={[
            styles.notice,
            { borderColor: theme.border, backgroundColor: theme.card },
          ]}
        >
          <Text style={{ color: theme.text }}>
            No overlapping field changes were recorded. The preview below
            combines non-conflicting edits automatically. Review it before
            saving.
          </Text>
        </View>
      ) : (
        <>
          <Text style={[styles.section, { color: theme.text }]}>
            Choose a value for each conflicting field
          </Text>
          <View style={styles.bulkChoices}>
            <Text
              onPress={() =>
                setChoices(
                  Object.fromEntries(fields.map((field) => [field, "LOCAL"])),
                )
              }
              style={[styles.bulkText, { color: theme.primary }]}
            >
              Keep all local
            </Text>
            <Text
              onPress={() =>
                setChoices(
                  Object.fromEntries(fields.map((field) => [field, "SERVER"])),
                )
              }
              style={[styles.bulkText, { color: theme.primary }]}
            >
              Keep all server
            </Text>
          </View>
        </>
      )}
      {fields.map((field) => (
        <ConflictFieldRow
          key={field}
          field={field}
          baseValue={conflict.base_payload[field]}
          localValue={conflict.local_payload[field]}
          serverValue={conflict.server_payload[field]}
          selected={choices[field] ?? "SERVER"}
          onSelect={(value) =>
            setChoices((current) => ({ ...current, [field]: value }))
          }
        />
      ))}
      <Text style={[styles.section, { color: theme.text }]}>
        Merged preview
      </Text>
      {Object.entries({
        ...merge.merged,
        ...Object.fromEntries(
          fields.map((field) => [
            field,
            choices[field] === "LOCAL"
              ? conflict.local_payload[field]
              : conflict.server_payload[field],
          ]),
        ),
      })
        .filter(
          ([key]) =>
            ![
              "id",
              "user_id",
              "task_id",
              "created_at",
              "updated_at",
              "local_version",
              "server_version",
              "sync_status",
              "is_deleted",
              "last_sync_error",
            ].includes(key),
        )
        .map(([key, value]) => (
          <View
            key={key}
            style={[styles.previewRow, { borderColor: theme.border }]}
          >
            <Text style={[styles.previewLabel, { color: theme.textMuted }]}>
              {key.replaceAll("_", " ")}
            </Text>
            <Text style={{ color: theme.text, flex: 1 }}>
              {value == null || value === "" ? "(empty)" : String(value)}
            </Text>
          </View>
        ))}
      <ConflictResolutionActions
        onCancel={() => router.back()}
        onSave={() => void submit()}
        loading={mutation.isPending}
      />
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  container: { padding: 16, paddingTop: 58, paddingBottom: 36 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: { fontSize: 25, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: 4, marginBottom: 18 },
  section: { fontSize: 15, fontWeight: "700", marginBottom: 10, marginTop: 8 },
  notice: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 14 },
  bulkChoices: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  bulkText: { fontSize: 13, fontWeight: "700", paddingVertical: 8 },
  previewRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 9,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
  },
  previewLabel: { width: 115, textTransform: "capitalize", fontSize: 12 },
});
