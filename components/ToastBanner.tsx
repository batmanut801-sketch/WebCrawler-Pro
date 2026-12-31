import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";

export function ToastBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.toast}>
      <Ionicons color={colors.success} name="checkmark-circle" size={18} />
      <Text selectable style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "#102D35",
    borderColor: colors.success,
    borderRadius: 12,
    borderWidth: 1,
    bottom: 18,
    flexDirection: "row",
    gap: 8,
    maxWidth: "90%",
    paddingHorizontal: 14,
    paddingVertical: 11,
    position: "absolute",
    zIndex: 20,
  },
  text: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
});
