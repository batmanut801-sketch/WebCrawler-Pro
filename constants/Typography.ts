import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from "@expo-google-fonts/space-grotesk";
import { JetBrainsMono_400Regular, JetBrainsMono_600SemiBold } from "@expo-google-fonts/jetbrains-mono";

// Font map passed to useFonts() in _layout.tsx
export const FontMap = Object.fromEntries([
  ["SpaceGrotesk_400Regular", SpaceGrotesk_400Regular],
  ["SpaceGrotesk_600SemiBold", SpaceGrotesk_600SemiBold],
  ["SpaceGrotesk_700Bold", SpaceGrotesk_700Bold],
  ["JetBrainsMono_400Regular", JetBrainsMono_400Regular],
  ["JetBrainsMono_600SemiBold", JetBrainsMono_600SemiBold],
]);

// Semantic aliases used in styles throughout the app
export const Fonts = {
  regular: "SpaceGrotesk_400Regular",
  semiBold: "SpaceGrotesk_600SemiBold",
  bold: "SpaceGrotesk_700Bold",
  mono: "JetBrainsMono_400Regular",
  monoSemiBold: "JetBrainsMono_600SemiBold",
} as const;

export type FontWeight = keyof typeof Fonts;
