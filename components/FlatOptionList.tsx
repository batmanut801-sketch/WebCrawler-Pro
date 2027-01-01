import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";

export interface FlatOption {
  value: string;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
}

interface FlatOptionListProps {
  options: FlatOption[];
  selected: string;
  onSelect: (value: string) => void;
  color?: string;
}

export function FlatOptionList({ options, selected, onSelect, color = colors.accent }: FlatOptionListProps) {
  return (
    <View style={styles.list}>
      {options.map((option, index) => {
        const active = option.value === selected;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            key={option.value}
            onPress={() => onSelect(option.value)}
            style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            {option.emoji ? <Text style={styles.emoji}>{option.emoji}</Text> : option.icon ? <Ionicons color={active ? color : colors.textSecondary} name={option.icon} size={16} /> : null}
            <Text numberOfLines={1} style={[styles.label, active && styles.labelActive]}>{option.label}</Text>
            {active ? <Ionicons color={color} name="checkmark" size={17} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  row: { alignItems: "center", flexDirection: "row", gap: 10, minHeight: 39 },
  divider: { borderTopColor: colors.border, borderTopWidth: 1 },
  pressed: { opacity: 0.65 },
  emoji: { fontSize: 15 },
  label: { color: colors.textSecondary, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14 },
  labelActive: { color: colors.text },
});
