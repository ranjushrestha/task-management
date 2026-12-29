import type { Session } from "@supabase/supabase-js";
import React, { createContext, useContext, useEffect, useState } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { startSyncNetworkListener } from "../features/tasks/sync/syncNetworkListener";
import { pullRemoteData } from "../features/tasks/sync/syncPull";
import { startSyncRealtimeListener } from "../features/tasks/sync/syncRealtimeListener";
import { supabase } from "../lib/supabase";

type AuthContextType = {
  session: Session | null;
  isLoading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  isLoading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const queryClient = useQueryClient();

  // Restore the persisted Supabase session and listen for login/logout events.
  useEffect(() => {
    let mounted = true;
    let authEventReceived = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;

      authEventReceived = true;
      setSession(newSession);
      setAuthInitialized(true);
    });

    async function initializeAuth() {
      try {
        const {
          data: { session: initialSession },
          error,
        } = await supabase.auth.getSession();

        if (error) throw error;
        if (!mounted) return;

        // Do not overwrite a newer auth event with the initial stored session.
        if (!authEventReceived) {
          setSession(initialSession);
        }

        setAuthInitialized(true);
      } catch (error) {
        console.error("[AUTH] Session initialization failed:", error);

        if (mounted) {
          setAuthInitialized(true);
        }
      }
    }

    void initializeAuth();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Start Realtime before the initial pull so changes during the pull are not missed.
  // Start the push listener only after the initial pull to avoid racing local initialization.
  useEffect(() => {
    if (!authInitialized) return;

    const userId = session?.user.id;

    if (!userId) {
      setIsLoading(false);
      return;
    }

    let mounted = true;
    let stopNetworkListener: (() => void) | null = null;
    let stopRealtimeListener: (() => void) | null = null;

    async function initializeUserSync() {
      setIsLoading(true);

      try {
        // Subscribe first so changes made during the initial pull are not missed.
        console.log("[AUTH] Starting Supabase Realtime listener.");
        stopRealtimeListener = startSyncRealtimeListener(userId ?? "", () => {
          console.log("[Realtime] Refreshing task queries.");

          void queryClient.invalidateQueries({
            queryKey: ["tasks"],
          });
        });

        console.log("[SYNC][PULL] Initial pull started", { userId });

        const result = await pullRemoteData();

        console.log("[SYNC][PULL] Initial pull completed", result);
      } catch (error) {
        // Local data remains available even if the initial pull fails.
        console.error("[SYNC][PULL] Initial pull failed:", error);
      } finally {
        if (mounted) {
          setIsLoading(false);

          console.log("[AUTH] Starting network sync listener.");
          stopNetworkListener = startSyncNetworkListener();
        }
      }
    }

    void initializeUserSync();

    return () => {
      mounted = false;
      stopNetworkListener?.();
      stopRealtimeListener?.();
    };
  }, [authInitialized, session?.user.id]);

  return (
    <AuthContext.Provider value={{ session, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
