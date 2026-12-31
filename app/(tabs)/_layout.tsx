import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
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
        tabBarLabelStyle: { fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, marginBottom: 2 },
         tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1, height: 62 + insets.bottom, paddingBottom: Math.max(insets.bottom, 6), paddingTop: 6 },
        tabBarIcon: ({ color, focused, size }) => {
          const icons: Record<string, keyof typeof Ionicons.glyphMap> = { index: "planet-outline", history: "time-outline", gallery: "images-outline", settings: "settings-outline" };
          const activeIcons: Record<string, keyof typeof Ionicons.glyphMap> = { index: "planet", history: "time", gallery: "images", settings: "settings" };
          return <Ionicons color={color} name={focused ? activeIcons[route.name] : icons[route.name]} size={size} />;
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
