import { StyleSheet, View } from "react-native";
import AuthHeader from "../components/AuthHeader";
import SignupForm from "../components/SignupForm";

const SignUpScreen = () => {
  return (
    <View style={{ flex: 1, backgroundColor: "#34383B" }}>
      <AuthHeader type="signup" />
      <SignupForm />
    </View>
  );
};

export default SignUpScreen;

const styles = StyleSheet.create({});
