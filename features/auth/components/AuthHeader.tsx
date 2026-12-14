import { StyleSheet, Text, View } from "react-native";
type AuthHeader = {
  type: "signin" | "signup";
};
const AuthHeader = ({ type }: AuthHeader) => {
  return (
    <View style={styles.header}>
      <Text style={styles.welcome}>Welcome</Text>
      {type === "signin" ? (
        <Text style={styles.headerTitle}>Sign In</Text>
      ) : (
        <Text style={styles.headerTitle}>sign Up</Text>
      )}
    </View>
  );
};

export default AuthHeader;

const styles = StyleSheet.create({
  header: {
    height: "28%",
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 25,
  },

  welcome: {
    fontSize: 13,
    color: "#D0D0D0",
    fontWeight: "400",
  },

  headerTitle: {
    fontSize: 29,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 1,
  },
});
