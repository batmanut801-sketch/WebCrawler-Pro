import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { DiscoveredLink } from "@/store/types";
import { colors, sharedStyles } from "@/constants/theme";
import { getFileType } from "@/lib/utils";

interface LinkActionsModalProps {
  link: DiscoveredLink | null;
  onClose: () => void;
  onCopy: (link: DiscoveredLink) => void;
  onOpen: (link: DiscoveredLink) => void;
  onPreview: (link: DiscoveredLink) => void;
}

export function LinkActionsModal({ link, onClose, onCopy, onOpen, onPreview }: LinkActionsModalProps) {
  if (!link) return null;
  const canPreview = link.fileType === "Images" || getFileType(link.url) === "Images";
  return (
    <Modal animationType="slide" transparent visible={Boolean(link)} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close link actions" onPress={onClose} style={styles.backdrop} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text selectable style={styles.kicker}>LINK INSPECTOR</Text>
          <Text selectable numberOfLines={3} style={styles.url}>{link.url}</Text>
          <View style={styles.metaRow}>
            <Text selectable style={styles.meta}>{link.statusCode ? `${link.statusCode} observed` : "Status pending"}</Text>
            <Text selectable style={styles.meta}>D:{link.depth}</Text>
            <Text selectable style={styles.meta}>{link.fileType}</Text>
          </View>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={() => onCopy(link)} style={styles.action}>
              <Ionicons color={colors.accent} name="copy-outline" size={20} />
              <Text selectable style={styles.actionLabel}>Copy URL</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => onOpen(link)} style={styles.action}>
              <Ionicons color={colors.accent} name="open-outline" size={20} />
              <Text selectable style={styles.actionLabel}>Open browser</Text>
            </Pressable>
            {canPreview ? (
              <Pressable accessibilityRole="button" onPress={() => onPreview(link)} style={styles.action}>
                <Ionicons color={colors.accent} name="image-outline" size={20} />
                <Text selectable style={styles.actionLabel}>Preview image</Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} style={sharedStyles.ghostButton}>
            <Text selectable style={sharedStyles.ghostButtonText}>Close inspector</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.76)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  sheet: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, gap: 13, padding: 22 },
  grabber: { alignSelf: "center", backgroundColor: colors.muted, borderRadius: 99, height: 4, width: 42 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.2 },
  url: { color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 13, lineHeight: 20 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  meta: { backgroundColor: colors.input, borderRadius: 7, color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, paddingHorizontal: 8, paddingVertical: 5 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { alignItems: "center", backgroundColor: colors.card, borderColor: colors.border, borderRadius: 12, borderWidth: 1, gap: 7, justifyContent: "center", minHeight: 80, minWidth: 100, padding: 10 },
  actionLabel: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, textAlign: "center" },
});
