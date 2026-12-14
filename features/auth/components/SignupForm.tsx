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
import SocialLogin from "./SocialLogin";

const SignupForm = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [errors, setErrors] = useState({
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [signupError, setSignupError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusField, setFocusField] = useState("");

  const validateForm = () => {
    const newErrors = {
      email: "",
      password: "",
      confirmPassword: "",
    };

    if (!email.trim()) {
      newErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = "Enter a valid email.";
    }

    if (!password) {
      newErrors.password = "Password is required.";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters.";
    } else if (!/[A-Z]/.test(password)) {
      newErrors.password = "Include at least one uppercase letter.";
    } else if (!/[a-z]/.test(password)) {
      newErrors.password = "Include at least one lowercase letter.";
    } else if (!/[0-9]/.test(password)) {
      newErrors.password = "Include at least one number.";
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = "Please confirm your password.";
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(newErrors);
    return !Object.values(newErrors).some(Boolean);
  };

  const handleSubmit = async () => {
    setSuccessMessage("");
    setSignupError("");

    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        setSignupError(error.message);
        return;
      }

      if (data.session) {
        setSuccessMessage("Account created successfully!");

        // Your auth state listener can handle navigation.
      } else {
        setSuccessMessage(
          "Account created! Please check your email to verify your account.",
        );
      }
    } catch (error) {
      setSignupError(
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
            Enter your details to create an account
          </Text>

          {/* Email */}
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
                setSignupError("");
                setSuccessMessage("");
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              onFocus={() => setFocusField("email")}
              onBlur={() => setFocusField("")}
            />

            {errors.email !== "" && (
              <Text style={styles.errorText}>{errors.email}</Text>
            )}
          </View>

          {/* Password */}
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
                  setErrors((prev) => ({
                    ...prev,
                    password: "",
                    confirmPassword: "",
                  }));
                  setSignupError("");
                  setSuccessMessage("");
                }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                onFocus={() => setFocusField("password")}
                onBlur={() => setFocusField("")}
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

          {/* Confirm Password */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Confirm password</Text>

            <View
              style={[
                styles.passwordContainer,
                focusField === "confirmPassword" && styles.inputFocused,
                errors.confirmPassword !== "" && styles.inputError,
              ]}
            >
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter password"
                placeholderTextColor="#B0B0B0"
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  setErrors((prev) => ({
                    ...prev,
                    confirmPassword: "",
                  }));
                  setSignupError("");
                  setSuccessMessage("");
                }}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                onFocus={() => setFocusField("confirmPassword")}
                onBlur={() => setFocusField("")}
              />

              <Pressable
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                hitSlop={10}
              >
                <Ionicons
                  name={showConfirmPassword ? "eye-outline" : "eye-off-outline"}
                  size={19}
                  color="#858585"
                />
              </Pressable>
            </View>

            {errors.confirmPassword !== "" && (
              <Text style={styles.errorText}>{errors.confirmPassword}</Text>
            )}
          </View>

          {/* Server Error */}
          {signupError !== "" && (
            <Text style={styles.errorText}>{signupError}</Text>
          )}

          {successMessage !== "" && (
            <Text style={styles.successText}>{successMessage}</Text>
          )}

          {/* Signup Button */}
          <Pressable
            style={({ pressed }) => [
              styles.signupButton,
              pressed && styles.buttonPressed,
              isSubmitting && styles.buttonDisabled,
            ]}
            disabled={isSubmitting}
            onPress={handleSubmit}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.signupButtonText}>Sign up</Text>
            )}
          </Pressable>

          {/* Divider */}
          <View style={styles.dividerContainer}>
            <View style={styles.divider} />
            <Text style={styles.orText}>or</Text>
            <View style={styles.divider} />
          </View>

          {/* Social Login */}
          <SocialLogin />

          {/* Login Footer */}
          <View style={styles.loginContainer}>
            <Text style={styles.loginText}>Already have an account? </Text>

            <Pressable onPress={() => router.push("/(auth)/signin")}>
              <Text style={styles.loginLink}>Log in</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

export default SignupForm;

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

  signupButton: {
    height: 45,
    backgroundColor: "#34383B",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },

  signupButtonText: {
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

  loginContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: "auto",
    paddingTop: 30,
  },

  loginText: {
    fontSize: 11,
    color: "#777777",
  },

  loginLink: {
    fontSize: 11,
    color: "#34383B",
    fontWeight: "700",
  },
});
