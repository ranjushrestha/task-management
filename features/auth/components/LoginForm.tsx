import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { supabase } from "../../../lib/supabase";

const LoginForm = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [errors, setErrors] = useState({ email: "", password: "" });
  const [signinError, setSigninError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState("");

  const validateForm = () => {
    const newErrors = {
      email: "",
      password: "",
    };

    if (!email.trim()) {
      newErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = "Enter a valid email.";
    }

    if (!password.trim()) {
      newErrors.password = "Password is required.";
    } else if (password.length < 6) {
      newErrors.password = "Password must be at least 6 characters.";
    }

    setErrors(newErrors);
    return !Object.values(newErrors).some(Boolean);
  };

  const handleSubmit = async () => {
    setSuccessMessage("");
    setSigninError("");

    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setSigninError(error.message);
      }

      if (data.session) {
        router.replace("/(tabs)");
      }
    } catch (error) {
      setSigninError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.card}
          contentContainerStyle={styles.cardContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.description}>
            Enter your existing account details
          </Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>

            <TextInput
              style={[
                styles.input,
                focusField === "email" && styles.inputFocused,
                errors.email !== "" && styles.inputError,
              ]}
              placeholder="example@gmail.com"
              placeholderTextColor="#B0B0B0"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setErrors((prev) => ({ ...prev, email: "" }));
                setSigninError("");
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              onFocus={() => setFocusField("email")}
              onBlur={() => setFocusField("")}
              testID="login-email"
            />

            {errors.email !== "" && (
              <Text style={styles.errorText}>{errors.email}</Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>

            <View
              style={[
                styles.passwordContainer,
                focusField === "password" && styles.inputFocused,
                errors.password !== "" && styles.inputError,
              ]}
            >
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter password"
                placeholderTextColor="#B0B0B0"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  setErrors((prev) => ({ ...prev, password: "" }));
                  setSigninError("");
                }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                onFocus={() => setFocusField("password")}
                onBlur={() => setFocusField("")}
                testID="login-password"
              />

              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={10}
              >
                <Ionicons
                  name={showPassword ? "eye-outline" : "eye-off-outline"}
                  size={19}
                  color="#858585"
                />
              </Pressable>
            </View>

            {errors.password !== "" && (
              <Text style={styles.errorText}>{errors.password}</Text>
            )}
          </View>

          {/* Forgot Password */}
          {/* <Pressable style={styles.forgotPassword}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Pressable> */}

          {/* Server Error */}
          {signinError !== "" && (
            <Text style={styles.errorText}>{signinError}</Text>
          )}

          {successMessage !== "" && (
            <Text style={styles.successText}>{successMessage}</Text>
          )}

          {/* Login Button */}
          <Pressable
            style={({ pressed }) => [
              styles.loginButton,
              pressed && styles.buttonPressed,
              isSubmitting && styles.buttonDisabled,
            ]}
            disabled={isSubmitting}
            onPress={handleSubmit}
            testID="login-submit"
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.loginButtonText}>Log in</Text>
            )}
          </Pressable>

          {/* Divider */}
          <View style={styles.dividerContainer}>
            <View style={styles.divider} />
            <Text style={styles.orText}>or</Text>
            <View style={styles.divider} />
          </View>

          {/* Social Login */}
          {/* <SocialLogin /> */}

          {/* Signup Footer */}
          <View style={styles.signupContainer}>
            <Text style={styles.signupText}>Need to create an account? </Text>

            <Pressable
              onPress={() => router.push("/(auth)/signup")}
              testID="signup-btn"
            >
              <Text style={styles.signupLink}>Sign up</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

export default LoginForm;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#34383B",
  },

  keyboardView: {
    flex: 1,
  },

  card: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },

  cardContent: {
    paddingHorizontal: 24,
    paddingTop: 23,
    paddingBottom: 30,
    flexGrow: 1,
  },

  description: {
    fontSize: 12,
    color: "#777777",
    textAlign: "center",
    marginBottom: 29,
  },

  inputGroup: {
    marginBottom: 17,
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#34383B",
    marginBottom: 7,
  },

  input: {
    height: 34,
    borderBottomWidth: 1,
    borderBottomColor: "#E7E7E7",
    fontSize: 13,
    color: "#34383B",
    paddingHorizontal: 0,
    paddingVertical: 4,
  },

  inputFocused: {
    borderBottomColor: "#34383B",
    borderBottomWidth: 1.5,
  },

  inputError: {
    borderBottomColor: "#DC4545",
  },

  passwordContainer: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E7E7E7",
  },

  passwordInput: {
    flex: 1,
    height: "100%",
    fontSize: 13,
    color: "#34383B",
    paddingVertical: 4,
  },

  errorText: {
    fontSize: 11,
    color: "#DC4545",
    marginTop: 5,
  },

  successText: {
    fontSize: 11,
    color: "#27945C",
    marginTop: 5,
  },

  forgotPassword: {
    alignSelf: "flex-end",
    marginTop: -9,
    marginBottom: 23,
  },

  forgotText: {
    fontSize: 11,
    color: "#34383B",
    fontWeight: "500",
  },

  loginButton: {
    height: 45,
    backgroundColor: "#34383B",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },

  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },

  buttonPressed: {
    opacity: 0.8,
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  dividerContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 17,
  },

  divider: {
    height: 1,
    backgroundColor: "#EEEEEE",
    flex: 1,
  },

  orText: {
    color: "#777777",
    fontSize: 11,
    marginHorizontal: 12,
  },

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

  signupContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: "auto",
    paddingTop: 30,
  },

  signupText: {
    fontSize: 11,
    color: "#777777",
  },

  signupLink: {
    fontSize: 11,
    color: "#34383B",
    fontWeight: "700",
  },
});
