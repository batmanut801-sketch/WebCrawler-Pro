import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/constants/theme";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, marginBottom: 0 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          height: 64 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 8,
          ...(Platform.OS === "android" ? { elevation: 12 } : { boxShadow: "0 -10px 28px rgba(0, 0, 0, 0.28)" }),
        },
        tabBarIcon: ({ color, focused, size }) => {
          const icons: Record<string, keyof typeof Ionicons.glyphMap> = { index: "planet-outline", history: "time-outline", gallery: "images-outline", settings: "settings-outline" };
          const activeIcons: Record<string, keyof typeof Ionicons.glyphMap> = { index: "planet", history: "time", gallery: "images", settings: "settings" };
          return (
            <View style={[styles.tabIcon, focused && styles.tabIconActive]}>
              <Ionicons color={color} name={focused ? activeIcons[route.name] : icons[route.name]} size={size - 2} />
            </View>
          );
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Crawler" }} />
      <Tabs.Screen name="history" options={{ title: "History" }} />
      <Tabs.Screen name="gallery" options={{ title: "Media" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabIcon: { alignItems: "center", borderRadius: 14, height: 32, justifyContent: "center", width: 46 },
  tabIconActive: { backgroundColor: `${colors.accent}24` },
});
