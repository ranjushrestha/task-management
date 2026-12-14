import { StyleSheet, View } from "react-native";
import AuthHeader from "../components/AuthHeader";
import LoginForm from "../components/LoginForm";

const LoginScreen = () => {
  return (
    <View style={styles.container}>
      <AuthHeader type="signin" />
      <LoginForm />
    </View>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#34383B",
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
});
