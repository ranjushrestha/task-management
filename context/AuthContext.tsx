import { Session } from "@supabase/supabase-js";
import React, { createContext, useContext, useEffect, useState } from "react";

import { pullRemoteData } from "../features/tasks/sync/syncPull";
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

  // Restore the persisted session and listen for authentication changes.
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;

      setSession(newSession);
      setAuthInitialized(true);
    });

    async function initializeAuth() {
      try {
        const {
          data: { session: initialSession },
          error,
        } = await supabase.auth.getSession();

        if (error) {
          throw error;
        }

        if (!mounted) return;

        setSession((currentSession) => currentSession ?? initialSession);
        setAuthInitialized(true);
      } catch (error) {
        console.error("[AUTH] Session initialization failed:", error);

        if (mounted) {
          setAuthInitialized(true);
        }
      }
    }

    initializeAuth();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Download remote data whenever the authenticated user changes.
  useEffect(() => {
    if (!authInitialized) return;

    const userId = session?.user.id;

    if (!userId) {
      setIsLoading(false);
      return;
    }

    let mounted = true;

    async function pullInitialData() {
      setIsLoading(true);

      try {
        console.log("[SYNC][PULL] Initial pull started", {
          userId,
        });

        const result = await pullRemoteData();

        console.log("[SYNC][PULL] Initial pull completed", result);
      } catch (error) {
        console.error("[SYNC][PULL] Initial pull failed:", error);

        // Do not prevent the user from accessing locally stored data.
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    pullInitialData();

    return () => {
      mounted = false;
    };
  }, [authInitialized, session?.user.id]);

  return (
    <AuthContext.Provider value={{ session, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
