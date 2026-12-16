import { StyleSheet, View } from "react-native";
import TaskForm from "../../../features/tasks/components/TaskForm";

const Add = () => {
  const handleSave = async (data: any) => {
    console.log("New task:", data);
  };

  return (
    <View style={styles.container}>
      <TaskForm onSave={handleSave} />
    </View>
  );
};

export default Add;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 80,
    paddingHorizontal: 16,
  },
});
