import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Switch, Text, View } from "react-native";
import { colors } from "@/constants/theme";

interface ToggleRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

export function ToggleRow({ icon, color, title, description, value, onChange }: ToggleRowProps) {
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: `${color}26` }]}><Ionicons color={color} name={icon} size={18} /></View>
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      <Switch accessibilityLabel={title} ios_backgroundColor={colors.card} onValueChange={onChange} thumbColor="#FFFFFF" trackColor={{ false: colors.card, true: color }} value={value} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 54 },
  icon: { alignItems: "center", borderRadius: 12, height: 38, justifyContent: "center", width: 38 },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14 },
  description: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 16 },
});
