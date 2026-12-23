import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";

import { syncNow } from "./syncEngine";
import { setSyncOffline } from "./syncStatus";

let unsubscribeNetwork: (() => void) | null = null;
let unsubscribeAppState: (() => void) | null = null;

let isChecking = false;

/**
 * Checks internet connectivity and starts synchronization
 * when the device is online.
 */
async function checkConnectionAndSync(): Promise<void> {
  if (isChecking) {
    return;
  }

  if (AppState.currentState !== "active") {
    return;
  }

  isChecking = true;

  try {
    const networkState = await NetInfo.fetch();

    const isOnline =
      networkState.isConnected === true &&
      networkState.isInternetReachable !== false;

    console.log("[Network] Checking connection:", {
      isConnected: networkState.isConnected,
      isInternetReachable: networkState.isInternetReachable,
      isOnline,
    });

    if (!isOnline) {
      console.log("[Network] Device is offline.");

      setSyncOffline();
      return;
    }

    console.log("[Network] Online. Checking pending operations...");

    const result = await syncNow();

    console.log("[Network] Synchronization result:", result);
  } catch (error: unknown) {
    console.error(
      "[Network] Connection check or synchronization failed:",
      error,
    );
  } finally {
    isChecking = false;
  }
}

/**
 * Starts automatic synchronization listeners.
 */
export function startSyncNetworkListener(): () => void {
  // Prevent duplicate listeners.
  if (unsubscribeNetwork) {
    return stopSyncNetworkListener;
  }

  console.log("[Network] Starting automatic sync listener...");

  // Check connectivity when the listener starts.
  void checkConnectionAndSync();

  // Listen for network connectivity changes.
  unsubscribeNetwork = NetInfo.addEventListener((state) => {
    const isOnline =
      state.isConnected === true && state.isInternetReachable !== false;

    console.log("[Network] Network state changed:", {
      isConnected: state.isConnected,
      isInternetReachable: state.isInternetReachable,
      isOnline,
    });

    void checkConnectionAndSync();
  });

  // Check connectivity when the app returns to the foreground.
  const appStateSubscription = AppState.addEventListener(
    "change",
    (nextAppState) => {
      if (nextAppState === "active") {
        console.log("[Network] App became active. Checking connection...");

        void checkConnectionAndSync();
      }
    },
  );

  unsubscribeAppState = () => {
    appStateSubscription.remove();
  };

  return stopSyncNetworkListener;
}

/**
 * Removes automatic synchronization listeners.
 */
export function stopSyncNetworkListener(): void {
  unsubscribeNetwork?.();
  unsubscribeNetwork = null;

  unsubscribeAppState?.();
  unsubscribeAppState = null;

  console.log("[Network] Automatic sync listener stopped.");
}
