import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider } from "../../context/AuthContext";
import { getTaskDatabase } from "../../features/tasks/database/taskDatabase";

const queryClient = new QueryClient();

export default function RootLayout() {
  const [databaseReady, setDatabaseReady] = useState(false);

  useEffect(() => {
    async function initializeDatabase() {
      try {
        await getTaskDatabase();

        setDatabaseReady(true);
        console.log("SQLite database initialized");
      } catch (error) {
        console.error("SQLite initialization failed:", error);
      }
    }

    initializeDatabase();
  }, []);

  if (!databaseReady) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <AuthProvider>
          <Stack
            screenOptions={{
              headerShown: false,
            }}
          />
        </AuthProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
