import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider } from "../../context/AuthContext";
import { ThemeProvider } from "../../context/ThemeContext";
import { getTaskDatabase } from "../../features/tasks/database/taskDatabase";

const queryClient = new QueryClient();

export default function RootLayout() {
  const [databaseReady, setDatabaseReady] = useState(false);

  // SQLite must be ready before AuthProvider starts pull/push synchronization.
  useEffect(() => {
    let mounted = true;

    async function initializeDatabase() {
      try {
        await getTaskDatabase();

        console.log("[App] SQLite database initialized");

        if (mounted) {
          setDatabaseReady(true);
        }
      } catch (error) {
        console.error("[App] SQLite initialization failed:", error);
      }
    }

    void initializeDatabase();

    return () => {
      mounted = false;
    };
  }, []);

  if (!databaseReady) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <AuthProvider>
          <ThemeProvider>
            <Stack screenOptions={{ headerShown: false }} />
          </ThemeProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
