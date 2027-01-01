import { FlatOptionList } from "@/components/FlatOptionList";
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
  return <FlatOptionList color={colors.warning} onSelect={(value) => setSpeedPreset(value as Exclude<SpeedPreset, "custom">)} options={presets} selected={speedPreset} />;
}
