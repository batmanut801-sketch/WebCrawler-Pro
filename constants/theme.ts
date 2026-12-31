import { Platform, StyleSheet } from "react-native";

export const colors = {
  background: "#0B0F19",
  surface: "#162032",
  card: "#1E293B",
  border: "rgba(255,255,255,0.08)",
  borderBright: "rgba(255,255,255,0.16)",
  accent: "#3B82F6",
  accentSecondary: "#A5B4CF",
  indigo: "#6366F1",
  violet: "#8B5CF6",
  success: "#10B981",
  warning: "#F59E0B",
  orange: "#F97316",
  cyan: "#06B6D4",
  pink: "#EC4899",
  error: "#F43F5E",
  text: "#F1F5F9",
  textSecondary: "#B6C2D6",
  muted: "#7C8AA3",
  darkAccent: "#0F1626",
  input: "#0F1626",
} as const;

export const sharedStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    width: "100%",
    maxWidth: 1040,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 34,
    gap: 14,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    borderCurve: "continuous",
    ...(Platform.OS === "android" ? { elevation: 2 } : { boxShadow: "0 10px 30px rgba(0, 0, 0, 0.16)" }),
  },
  title: {
    color: colors.text,
    fontFamily: "SpaceGrotesk_700Bold",
    fontSize: 28,
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.textSecondary,
    fontFamily: "SpaceGrotesk_400Regular",
    fontSize: 13,
    lineHeight: 19,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: "SpaceGrotesk_700Bold",
    fontSize: 17,
  },
  mono: {
    color: colors.accent,
    fontFamily: "JetBrainsMono_400Regular",
  },
  input: {
    minHeight: 48,
    backgroundColor: colors.input,
    borderColor: colors.borderBright,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: "JetBrainsMono_400Regular",
    fontSize: 13,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    flexDirection: "row",
    gap: 8,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontFamily: "SpaceGrotesk_700Bold",
    fontSize: 15,
  },
  ghostButton: {
    minHeight: 44,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.borderBright,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    flexDirection: "row",
    gap: 7,
  },
  ghostButtonText: {
    color: colors.accentSecondary,
    fontFamily: "SpaceGrotesk_600SemiBold",
    fontSize: 13,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
});

export const ratioPresets = [
  { label: "Any Ratio", shortLabel: "Any", value: "Any Ratio" },
  { label: "Square (1:1)", shortLabel: "1:1", value: "1:1" },
  { label: "Standard (4:3)", shortLabel: "4:3", value: "4:3" },
  { label: "Widescreen (16:9)", shortLabel: "16:9", value: "16:9" },
  { label: "Ultrawide (21:9)", shortLabel: "21:9", value: "21:9" },
  { label: "Portrait Classic (3:4)", shortLabel: "3:4", value: "3:4" },
  { label: "Portrait Story (9:16)", shortLabel: "9:16", value: "9:16" },
  { label: "Photo Standard (3:2)", shortLabel: "3:2", value: "3:2" },
  { label: "Photo Portrait (2:3)", shortLabel: "2:3", value: "2:3" },
  { label: "Banner (3:1)", shortLabel: "3:1", value: "3:1" },
] as const;

export const fileTypeOptions = ["Images", "Documents", "Video", "Audio", "Code"] as const;
export type FileTypeOption = (typeof fileTypeOptions)[number];

export const fileTypeMeta: Record<string, { icon: string; emoji: string; color: string }> = {
  Images: { icon: "image", emoji: "🖼️", color: "#A855F7" },
  Documents: { icon: "document-text", emoji: "📄", color: "#F97316" },
  Video: { icon: "videocam", emoji: "🎬", color: "#EF4444" },
  Audio: { icon: "musical-notes", emoji: "🎵", color: "#EC4899" },
  Code: { icon: "code-slash", emoji: "💻", color: "#06B6D4" },
  All: { icon: "globe", emoji: "🌐", color: "#3B82F6" },
};

export const sizeOptions = ["Any Size", "<500px", "500-1200px", ">1200px"] as const;
