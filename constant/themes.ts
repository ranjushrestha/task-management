export const lightTheme = {
  // Screen backgrounds
  background: "#FFFFFF",
  surface: "#FFFFFF",
  card: "#FFFFFF",
  secondaryBackground: "#F9FAFB",
  inputBackground: "#FFFFFF",

  // Text
  text: "#111827",
  textSecondary: "#374151",
  textMuted: "#6B7280",
  textOnPrimary: "#FFFFFF",
  placeholder: "#9CA3AF",

  // Brand
  primary: "#E8362B",
  primaryLight: "#FEE2E2",
  headingAccent: "#312E81",
  subheadingAccent: "#36355F",

  // Borders and icons
  border: "#E5E7EB",
  borderFocused: "#E8362B",
  icon: "#6B7280",
  iconMuted: "#9CA3AF",

  // Status colors
  pending: "#F59E0B",
  pendingBackground: "#FEF3C7",
  pendingText: "#92400E",
  success: "#16A34A",
  successBackground: "#DCFCE7",
  warning: "#D97706",
  warningBackground: "#FEF3C7",
  error: "#DC2626",
  errorBackground: "#FEE2E2",
  info: "#2563EB",
  infoBackground: "#DBEAFE",

  // Task priorities
  low: "#16A34A",
  lowBackground: "#DCFCE7",
  medium: "#2563EB",
  mediumBackground: "#DBEAFE",
  high: "#D97706",
  highBackground: "#FEF3C7",
  critical: "#DC2626",
  criticalBackground: "#FEE2E2",

  // Task status
  todo: "#6B7280",
  todoBackground: "#F3F4F6",
  inProgress: "#2563EB",
  inProgressBackground: "#DBEAFE",
  completed: "#16A34A",
  completedBackground: "#DCFCE7",
  bgc: "#fff",

  // Dashboard and statistics
  statCard: "#F9FAFB",
  chartGrid: "#E5E7EB",
  chartLabel: "#6B7280",
  progressTrack: "#E5E7EB",
  progressFill: "#E8362B",

  // Interactive elements
  buttonDisabled: "#D1D5DB",
  tabBar: "#FFFFFF",
  tabActive: "#E8362B",
  tabInactive: "#9CA3AF",
  selected: "#FEE2E2",
  divider: "#E5E7EB",

  // Kanban
  kanbanBackground: "#F9FAFB",
  kanbanColumn: "#F3F4F6",

  // Comments and activity
  commentBackground: "#F9FAFB",
  activityLine: "#E5E7EB",

  // Skeleton and loading
  skeleton: "#E5E7EB",
  skeletonHighlight: "#F9FAFB",

  // Modal and overlays
  modalBackground: "#FFFFFF",
  overlay: "#050508",

  // Authentication
  authBackground: "#FFFFFF",

  // Other
  shadow: "#000000",
};

export const darkTheme = {
  // Screen backgrounds
  background: "#050508",
  surface: "#18181B",
  card: "#242428",
  secondaryBackground: "#111114",
  inputBackground: "#18181B",

  // Text
  text: "#F9FAFB",
  textSecondary: "#D1D5DB",
  textMuted: "#9CA3AF",
  textOnPrimary: "#FFFFFF",
  placeholder: "#71717A",

  // Brand
  primary: "#B9322B",
  primaryLight: "#451A1A",
  headingAccent: "#C4B5FD",
  subheadingAccent: "#DDD6FE",

  // Borders and icons
  border: "#3F3F46",
  borderFocused: "#B9322B",
  icon: "#A1A1AA",
  iconMuted: "#71717A",

  // Status colors
  pending: "#F59E0B",
  pendingBackground: "#422006",
  pendingText: "#FCD34D",
  success: "#4ADE80",
  successBackground: "#052E16",
  warning: "#FBBF24",
  warningBackground: "#422006",
  error: "#F87171",
  errorBackground: "#450A0A",
  info: "#60A5FA",
  infoBackground: "#172554",

  // Task priorities
  low: "#4ADE80",
  lowBackground: "#052E16",
  medium: "#60A5FA",
  mediumBackground: "#172554",
  high: "#FBBF24",
  highBackground: "#422006",
  critical: "#F87171",
  criticalBackground: "#450A0A",

  // Task status
  todo: "#A1A1AA",
  todoBackground: "#27272A",
  inProgress: "#60A5FA",
  inProgressBackground: "#172554",
  completed: "#4ADE80",
  completedBackground: "#052E16",
  bgc: "#171821",

  // Dashboard and statistics
  statCard: "#18181B",
  chartGrid: "#3F3F46",
  chartLabel: "#A1A1AA",
  progressTrack: "#3F3F46",
  progressFill: "#B9322B",

  // Interactive elements
  buttonDisabled: "#52525B",
  tabBar: "#18181B",
  tabActive: "#E8362B",
  tabInactive: "#71717A",
  selected: "#451A1A",
  divider: "#3F3F46",

  // Kanban
  kanbanBackground: "#111114",
  kanbanColumn: "#18181B",

  // Comments and activity
  commentBackground: "#18181B",
  activityLine: "#3F3F46",

  // Skeleton and loading
  skeleton: "#3F3F46",
  skeletonHighlight: "#52525B",

  // Modal and overlays
  modalBackground: "#18181B",
  overlay: "#000000",

  // Authentication
  authBackground: "#050508",

  // Other
  shadow: "#000000",
};

export type ThemeColors = typeof lightTheme;
export type ThemeMode = "light" | "dark";
