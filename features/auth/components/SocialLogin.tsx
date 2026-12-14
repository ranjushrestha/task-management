import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";

const SocialLogin = () => {
  return (
    <View style={styles.socialContainer}>
      <Pressable style={styles.socialButton}>
        <Ionicons name="logo-google" size={25} color="#4285F4" />
      </Pressable>

      <Pressable style={styles.socialButton}>
        <Ionicons name="logo-facebook" size={25} color="#1877F2" />
      </Pressable>
    </View>
  );
};

export default SocialLogin;

const styles = StyleSheet.create({
  socialContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 18,
    marginTop: 14,
  },

  socialButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
});
