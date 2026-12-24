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

  // Generate signed URL for existing profile image
  const loadImage = async (path: string | null) => {
    if (!path) {
      setImage(null);
      return;
    }

    const { data, error } = await supabase.storage
      .from("avatars")
      .createSignedUrl(path, 3600);

    if (error) {
      console.log("Image loading failed:", error.message);
      return;
    }

    setImage(data.signedUrl);
  };

  useEffect(() => {
    loadImage(src ?? null);
  }, [src]);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (status !== "granted") {
      Alert.alert("Permission required", "Please allow gallery access.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (result.canceled) return;

    const selectedImage = result.assets[0].uri;

    try {
      setLoading(true);

      // Upload image to Supabase Storage
      const imagePath = await uploadImage(userId, selectedImage);

      // Update existing user profile
      const { error } = await supabase
        .from("user_profiles")
        .update({
          avatar_url: imagePath,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId);

      if (error) {
        // Remove uploaded file if database update fails
        if (imagePath) {
          await supabase.storage.from("avatars").remove([imagePath]);
        }

        throw error;
      }

      // Generate signed URL and display image
      await loadImage(imagePath);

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
            <Ionicons name="camera" size={18} color="#FFFFFF" />
          )}
        </Pressable>
      </View>

      <Text style={styles.name}>{email.split("@")[0]}</Text>

      <Text style={styles.email}>{email}</Text>
    </View>
  );
};

export default ProfileImage;

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingVertical: 20,
  },
  imageContainer: {
    position: "relative",
    marginBottom: 12,
  },
  profileImage: {
    width: 100,
    height: 100,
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
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#6269C5",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  name: {
    fontSize: 20,
    fontWeight: "700",
    color: "#222222",
  },
  email: {
    fontSize: 14,
    color: "#888888",
    marginTop: 4,
  },
});
