import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, sharedStyles } from "@/constants/theme";

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  destructive?: boolean;
}

export function ConfirmModal({ visible, title, message, confirmLabel, onCancel, onConfirm, destructive = false }: ConfirmModalProps) {
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onCancel}>
      <View style={styles.modalRoot}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close confirmation" onPress={onCancel} style={styles.backdrop} />
        <View style={styles.panel}>
          <Text selectable style={styles.title}>{title}</Text>
          <Text selectable style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onCancel} style={sharedStyles.ghostButton}>
              <Text selectable style={sharedStyles.ghostButtonText}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onConfirm} style={[sharedStyles.primaryButton, destructive && styles.dangerButton]}>
              <Text selectable style={[sharedStyles.primaryButtonText, destructive && styles.dangerText]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1, alignItems: "center", justifyContent: "center", padding: 22 },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.78)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  panel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 18, borderWidth: 1, gap: 12, maxWidth: 440, padding: 22, width: "100%" },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20 },
  message: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: "row", gap: 10, justifyContent: "flex-end", marginTop: 8 },
  dangerButton: { backgroundColor: colors.error },
  dangerText: { color: colors.text },
});
