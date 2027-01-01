import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "@/constants/theme";

interface ChipProps {
  label: string;
  selected?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
  color?: string;
  onPress: () => void;
  compact?: boolean;
  tone?: "default" | "success" | "warning";
}

export function Chip({ label, selected = false, icon, emoji, color, onPress, compact = false, tone = "default" }: ChipProps) {
  const toneColor = color ?? (tone === "success" ? colors.success : tone === "warning" ? colors.warning : colors.accent);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, compact && styles.compact, selected ? { borderColor: toneColor, backgroundColor: `${toneColor}2E`, boxShadow: `0 4px 14px ${toneColor}33` } : null]}
    >
      {emoji ? <Text style={styles.emoji}>{emoji}</Text> : icon ? <Ionicons color={selected ? toneColor : colors.textSecondary} name={icon} size={compact ? 14 : 16} /> : null}
      <Text numberOfLines={1} style={[styles.label, compact && styles.compactLabel, selected ? { color: "#FFFFFF" } : null]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.045)",
    borderColor: "rgba(255,255,255,0.08)",
    borderRadius: 6,
    borderWidth: 1,
    flexDirection: "row",
    flexShrink: 0,
    gap: 7,
    justifyContent: "center",
    maxWidth: "100%",
    minHeight: 37,
    paddingHorizontal: 12,
  },
  compact: { minHeight: 33, paddingHorizontal: 10 },
  emoji: { fontSize: 15 },
  label: { color: colors.textSecondary, flexShrink: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  compactLabel: { fontSize: 12 },
});
