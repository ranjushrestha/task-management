import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "../../../../context/AuthContext";
import { useTheme } from "../../../../context/ThemeContext";
import ConflictCard from "../../components/conflicts/ConflictCard";
import { useSyncConflicts } from "../../hooks/conflicts/useSyncConflicts";

export default function ConflictListScreen() {
  const { session } = useAuth();
  const { theme } = useTheme();
  const query = useSyncConflicts(session?.user.id);
  useFocusEffect(
    useCallback(() => {
      void query.refetch();
    }, [query.refetch]),
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.headingAccent }]}>
            Sync conflicts
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Review edits made on different devices.
          </Text>
        </View>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: theme.primary, fontWeight: "700" }}>Close</Text>
        </Pressable>
      </View>
      {query.isLoading ? (
        <ActivityIndicator size="large" color={theme.primary} />
      ) : query.isError ? (
        <Text style={{ color: theme.text }}>
          Could not load conflicts. Pull to refresh.
        </Text>
      ) : (
        <FlatList
          data={query.data ?? []}
          keyExtractor={(item) => item.id}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          renderItem={({ item }) => (
            <ConflictCard
              conflict={item}
              onPress={() => router.push(`/conflicts/${item.id}`)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                No unresolved conflicts
              </Text>
              <Text style={{ color: theme.textMuted, textAlign: "center" }}>
                Your changes are synchronized across your devices.
              </Text>
            </View>
          }
          contentContainerStyle={{ paddingBottom: 30, flexGrow: 1 }}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 58, paddingHorizontal: 16 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    gap: 12,
  },
  title: { fontSize: 25, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: 4 },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 30,
  },
  emptyTitle: { fontSize: 17, fontWeight: "700" },
});
