import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, sharedStyles } from "@/constants/theme";
import { retryLoading } from "@/store/useAppStore";
import { useStorageStatus } from "@/store/storage";

interface ScreenStateProps {
  children: ReactNode;
}

export function ScreenState({ children }: ScreenStateProps) {
  const phase = useStorageStatus((state) => state.phase);
  if (phase === "loading") {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.accent} size="large" />
        <Text selectable style={styles.stateText}>Loading local index...</Text>
      </View>
    );
  }
  if (phase === "error") {
    return (
      <View style={styles.state}>
        <Text selectable style={styles.errorTitle}>Local index unavailable</Text>
        <Text selectable style={styles.stateText}>Webcrawler Pro could not read its saved workspace.</Text>
        <Pressable accessibilityRole="button" onPress={retryLoading} style={sharedStyles.ghostButton}>
          <Text selectable style={sharedStyles.ghostButtonText}>Retry loading</Text>
        </Pressable>
      </View>
    );
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  state: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
    gap: 14,
  },
  stateText: {
    color: colors.textSecondary,
    fontFamily: "SpaceGrotesk_400Regular",
    fontSize: 14,
    textAlign: "center",
  },
  errorTitle: {
    color: colors.error,
    fontFamily: "SpaceGrotesk_700Bold",
    fontSize: 18,
  },
});
