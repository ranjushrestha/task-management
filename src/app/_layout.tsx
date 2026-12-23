import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider } from "../../context/AuthContext";
import { getTaskDatabase } from "../../features/tasks/database/taskDatabase";
import { startSyncNetworkListener } from "../../features/tasks/sync/syncNetworkListener";

const queryClient = new QueryClient();

export default function RootLayout() {
  const [databaseReady, setDatabaseReady] = useState(false);

  // Initialize SQLite.
  useEffect(() => {
    async function initializeDatabase() {
      try {
        await getTaskDatabase();

        console.log("[App] SQLite database initialized");

        setDatabaseReady(true);
      } catch (error) {
        console.error("[App] SQLite initialization failed:", error);
      }
    }

    initializeDatabase();
  }, []);

  // Start network listener only after SQLite is ready.
  useEffect(() => {
    if (!databaseReady) {
      return;
    }

    console.log("[App] Starting sync network listener");

    const stopListener = startSyncNetworkListener();

    return () => {
      stopListener();
    };
  }, [databaseReady]);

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
