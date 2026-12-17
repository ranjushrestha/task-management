import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: "home",
  history: "checkbox-outline",
  progress: "stats-chart-outline",
  profile: "person-outline",
};

const CustomTabBar = ({ state }: any) => {
  const insets = useSafeAreaInsets();

  const renderTab = (route: any, index: number) => {
    const focused = state.index === index;
    const label =
      route.name === "index"
        ? "Home"
        : route.name === "history"
          ? "Tasks"
          : route.name === "progress"
            ? "Progress"
            : "Profile";

    console.log(label);

    return (
      <Pressable
        key={route.key}
        style={styles.tab}
        onPress={() => {
          if (focused) return;

          const path =
            route.name === "index" ? "/(tabs)" : `/(tabs)/${route.name}`;

          router.navigate(path as any);
        }}
      >
        <Ionicons
          name={icons[route.name]}
          size={21}
          color={focused ? "#5B63B7" : "#999"}
        />

        <Text style={[styles.label, focused && styles.activeLabel]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <View style={styles.tabBar}>
        {/* First two tabs */}
        {state.routes.slice(0, 2).map(renderTab)}

        {/* Center Add button */}
        <View style={styles.tab}>
          <Pressable
            style={styles.addButton}
            onPress={() => router.push("/tasks/add")}
          >
            <Ionicons name="add" size={30} color="#fff" />
          </Pressable>
        </View>

        {/* Last two tabs */}
        {state.routes
          .slice(2)
          .map((route: any, index: number) => renderTab(route, index + 2))}
      </View>
    </View>
  );
};

export default CustomTabBar;

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },

  tabBar: {
    height: 65,
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 8,
  },

  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },

  label: {
    fontSize: 10,
    color: "#999",
  },

  activeLabel: {
    color: "#5B63B7",
    fontWeight: "600",
  },

  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#5B63B7",
    alignItems: "center",
    justifyContent: "center",
  },
});
