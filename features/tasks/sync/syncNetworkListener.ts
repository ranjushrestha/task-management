import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";

import { syncNow } from "./syncEngine";
import { setSyncOffline } from "./syncStatus";

let unsubscribeNetwork: (() => void) | null = null;
let unsubscribeAppState: (() => void) | null = null;

let isChecking = false;
let checkRequestedAgain = false;

async function checkConnectionAndSync(): Promise<void> {
  if (AppState.currentState !== "active") {
    return;
  }

  if (isChecking) {
    checkRequestedAgain = true;
    return;
  }

  isChecking = true;

  try {
    do {
      checkRequestedAgain = false;

      const state = await NetInfo.fetch();

      const isOnline =
        state.isConnected === true && state.isInternetReachable !== false;

      console.log("[Network] Connection:", {
        isConnected: state.isConnected,
        isInternetReachable: state.isInternetReachable,
        isOnline,
      });

      if (!isOnline) {
        setSyncOffline();
        continue;
      }

      console.log("[Network] Online. Starting synchronization.");

      const result = await syncNow();

      console.log("[Network] Synchronization result:", result);
    } while (checkRequestedAgain);
  } catch (error) {
    console.error("[Network] Synchronization failed:", error);
  } finally {
    isChecking = false;

    if (checkRequestedAgain && AppState.currentState === "active") {
      void checkConnectionAndSync();
    }
  }
}

export function startSyncNetworkListener(): () => void {
  if (unsubscribeNetwork) {
    return stopSyncNetworkListener;
  }

  console.log("[Network] Starting automatic sync listener.");

  void checkConnectionAndSync();

  unsubscribeNetwork = NetInfo.addEventListener((state) => {
    const isOnline =
      state.isConnected === true && state.isInternetReachable !== false;

    console.log("[Network] Network changed:", {
      isConnected: state.isConnected,
      isInternetReachable: state.isInternetReachable,
      isOnline,
    });

    if (isOnline) {
      void checkConnectionAndSync();
    } else {
      setSyncOffline();
    }
  });

  const subscription = AppState.addEventListener("change", (nextState) => {
    if (nextState === "active") {
      console.log("[Network] App became active.");
      void checkConnectionAndSync();
    }
  });

  unsubscribeAppState = () => subscription.remove();

  return stopSyncNetworkListener;
}

export function stopSyncNetworkListener(): void {
  unsubscribeNetwork?.();
  unsubscribeNetwork = null;

  unsubscribeAppState?.();
  unsubscribeAppState = null;

  console.log("[Network] Automatic sync listener stopped.");
}
