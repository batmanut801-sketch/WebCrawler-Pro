import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";
import type { UserAgentCategory } from "@/store/types";

export const userAgentCategoryMeta: Record<UserAgentCategory, { label: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  desktop: { label: "Desktop", icon: "desktop-outline", color: colors.accent },
  mobile: { label: "Mobile", icon: "phone-portrait-outline", color: "#A7F3D0" },
  search: { label: "Search Bots", icon: "search-outline", color: "#FCD34D" },
  ai: { label: "AI Bots", icon: "hardware-chip-outline", color: "#C4B5FD" },
  social: { label: "Social", icon: "share-social-outline", color: "#FDA4AF" },
  dev: { label: "Dev Tools", icon: "terminal-outline", color: "#67E8F9" },
  custom: { label: "Custom", icon: "create-outline", color: colors.textSecondary },
};

export function UserAgentBadge({ category, compact = false }: { category: UserAgentCategory; compact?: boolean }) {
  const meta = userAgentCategoryMeta[category];
  return (
    <View style={[styles.badge, { borderColor: `${meta.color}99`, backgroundColor: `${meta.color}16` }, compact && styles.compact]}>
      <Ionicons color={meta.color} name={meta.icon} size={compact ? 12 : 14} />
      <Text selectable style={[styles.label, { color: meta.color }, compact && styles.compactLabel]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: "center", borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 5, paddingHorizontal: 8, paddingVertical: 6 },
  compact: { paddingHorizontal: 7, paddingVertical: 5 },
  label: { fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9 },
  compactLabel: { fontSize: 8 },
});
