import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import { useCallback, useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { DiscoveredLink } from "@/store/types";
import { colors, sharedStyles } from "@/constants/theme";
import { formatBytes, formatRatio } from "@/lib/utils";

interface LightboxModalProps {
  link: DiscoveredLink | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function LightboxModal({ link, onClose, onToast }: LightboxModalProps) {
  if (!link) return null;
  // A new key resets zoom and the error state for every image the user opens.
  return <LightboxContent key={link.id} link={link} onClose={onClose} onToast={onToast} />;
}

function LightboxContent({ link, onClose, onToast }: LightboxModalProps & { link: DiscoveredLink }) {
  const [scale, setScale] = useState(1);
  const [imageError, setImageError] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!link) return;
    try {
      await Clipboard.setStringAsync(link.url);
      onToast("Image URL copied");
    } catch {
      onToast("Could not copy this URL");
    }
  }, [link, onToast]);

  const handleOpen = useCallback(async () => {
    if (!link) return;
    try {
      await Linking.openURL(link.url);
    } catch {
      onToast("Could not open this image");
    }
  }, [link, onToast]);

  const dimensions = link.dimensions;
  return (
    <Modal animationType="fade" transparent visible={Boolean(link)} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close image viewer" onPress={onClose} style={styles.backdrop} />
        <View style={styles.viewer}>
          <View style={styles.viewerHeader}>
            <View>
              <Text selectable style={styles.kicker}>IMAGE BROWSER</Text>
              <Text selectable numberOfLines={1} style={styles.title}>{link.extension.toUpperCase()} · {link.aspectRatio ?? "asset"}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close viewer" onPress={onClose} style={styles.closeButton}>
              <Ionicons color={colors.text} name="close" size={22} />
            </Pressable>
          </View>
          <View style={styles.imageStage}>
            {imageError ? (
              <View style={styles.imageError}>
                <Ionicons color={colors.error} name="image-outline" size={36} />
                <Text selectable style={styles.imageErrorText}>Image preview unavailable</Text>
              </View>
            ) : (
              <Image contentFit="contain" onError={() => setImageError(true)} source={link.url} style={[styles.image, { transform: [{ scale }] }]} transition={180} />
            )}
          </View>
          <View style={styles.zoomRow}>
            <Text selectable style={styles.zoomLabel}>ZOOM {Math.round(scale * 100)}%</Text>
            <View style={styles.zoomControls}>
              <Pressable accessibilityRole="button" accessibilityLabel="Zoom out" onPress={() => setScale((value) => Math.max(1, value - 0.25))} style={styles.zoomButton}>
                <Ionicons color={colors.accent} name="remove" size={18} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Reset zoom" onPress={() => setScale(1)} style={styles.zoomButton}>
                <Ionicons color={colors.accent} name="scan-outline" size={18} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Zoom in" onPress={() => setScale((value) => Math.min(2.5, value + 0.25))} style={styles.zoomButton}>
                <Ionicons color={colors.accent} name="add" size={18} />
              </Pressable>
            </View>
          </View>
          <View style={styles.detailGrid}>
            <View><Text selectable style={styles.detailLabel}>DIMENSIONS</Text><Text selectable style={styles.detailValue}>{dimensions ? `${dimensions.width}×${dimensions.height}` : "Unknown"}</Text></View>
            <View><Text selectable style={styles.detailLabel}>RATIO</Text><Text selectable style={styles.detailValue}>{dimensions ? formatRatio(dimensions.width, dimensions.height) : "Unknown"}</Text></View>
            <View><Text selectable style={styles.detailLabel}>FILE SIZE</Text><Text selectable style={styles.detailValue}>{formatBytes(link.fileSizeKb)}</Text></View>
          </View>
          <Text selectable numberOfLines={2} style={styles.url}>{link.url}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={handleCopy} style={sharedStyles.ghostButton}><Ionicons color={colors.accentSecondary} name="copy-outline" size={16} /><Text selectable style={sharedStyles.ghostButtonText}>Copy URL</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={handleOpen} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="open-outline" size={16} /><Text selectable style={sharedStyles.primaryButtonText}>Open browser</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "center", padding: 16 },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.9)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  viewer: { alignSelf: "center", backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 18, borderWidth: 1, gap: 14, maxWidth: 680, padding: 16, width: "100%" },
  viewerHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 12 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.2 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 17, marginTop: 3 },
  closeButton: { alignItems: "center", backgroundColor: colors.card, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  imageStage: { alignItems: "center", backgroundColor: colors.input, borderRadius: 12, height: 300, justifyContent: "center", overflow: "hidden" },
  image: { height: "100%", width: "100%" },
  imageError: { alignItems: "center", gap: 8 },
  imageErrorText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  zoomRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  zoomLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1 },
  zoomControls: { flexDirection: "row", gap: 7 },
  zoomButton: { alignItems: "center", backgroundColor: colors.card, borderRadius: 9, height: 38, justifyContent: "center", width: 42 },
  detailGrid: { backgroundColor: colors.darkAccent, borderRadius: 10, flexDirection: "row", justifyContent: "space-between", padding: 12 },
  detailLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9, letterSpacing: 1 },
  detailValue: { color: colors.text, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 12, marginTop: 4 },
  url: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 17 },
  actions: { flexDirection: "row", gap: 10, justifyContent: "flex-end" },
});
