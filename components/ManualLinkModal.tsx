import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fileTypeOptions, sharedStyles } from "@/constants/theme";
import type { FileType } from "@/store/types";

interface ManualLinkModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (input: { url: string; title?: string; fileType: FileType; statusCode: number; dimensions?: { width: number; height: number }; fileSizeKb?: number }) => void;
}

export function ManualLinkModal({ visible, onClose, onSave }: ManualLinkModalProps) {
  const insets = useSafeAreaInsets();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [fileType, setFileType] = useState<FileType>("Link");
  const [statusCode, setStatusCode] = useState("200");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    try {
      const parsedUrl = new URL(url.trim());
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") throw new Error("Unsupported protocol");
      const parsedStatus = Number(statusCode);
      if (!Number.isInteger(parsedStatus) || parsedStatus < 100 || parsedStatus > 599) throw new Error("Invalid status");
      const parsedWidth = Number(width);
      const parsedHeight = Number(height);
      const parsedSize = Number(fileSize);
      const dimensions = Number.isFinite(parsedWidth) && parsedWidth > 0 && Number.isFinite(parsedHeight) && parsedHeight > 0 ? { width: parsedWidth, height: parsedHeight } : undefined;
      onSave({ url: parsedUrl.toString(), title: title.trim() || undefined, fileType, statusCode: parsedStatus, dimensions, fileSizeKb: Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : undefined });
      setUrl("");
      setTitle("");
      setFileType("Link");
      setStatusCode("200");
      setWidth("");
      setHeight("");
      setFileSize("");
      setError(null);
    } catch {
      setError("Enter a valid http(s) URL and an HTTP status from 100 to 599.");
    }
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close add link" onPress={onClose} style={styles.backdrop} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
          <View style={styles.grabber} />
          <View style={styles.header}><View><Text selectable style={styles.kicker}>MANUAL INDEX</Text><Text selectable style={styles.title}>Add a link</Text></View><Ionicons color={colors.accent} name="add-circle-outline" size={24} /></View>
          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <TextInput accessibilityLabel="Manual link URL" autoCapitalize="none" autoCorrect={false} onChangeText={(value) => { setUrl(value); setError(null); }} placeholder="https://your-site.com/file.pdf" placeholderTextColor={colors.muted} style={sharedStyles.input} value={url} />
            <TextInput accessibilityLabel="Manual link title or label" onChangeText={setTitle} placeholder="Title / label (optional)" placeholderTextColor={colors.muted} style={sharedStyles.input} value={title} />
            <Text selectable style={styles.fieldLabel}>FILE TYPE</Text>
            <View style={styles.chips}>{[...fileTypeOptions, "Link" as const].map((option) => <Pressable accessibilityRole="radio" accessibilityState={{ selected: fileType === option }} key={option} onPress={() => setFileType(option)} style={[styles.typeChip, fileType === option && styles.typeChipSelected]}><Text selectable style={[styles.typeChipText, fileType === option && styles.typeChipTextSelected]}>{option}</Text></Pressable>)}</View>
            <View style={styles.row}><TextInput accessibilityLabel="HTTP status" keyboardType="number-pad" onChangeText={setStatusCode} placeholder="HTTP status" placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.half]} value={statusCode} /><TextInput accessibilityLabel="File size in kilobytes" keyboardType="decimal-pad" onChangeText={setFileSize} placeholder="Size KB (optional)" placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.half]} value={fileSize} /></View>
            <Text selectable style={styles.fieldLabel}>IMAGE METADATA (OPTIONAL)</Text>
            <View style={styles.row}><TextInput accessibilityLabel="Image width" keyboardType="number-pad" onChangeText={setWidth} placeholder="Width px" placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.half]} value={width} /><TextInput accessibilityLabel="Image height" keyboardType="number-pad" onChangeText={setHeight} placeholder="Height px" placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.half]} value={height} /></View>
            {error ? <Text selectable style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}><Pressable accessibilityRole="button" onPress={onClose} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={handleSave} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="save-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Save link</Text></Pressable></View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.78)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  sheet: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: "92%", padding: 20 },
  grabber: { alignSelf: "center", backgroundColor: colors.muted, borderRadius: 99, height: 4, marginBottom: 16, width: 42 },
  header: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 14 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 22, marginTop: 4 },
  form: { gap: 11, paddingBottom: 12 },
  fieldLabel: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  typeChip: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 999, borderWidth: 1, minHeight: 38, paddingHorizontal: 11, justifyContent: "center" },
  typeChipSelected: { backgroundColor: `${colors.accent}1A`, borderColor: colors.accent },
  typeChipText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  typeChipTextSelected: { color: colors.accent },
  row: { flexDirection: "row", gap: 9 },
  half: { flex: 1, minWidth: 0 },
  error: { color: "#FDA4AF", fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: "row", gap: 9, justifyContent: "flex-end", marginTop: 4 },
});
