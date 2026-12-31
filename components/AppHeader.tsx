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
        <View style={[styles.iconFrame, { backgroundColor: `${tint}24`, borderColor: `${tint}55`, boxShadow: `0 6px 18px ${tint}33` }]}>
          <Ionicons color={tint} name={icon} size={25} />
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
  eyebrow: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 11, letterSpacing: 1.4, textTransform: "uppercase" },
  badge: { flexShrink: 0 },
  iconFrame: { alignItems: "center", borderRadius: 18, borderWidth: 1, flexShrink: 0, height: 50, justifyContent: "center", width: 50 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 30, letterSpacing: -0.8 },
  subtitle: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19 },
  actionRow: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: 8, width: "100%" },
});
