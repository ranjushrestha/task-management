import { StyleSheet, Text, View } from "react-native";
import { LogoutButton } from "../../../components/LogoutButton";

const profile = () => {
  return (
    <View style={{ flex: 1, justifyContent: "center" }}>
      <Text>profile</Text>
      <LogoutButton />
    </View>
  );
};

export default profile;

const styles = StyleSheet.create({});
