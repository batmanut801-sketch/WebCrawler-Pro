import { Platform, StyleSheet } from "react-native";

export const colors = {
  background: "#070C18",
  surface: "#101A2E",
  card: "#17243C",
  border: "rgba(148,163,184,0.14)",
  borderBright: "rgba(148,163,184,0.28)",
  accent: "#4D9BFF",
  accentSecondary: "#C2D0EC",
  indigo: "#7C83FF",
  violet: "#B085FF",
  success: "#20E3A2",
  warning: "#FFB52E",
  orange: "#FF8B3D",
  cyan: "#29D8F0",
  pink: "#FF5FA2",
  error: "#FF5C7C",
  text: "#F8FAFC",
  textSecondary: "#C6D3E8",
  muted: "#8A9BB8",
  darkAccent: "#0B1324",
  input: "#0A1222",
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
    borderRadius: 22,
    borderCurve: "continuous",
    ...(Platform.OS === "android" ? { elevation: 3 } : { boxShadow: "0 14px 34px rgba(0, 0, 0, 0.26)" }),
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
    borderRadius: 14,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: "JetBrainsMono_400Regular",
    fontSize: 13,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    flexDirection: "row",
    gap: 8,
    ...(Platform.OS === "android" ? { elevation: 4 } : { boxShadow: "0 8px 22px rgba(77, 155, 255, 0.4)" }),
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontFamily: "SpaceGrotesk_700Bold",
    fontSize: 15,
  },
  ghostButton: {
    minHeight: 44,
    borderRadius: 13,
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
  Images: { icon: "image", emoji: "🖼️", color: "#C084FC" },
  Documents: { icon: "document-text", emoji: "📄", color: "#FF9B4A" },
  Video: { icon: "videocam", emoji: "🎬", color: "#FF6B6B" },
  Audio: { icon: "musical-notes", emoji: "🎵", color: "#FF7AB8" },
  Code: { icon: "code-slash", emoji: "💻", color: "#35E0F5" },
  All: { icon: "globe", emoji: "🌐", color: "#4D9BFF" },
};

export const sizeOptions = ["Any Size", "<500px", "500-1200px", ">1200px"] as const;
