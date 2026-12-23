import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Dimensions, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");

const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
  index: "home-outline",
  task: "checkbox-outline",
  progress: "stats-chart-outline",
  profile: "person-outline",
};

const labels: Record<string, string> = {
  index: "Home",
  task: "Tasks",
  progress: "Progress",
  profile: "Profile",
};

const CustomTabBar = ({ state }: any) => {
  const insets = useSafeAreaInsets();

  const renderTab = (route: any, index: number) => {
    const focused = state.index === index;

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
          size={22}
          color={focused ? "#5B63B7" : "#999"}
        />

        <Text style={[styles.label, focused && styles.activeLabel]}>
          {labels[route.name]}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ backgroundColor: "transparent" }}>
      <View style={styles.container}>
        {/* White circular cutout */}
        <View style={styles.curve} />

        {/* Tabs */}
        <View style={styles.tabBar}>
          {state.routes.slice(0, 2).map(renderTab)}

          <View style={styles.centerSpace} />

          {state.routes
            .slice(2)
            .map((route: any, index: number) => renderTab(route, index + 2))}
        </View>

        {/* Add button */}
        <Pressable
          style={styles.addButton}
          onPress={() => router.push("/tasks/add")}
        >
          <Ionicons name="add" size={30} color="#fff" />
        </Pressable>
      </View>

      <View style={{ height: insets.bottom, backgroundColor: "#fff" }} />
    </View>
  );
};

export default CustomTabBar;

const styles = StyleSheet.create({
  container: {
    height: 70,
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    elevation: 10,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -3 },
  },

  curve: {
    position: "absolute",
    width: 85,
    height: 85,
    borderRadius: 43,
    backgroundColor: "#fff",
    top: -35,
    left: width / 2 - 42.5,
  },

  tabBar: {
    height: 70,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
  },

  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },

  centerSpace: {
    flex: 1,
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
    position: "absolute",
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#5B63B7",
    alignItems: "center",
    justifyContent: "center",
    top: -27,
    left: width / 2 - 27,
    elevation: 8,
    zIndex: 10,
  },
});
