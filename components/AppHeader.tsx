import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";

interface AppHeaderProps {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint?: string;
  badge?: ReactNode;
  right?: ReactNode;
  eyebrow?: string;
}

export function AppHeader({ title, subtitle, icon, tint = colors.accent, badge, right, eyebrow }: AppHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.topBar}>
        <View style={[styles.iconFrame, { backgroundColor: `${tint}26`, borderColor: `${tint}66` }]}>
          <Ionicons color={tint} name={icon} size={24} />
        </View>
        {badge ? <View style={styles.badge}>{badge}</View> : null}
      </View>
      <View style={styles.titleBlock}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      {right ? <View style={styles.actionRow}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignSelf: "stretch", gap: 12, width: "100%" },
  topBar: { alignItems: "center", alignSelf: "stretch", flexDirection: "row", justifyContent: "space-between", width: "100%" },
  titleBlock: { alignSelf: "stretch", flexShrink: 0, gap: 4, width: "100%" },
  eyebrow: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase" },
  badge: { flexShrink: 0 },
  iconFrame: { alignItems: "center", borderRadius: 16, borderWidth: 1, flexShrink: 0, height: 48, justifyContent: "center", width: 48 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 28, letterSpacing: -0.5 },
  subtitle: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 18 },
  actionRow: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: 8, width: "100%" },
});
