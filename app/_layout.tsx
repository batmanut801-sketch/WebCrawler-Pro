import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { FontMap } from "@/constants/Typography";
import { colors } from "@/constants/theme";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts(FontMap);

  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync();
  }, [error, loaded]);

  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(tabs)" />
          <Stack.Screen name="crawl-detail" options={{ presentation: "card" }} />
          <Stack.Screen name="download-manager" options={{ presentation: "card" }} />
          <Stack.Screen name="offline-reader" options={{ presentation: "card" }} />
         <Stack.Screen name="user-agent-modal" options={{ presentation: "modal" }} />
      </Stack>
    </SafeAreaProvider>
  );
}
