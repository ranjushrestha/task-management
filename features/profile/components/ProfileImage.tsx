import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useTheme } from "../../../context/ThemeContext";
import { supabase } from "../../../lib/supabase";
import { uploadImage } from "../../../lib/uploadImage";

interface ProfileImageProps {
  userId: string;
  email: string;
  src?: string | null;
}

const ProfileImage = ({ userId, email, src }: ProfileImageProps) => {
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { theme } = useTheme();
  // Convert Storage path into a public URL.
  const loadImage = (path: string | null) => {
    if (!path) {
      setImage(null);
      return;
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(path);

    setImage(data.publicUrl);
  };

  useEffect(() => {
    loadImage(src ?? null);
  }, [src]);

  const pickImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Permission required",
          "Please allow gallery access to select a profile picture.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (result.canceled || !result.assets[0]) {
        return;
      }

      setLoading(true);

      const selectedImage = result.assets[0].uri;

      // Upload new image and get its Storage path.
      const imagePath = await uploadImage(userId, selectedImage);

      // Save the Storage path in the database.
      const { error } = await supabase.from("user_profiles").upsert(
        {
          user_id: userId,
          avatar_url: imagePath,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "user_id",
        },
      );

      if (error) {
        await supabase.storage.from("avatars").remove([imagePath]);
        throw error;
      }

      // Display the uploaded image.
      loadImage(imagePath);

      // Delete previous image only after the database update succeeds.
      if (src && src !== imagePath) {
        const { error: deleteError } = await supabase.storage
          .from("avatars")
          .remove([src]);

        if (deleteError) {
          console.log("Old image deletion failed:", deleteError.message);
        }
      }

      Alert.alert("Success", "Profile picture updated!");
    } catch (error) {
      console.log("Profile image error:", error);

      Alert.alert(
        "Upload failed",
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.imageContainer}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.profileImage}
            contentFit="cover"
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="person" size={48} color="#999999" />
          </View>
        )}

        <Pressable
          style={styles.cameraButton}
          onPress={pickImage}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Ionicons name="camera" size={8} color="#FFFFFF" />
          )}
        </Pressable>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={[styles.name, { color: theme.text }]}>
          {email.split("@")[0]}
        </Text>
        <Text style={[styles.email, { color: theme.textMuted }]}>{email}</Text>
      </View>
    </View>
  );
};

export default ProfileImage;

const styles = StyleSheet.create({
  container: {
    paddingVertical: 20,
    gap: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  imageContainer: {
    position: "relative",
    marginBottom: 12,
  },
  profileImage: {
    width: 64,
    height: 64,
    borderRadius: 50,
    backgroundColor: "#E8E8F0",
  },
  placeholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#E8E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  cameraButton: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 20,
    height: 20,
    borderRadius: 17,
    backgroundColor: "#6269C5",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
  },
  email: {
    fontSize: 14,

    marginTop: 4,
  },
});
