import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { LogoutButton } from "../../../components/LogoutButton";
import { supabase } from "../../../lib/supabase";
import ProfileImage from "../components/ProfileImage";

const ProfileScreen = () => {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
          .single();

        if (profileError) {
          throw profileError;
        }

        setAvatarUrl(data.avatar_url);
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
    <View style={styles.container}>
      <Text style={styles.title}>Profile</Text>

      <Text style={styles.subtitle}>Manage your account and preferences.</Text>

      {userId && <ProfileImage userId={userId} email={email} src={avatarUrl} />}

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
    backgroundColor: "#F5F4FA",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#222222",
  },
  subtitle: {
    fontSize: 14,
    color: "#888888",
    marginTop: 5,
  },
});
