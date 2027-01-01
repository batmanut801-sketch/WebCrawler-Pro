import type { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { Chip } from "@/components/Chip";
import { colors } from "@/constants/theme";

export interface ChipOption {
  value: string;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  emoji?: string;
}

interface OptionChipsProps {
  options: ChipOption[];
  selected: string;
  onSelect: (value: string) => void;
  color?: string;
}

export function OptionChips({ options, selected, onSelect, color = colors.accent }: OptionChipsProps) {
  return (
    <View style={styles.row}>
      {options.map((option) => (
        <Chip color={color} compact emoji={option.emoji} icon={option.icon} key={option.value} label={option.label} onPress={() => onSelect(option.value)} selected={option.value === selected} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
