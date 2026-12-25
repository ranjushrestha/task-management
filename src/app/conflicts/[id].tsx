import { useLocalSearchParams } from "expo-router";
import ConflictDetailScreen from "../../../features/tasks/screens/conflicts/ConflictDetailScreen";

export default function ConflictDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  if (!id) return null;

  return <ConflictDetailScreen conflictId={id} />;
}
