import { StyleSheet, View } from "react-native";
import { Chip } from "@/components/Chip";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/store/useAppStore";
import type { SpeedPreset } from "@/store/types";

const presets: { value: Exclude<SpeedPreset, "custom">; emoji: string; label: string }[] = [
  { value: "gentle", emoji: "🐢", label: "Gentle (1x)" },
  { value: "balanced", emoji: "⚡", label: "Balanced (3x)" },
  { value: "turbo", emoji: "🚀", label: "Turbo (6x)" },
];

export function SpeedPresetChips() {
  const speedPreset = useAppStore((state) => state.settings.speedPreset);
  const setSpeedPreset = useAppStore((state) => state.setSpeedPreset);
  return (
    <View style={styles.row}>
      {presets.map((preset) => <Chip color={colors.warning} compact emoji={preset.emoji} key={preset.value} label={preset.label} onPress={() => setSpeedPreset(preset.value)} selected={speedPreset === preset.value} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
