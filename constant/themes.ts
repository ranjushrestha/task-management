export const lightTheme = {
  // Backgrounds
  background: "#FFFFFF",
  surface: "#FFFFFF",
  card: "#FFFFFF",

  // Text
  text: "#111827",
  textSecondary: "#374151",
  textMuted: "#6B7280",
  textOnPrimary: "#FFFFFF",

  // Brand
  primary: "#E8362B",
  headingAccent: "#312E81",
  subheadingAccent: "#36355F",

  // Borders and icons
  border: "#E5E7EB",
  icon: "#6B7280",
  iconMuted: "#9CA3AF",

  // Status colors
  pending: "#F59E0B",
  pendingText: "#92400E",
  success: "#16A34A",
  warning: "#D97706",

  // Other
  overlay: "#050508",
};

export const darkTheme = {
  // Backgrounds
  background: "#050508",
  surface: "#18181B",
  card: "#242428",

  // Text
  text: "#F9FAFB",
  textSecondary: "#D1D5DB",
  textMuted: "#9CA3AF",
  textOnPrimary: "#FFFFFF",

  // Brand
  primary: "#b9322b",
  headingAccent: "#C4B5FD",
  subheadingAccent: "#DDD6FE",

  // Borders and icons
  border: "#3F3F46",
  icon: "#A1A1AA",
  iconMuted: "#71717A",

  // Status colors
  pending: "#F59E0B",
  pendingText: "#FCD34D",
  success: "#4ADE80",
  warning: "#FBBF24",

  // Other
  overlay: "#000000",
};

export type ThemeColors = typeof lightTheme;
export type ThemeMode = "light" | "dark";
