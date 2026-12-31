import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, sharedStyles } from "@/constants/theme";
import { getExclusionDomain } from "@/lib/exclusions";
import type { DiscoveredLink, ManualExclusion } from "@/store/types";

interface ExclusionsModalProps {
  visible: boolean;
  rules: ManualExclusion[];
  onClose: () => void;
  onAdd: (value: string) => boolean;
  onRemove: (id: string) => void;
  onClear: () => void;
}

interface ExcludeLinkModalProps {
  link: DiscoveredLink | null;
  onClose: () => void;
  onExact: () => void;
  onDomain: () => void;
}

export function ExclusionsModal({ visible, rules, onClose, onAdd, onRemove, onClear }: ExclusionsModalProps) {
  const insets = useSafeAreaInsets();
  const [value, setValue] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);

  const handleAdd = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || !onAdd(trimmed)) {
      setInputError("Enter a valid URL, domain, or wildcard pattern.");
      return;
    }
    setValue("");
    setInputError(null);
  }, [onAdd, value]);

  const handleClose = useCallback(() => {
    setValue("");
    setInputError(null);
    onClose();
  }, [onClose]);

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close exclusion rules" onPress={handleClose} style={styles.backdrop} />
        <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text selectable style={styles.kicker}>NETWORK / EXCLUSION RULES</Text>
              <Text selectable style={styles.title}>Keep unwanted references out</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close exclusion rules" onPress={handleClose} style={styles.closeButton}>
              <Ionicons color={colors.text} name="close" size={21} />
            </Pressable>
          </View>
          <Text selectable style={styles.description}>Block exact URLs, whole domains and path patterns before they are fetched or indexed.</Text>
          <View style={styles.inputRow}>
            <TextInput accessibilityLabel="New exclusion rule" autoCapitalize="none" autoCorrect={false} onChangeText={setValue} onSubmitEditing={handleAdd} placeholder="example.com, https://..., *tracking*" placeholderTextColor={colors.muted} style={styles.input} value={value} />
            <Pressable accessibilityRole="button" accessibilityLabel="Add exclusion rule" onPress={handleAdd} style={styles.addButton}>
              <Ionicons color="#03111D" name="add" size={20} />
            </Pressable>
          </View>
          {inputError ? <Text selectable style={styles.inputError}>{inputError}</Text> : null}
          <View style={styles.listHeader}>
            <View style={styles.countBadge}><Text selectable style={styles.countValue}>{rules.length}</Text><Text selectable style={styles.countLabel}>ACTIVE</Text></View>
            <Text selectable style={styles.listTitle}>Manual exclusions</Text>
            <Pressable accessibilityRole="button" disabled={rules.length === 0} onPress={onClear} style={[styles.clearButton, rules.length === 0 && styles.disabled]}>
              <Ionicons color={colors.error} name="trash-outline" size={15} />
              <Text selectable style={styles.clearText}>Clear all</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.ruleList} style={styles.ruleScroll} showsVerticalScrollIndicator={false}>
            {rules.length > 0 ? rules.map((rule) => <View key={rule.id} style={styles.ruleRow}>
              <View style={styles.ruleIcon}><Ionicons color={rule.kind === "domain" ? colors.warning : colors.accent} name={rule.kind === "domain" ? "globe-outline" : rule.kind === "wildcard" ? "git-branch-outline" : "link-outline"} size={16} /></View>
              <View style={styles.ruleCopy}><Text selectable ellipsizeMode="middle" numberOfLines={1} style={styles.ruleValue}>{rule.value}</Text><Text selectable style={styles.ruleKind}>{rule.kind === "url" ? "EXACT URL" : rule.kind === "domain" ? "DOMAIN + SUBDOMAINS" : "WILDCARD PATH"}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove exclusion ${rule.value}`} onPress={() => onRemove(rule.id)} style={styles.removeButton}><Ionicons color={colors.error} name="close" size={18} /></Pressable>
            </View>) : <View style={styles.empty}><Ionicons color={colors.muted} name="shield-outline" size={27} /><Text selectable style={styles.emptyTitle}>No manual exclusions</Text><Text selectable style={styles.emptyText}>Add a domain or tap Exclude on a discovered link.</Text></View>}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={handleClose} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Close exclusion manager</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function ExcludeLinkModal({ link, onClose, onExact, onDomain }: ExcludeLinkModalProps) {
  if (!link) return null;
  const domain = getExclusionDomain(link.url);
  return (
    <Modal animationType="fade" transparent visible={Boolean(link)} onRequestClose={onClose}>
      <View style={styles.choiceRoot}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close exclusion options" onPress={onClose} style={styles.backdrop} />
        <View style={styles.choicePanel}>
          <View style={styles.choiceIcon}><Ionicons color={colors.error} name="shield-outline" size={24} /></View>
          <Text selectable style={styles.choiceTitle}>Exclude this reference?</Text>
          <Text selectable numberOfLines={3} style={styles.choiceUrl}>{link.url}</Text>
          <View style={styles.choiceActions}>
            <Pressable accessibilityRole="button" onPress={onExact} style={styles.choiceButton}><Ionicons color={colors.accent} name="link-outline" size={18} /><View style={styles.choiceButtonCopy}><Text selectable style={styles.choiceButtonTitle}>Exclude this exact URL</Text><Text selectable style={styles.choiceButtonHint}>Only this reference</Text></View><Ionicons color={colors.muted} name="chevron-forward" size={16} /></Pressable>
            {domain ? <Pressable accessibilityRole="button" onPress={onDomain} style={styles.choiceButton}><Ionicons color={colors.warning} name="globe-outline" size={18} /><View style={styles.choiceButtonCopy}><Text selectable style={styles.choiceButtonTitle}>Exclude entire domain</Text><Text selectable numberOfLines={1} style={styles.choiceButtonHint}>{domain} and its subdomains</Text></View><Ionicons color={colors.muted} name="chevron-forward" size={16} /></Pressable> : null}
          </View>
          <Pressable accessibilityRole="button" onPress={onClose} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Cancel</Text></Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  choiceRoot: { alignItems: "center", flex: 1, justifyContent: "center", padding: 18 },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.82)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  panel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, gap: 13, maxHeight: "88%", padding: 20, width: "100%" },
  choicePanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 18, borderWidth: 1, gap: 13, maxWidth: 560, padding: 20, width: "100%" },
  header: { alignItems: "center", flexDirection: "row", gap: 12 },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20, marginTop: 4 },
  closeButton: { alignItems: "center", backgroundColor: colors.card, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  description: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18 },
  inputRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  input: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, color: colors.text, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, minHeight: 48, minWidth: 0, paddingHorizontal: 12 },
  addButton: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 11, height: 48, justifyContent: "center", width: 48 },
  inputError: { color: "#FDA4AF", fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  listHeader: { alignItems: "center", flexDirection: "row", gap: 9 },
  countBadge: { alignItems: "center", backgroundColor: colors.darkAccent, borderColor: colors.accent, borderRadius: 8, borderWidth: 1, minWidth: 48, paddingHorizontal: 7, paddingVertical: 5 },
  countValue: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 15, fontVariant: ["tabular-nums"] },
  countLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 7 },
  listTitle: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  clearButton: { alignItems: "center", flexDirection: "row", gap: 5, minHeight: 40, paddingHorizontal: 4 },
  clearText: { color: colors.error, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  disabled: { opacity: 0.4 },
  ruleScroll: { flexGrow: 0, maxHeight: 300 },
  ruleList: { gap: 7 },
  ruleRow: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 9, minHeight: 56, paddingHorizontal: 9 },
  ruleIcon: { alignItems: "center", backgroundColor: colors.darkAccent, borderRadius: 8, height: 34, justifyContent: "center", width: 34 },
  ruleCopy: { flex: 1, gap: 3, minWidth: 0 },
  ruleValue: { color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 11 },
  ruleKind: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 8, letterSpacing: 0.7 },
  removeButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  empty: { alignItems: "center", gap: 6, paddingVertical: 26 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  emptyText: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11, textAlign: "center" },
  choiceIcon: { alignItems: "center", alignSelf: "center", backgroundColor: `${colors.error}1A`, borderColor: colors.error, borderRadius: 99, borderWidth: 1, height: 54, justifyContent: "center", width: 54 },
  choiceTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20, textAlign: "center" },
  choiceUrl: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 17, textAlign: "center" },
  choiceActions: { gap: 8 },
  choiceButton: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, flexDirection: "row", gap: 10, minHeight: 60, paddingHorizontal: 12 },
  choiceButtonCopy: { flex: 1, gap: 3, minWidth: 0 },
  choiceButtonTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  choiceButtonHint: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10 },
});
