import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { router } from "expo-router";
import { LogoutButton } from "../../../components/LogoutButton";
import { useTheme } from "../../../context/ThemeContext";
import { supabase } from "../../../lib/supabase";
import ProfileImage from "../components/ProfileImage";
import TaskReminder from "../components/TaskReminder";
import ThemeSegment from "../components/ThemeSegment";

const ProfileScreen = () => {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const { theme, mode, setMode } = useTheme();

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (error || !user) {
          throw error ?? new Error("User not found.");
        }

        setUserId(user.id);
        setEmail(user.email ?? "");

        const { data, error: profileError } = await supabase
          .from("user_profiles")
          .select("avatar_url")
          .eq("user_id", user.id)
          .maybeSingle();

        if (profileError) throw profileError;

        if (data) {
          setAvatarUrl(data.avatar_url);
        } else {
          const { error: insertError } = await supabase
            .from("user_profiles")
            .insert({ user_id: user.id });

          if (insertError) throw insertError;
        }
      } catch (error) {
        console.log("Profile loading failed:", error);
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#6269C5" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.title, { color: theme.headingAccent }]}>
        Profile
      </Text>

      <Text style={[styles.subtitle, { color: theme.text }]}>
        Manage your account and preferences.
      </Text>

      {userId && <ProfileImage userId={userId} email={email} src={avatarUrl} />}

      <Text style={[styles.sectionTitle, { color: theme.text }]}>
        Appearance
      </Text>

      <ThemeSegment value={mode} onChange={setMode} />
      <TaskReminder />
      <Pressable
        style={[
          styles.conflictButton,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
        onPress={() => router.push("/conflicts")}
      >
        <Text style={[styles.conflictText, { color: theme.text }]}>
          Sync Conflicts
        </Text>
        <Text style={{ color: theme.textMuted }}>
          Review changes made on different devices
        </Text>
      </Pressable>
      <LogoutButton />
    </View>
  );
};

export default ProfileScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 50,
    paddingHorizontal: 16,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 14,
    marginTop: 5,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
    marginTop: 20,
  },
  conflictButton: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 20,
    marginBottom: 20,
    gap: 5,
  },
  conflictText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
