import { Ionicons } from "@expo/vector-icons";
import { Platform, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";

export function IosFilesNotice() {
  const isIos = Platform.OS === "ios";
  return (
    <View style={styles.notice}>
      <View style={styles.icon}>
        <Ionicons color={colors.accent} name="folder-open" size={18} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.label}>{isIos ? "Files app on iPhone" : "App storage folder"}</Text>
        <Text style={styles.message}>{isIos ? "Files appear in the Files app under \"On My iPhone > Webcrawler Pro\"." : "Downloaded files are saved in the app storage folder on this device."}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignItems: "center", backgroundColor: `${colors.accent}14`, borderColor: `${colors.accent}40`, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 10, padding: 12 },
  icon: { alignItems: "center", backgroundColor: `${colors.accent}26`, borderRadius: 10, height: 36, justifyContent: "center", width: 36 },
  copy: { flex: 1, minWidth: 0 },
  label: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  message: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 17, marginTop: 2 },
});
