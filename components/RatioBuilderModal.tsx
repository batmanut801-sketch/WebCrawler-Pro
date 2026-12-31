import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, sharedStyles } from "@/constants/theme";
import type { CustomRatioProfile } from "@/store/types";
import { createId, formatRatio } from "@/lib/utils";

interface RatioBuilderModalProps {
  visible: boolean;
  initialRatio: CustomRatioProfile;
  onClose: () => void;
  onSave: (ratio: CustomRatioProfile) => void;
}

export function RatioBuilderModal({ visible, initialRatio, onClose, onSave }: RatioBuilderModalProps) {
  const [width, setWidth] = useState(String(initialRatio.width));
  const [height, setHeight] = useState(String(initialRatio.height));
  const [tolerance, setTolerance] = useState(initialRatio.tolerancePct);
  const [error, setError] = useState<string | null>(null);

  const handleSave = useCallback(() => {
    const parsedWidth = Number(width);
    const parsedHeight = Number(height);
    if (!Number.isFinite(parsedWidth) || parsedWidth <= 0 || !Number.isFinite(parsedHeight) || parsedHeight <= 0) {
      setError("Width and height must be positive numbers.");
      return;
    }
    onSave({
      id: initialRatio.id.startsWith("ratio-") ? initialRatio.id : createId("ratio"),
      label: `Custom ${width}:${height}`,
      width: parsedWidth,
      height: parsedHeight,
      tolerancePct: tolerance,
    });
  }, [height, initialRatio.id, onSave, tolerance, width]);

  const decreaseTolerance = useCallback(() => setTolerance((value) => (value === 20 ? 10 : 5)), []);
  const increaseTolerance = useCallback(() => setTolerance((value) => (value === 5 ? 10 : 20)), []);
  const preview = Number(width) > 0 && Number(height) > 0 ? formatRatio(Number(width), Number(height)) : "--";

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close ratio builder" onPress={onClose} style={styles.backdrop} />
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <Text selectable style={styles.kicker}>MANUAL FILTER</Text>
              <Text selectable style={styles.title}>Build a custom ratio</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.closeButton}>
              <Ionicons color={colors.textSecondary} name="close" size={20} />
            </Pressable>
          </View>
          <Text selectable style={styles.description}>Match image dimensions within a percentage of your target ratio.</Text>
          <View style={styles.inputsRow}>
            <View style={styles.field}>
              <Text selectable style={styles.label}>Width (W)</Text>
              <TextInput accessibilityLabel="Ratio width" keyboardType="decimal-pad" onChangeText={setWidth} selectTextOnFocus style={sharedStyles.input} value={width} />
            </View>
            <Text selectable style={styles.colon}>:</Text>
            <View style={styles.field}>
              <Text selectable style={styles.label}>Height (H)</Text>
              <TextInput accessibilityLabel="Ratio height" keyboardType="decimal-pad" onChangeText={setHeight} selectTextOnFocus style={sharedStyles.input} value={height} />
            </View>
          </View>
          <View style={styles.preview}>
            <Text selectable style={styles.previewLabel}>CALCULATED</Text>
            <Text selectable style={styles.previewRatio}>{width}:{height}</Text>
            <Text selectable style={styles.previewValue}>{preview} · tolerance ±{tolerance}%</Text>
          </View>
          <View style={styles.toleranceRow}>
            <View>
              <Text selectable style={styles.label}>Matching tolerance</Text>
              <Text selectable style={styles.helper}>How close extracted dimensions must be</Text>
            </View>
            <View style={styles.stepper}>
              <Pressable accessibilityRole="button" accessibilityLabel="Decrease tolerance" onPress={decreaseTolerance} style={styles.stepperButton}>
                <Ionicons color={colors.accent} name="remove" size={18} />
              </Pressable>
              <Text selectable style={styles.stepperValue}>±{tolerance}%</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Increase tolerance" onPress={increaseTolerance} style={styles.stepperButton}>
                <Ionicons color={colors.accent} name="add" size={18} />
              </Pressable>
            </View>
          </View>
          {error ? <Text selectable style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={sharedStyles.ghostButton}>
              <Text selectable style={sharedStyles.ghostButtonText}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={handleSave} style={sharedStyles.primaryButton}>
              <Ionicons color="#03111D" name="save-outline" size={17} />
              <Text selectable style={sharedStyles.primaryButtonText}>Save ratio</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.78)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  sheet: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, gap: 15, padding: 22 },
  sheetHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.3 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 21, marginTop: 4 },
  closeButton: { alignItems: "center", backgroundColor: colors.input, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  description: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19 },
  inputsRow: { alignItems: "flex-end", flexDirection: "row", gap: 10 },
  field: { flex: 1, gap: 7 },
  label: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  colon: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 20, paddingBottom: 13 },
  preview: { backgroundColor: colors.darkAccent, borderColor: colors.borderBright, borderRadius: 12, borderWidth: 1, gap: 3, padding: 14 },
  previewLabel: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1 },
  previewRatio: { color: colors.text, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 23 },
  previewValue: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 12 },
  toleranceRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 12 },
  helper: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11, marginTop: 3 },
  stepper: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", minHeight: 44 },
  stepperButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  stepperValue: { color: colors.text, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 12, minWidth: 52, textAlign: "center" },
  error: { color: colors.error, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  actions: { flexDirection: "row", gap: 10, justifyContent: "flex-end", marginTop: 2 },
});
