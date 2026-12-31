import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { buildFilterRules, checkUrlAgainstFilters, parseImportedRules } from "@/lib/filterEngine";
import type { FilterCategory } from "@/lib/filterEngine";
import { colors, sharedStyles } from "@/constants/theme";
import type { BlockPolicy } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

interface AdBlockerModalProps {
  visible: boolean;
  onClose: () => void;
}

const categoryDetails: { category: FilterCategory; label: string; detail: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { category: "ads", label: "Advertising & Banners", detail: "Ad networks, sponsored slots, and banners", icon: "megaphone-outline" },
  { category: "trackers", label: "Analytics & Trackers", detail: "Pixels, telemetry, and behavioral analytics", icon: "analytics-outline" },
  { category: "popups", label: "Popunders & Interstitials", detail: "Redirect loops and disruptive overlays", icon: "scan-outline" },
];

export function AdBlockerModal({ visible, onClose }: AdBlockerModalProps) {
  const isShieldActive = useAppStore((state) => state.isShieldActive);
  const blockAds = useAppStore((state) => state.blockAds);
  const blockTrackers = useAppStore((state) => state.blockTrackers);
  const blockPopups = useAppStore((state) => state.blockPopups);
  const customRules = useAppStore((state) => state.customRules);
  const blockPolicy = useAppStore((state) => state.blockPolicy);
  const stats = useAppStore((state) => state.stats);
  const toggleShield = useAppStore((state) => state.toggleShield);
  const setFilterCategory = useAppStore((state) => state.setFilterCategory);
  const setBlockPolicy = useAppStore((state) => state.setBlockPolicy);
  const addCustomRule = useAppStore((state) => state.addCustomRule);
  const updateCustomRule = useAppStore((state) => state.updateCustomRule);
  const toggleCustomRule = useAppStore((state) => state.toggleCustomRule);
  const deleteCustomRule = useAppStore((state) => state.deleteCustomRule);
  const clearCustomRules = useAppStore((state) => state.clearCustomRules);
  const importRules = useAppStore((state) => state.importRules);
  const exportRules = useAppStore((state) => state.exportRules);
  const restoreRecommendedRules = useAppStore((state) => state.restoreRecommendedRules);
  const resetStats = useAppStore((state) => state.resetStats);
  const [addVisible, setAddVisible] = useState(false);
  const [importVisible, setImportVisible] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleText, setRuleText] = useState("");
  const [ruleNotes, setRuleNotes] = useState("");
  const [testerUrl, setTesterUrl] = useState("https://ad.doubleclick.net/ad.js");
  const [importText, setImportText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filterRules = useMemo(() => buildFilterRules({ isShieldActive, blockAds, blockTrackers, blockPopups, customRules }), [blockAds, blockPopups, blockTrackers, customRules, isShieldActive]);
  const testResult = useMemo(() => checkUrlAgainstFilters(testerUrl, filterRules, isShieldActive), [filterRules, isShieldActive, testerUrl]);

  const setCategory = (category: FilterCategory) => {
    const active = category === "ads" ? blockAds : category === "trackers" ? blockTrackers : blockPopups;
    setFilterCategory(category, !active);
  };

  const openAddRule = () => {
    setEditingRuleId(null);
    setRuleText("");
    setRuleNotes("");
    setFormError(null);
    setAddVisible(true);
  };

  const openImportRules = () => {
    setFormError(null);
    setImportVisible(true);
  };

  const openEditRule = (id: string) => {
    const item = customRules.find((rule) => rule.id === id);
    if (!item) return;
    setEditingRuleId(id);
    setRuleText(item.ruleText);
    setRuleNotes(item.notes ?? "");
    setFormError(null);
    setAddVisible(true);
  };

  const handleAddRule = () => {
    const normalized = ruleText.trim();
    if (!normalized) {
      setFormError("Enter a rule before saving it.");
      return;
    }
    if (customRules.some((item) => item.id !== editingRuleId && item.ruleText.trim().toLowerCase() === normalized.toLowerCase())) {
      setFormError("That rule is already in your custom list.");
      return;
    }
    if (editingRuleId) {
      const current = customRules.find((item) => item.id === editingRuleId);
      if (!current) {
        setFormError("That rule is no longer available.");
        return;
      }
      updateCustomRule(editingRuleId, normalized, current.enabled);
      setMessage("Custom rule updated");
    } else {
      addCustomRule(normalized, ruleNotes);
      setMessage("Custom rule added");
    }
    setAddVisible(false);
    setEditingRuleId(null);
  };

  const handleImport = () => {
    const parsedRules = parseImportedRules(importText);
    if (parsedRules.length === 0) {
      setFormError("No valid AdGuard, uBlock, or JSON rules were found.");
      return;
    }
    importRules(importText);
    setImportVisible(false);
    setImportText("");
    setFormError(null);
    setMessage(`${parsedRules.length} rule${parsedRules.length === 1 ? "" : "s"} imported`);
  };

  const handleExport = async (format: "text" | "json") => {
    try {
      await Clipboard.setStringAsync(exportRules(format));
      setMessage(`${format === "json" ? "JSON" : "Plain text"} rules copied to clipboard`);
    } catch (error) {
      console.error("Could not export filter rules", error);
      setMessage("Clipboard export is unavailable");
    }
  };

  const handleRestore = () => {
    restoreRecommendedRules();
    setMessage("Recommended rules restored and enabled");
  };

  const handleClearRules = () => {
    clearCustomRules();
    setMessage("Custom rules cleared");
  };

  const policyLabel = (policy: BlockPolicy): string => policy === "tag_and_block" ? "Tag & Show in DevTools" : "Silently Drop";

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close Ad and Tracker Shield" onPress={onClose} style={styles.backdrop} />
        <View style={styles.panel}>
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleCopy}>
              <Text selectable style={styles.kicker}>CONTROL PLANE / FILTERS</Text>
              <Text selectable style={styles.modalTitle}>Ad &amp; Tracker Shield</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close Ad and Tracker Shield" onPress={onClose} style={styles.closeButton}><Ionicons color={colors.textSecondary} name="close" size={21} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={[styles.statusCard, isShieldActive && styles.statusCardActive]}>
              <View style={[styles.statusIcon, isShieldActive && styles.statusIconActive]}><Ionicons color={isShieldActive ? colors.success : colors.muted} name="shield-checkmark-outline" size={24} /></View>
              <View style={styles.statusCopy}><Text selectable style={styles.statusTitle}>{isShieldActive ? "Ad & Tracker Shield Active" : "Ad & Tracker Shield Paused"}</Text><Text selectable style={styles.statusDetail}>{stats.totalBlocked} items blocked across the local crawler index</Text></View>
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: isShieldActive }} onPress={toggleShield} style={[styles.switch, isShieldActive && styles.switchActive]}><View style={[styles.switchKnob, isShieldActive && styles.switchKnobActive]} /></Pressable>
            </View>
            <View style={styles.statRow}><ShieldStat label="CHECKED" value={String(stats.totalChecked)} /><ShieldStat label="BLOCKED" value={String(stats.totalBlocked)} active /><ShieldStat label="ADS" value={String(stats.adsBlocked)} /><ShieldStat label="TRACKERS" value={String(stats.trackersBlocked)} /></View>
            <View style={styles.sectionCard}>
              <SectionHeading kicker="01 / CATEGORIES" title="Choose what the shield catches" icon="options-outline" />
              <View style={styles.categoryList}>{categoryDetails.map((item) => { const active = item.category === "ads" ? blockAds : item.category === "trackers" ? blockTrackers : blockPopups; return <Pressable accessibilityRole="switch" accessibilityState={{ checked: active }} key={item.category} onPress={() => setCategory(item.category)} style={[styles.categoryRow, active && styles.categoryRowActive]}><View style={styles.categoryIcon}><Ionicons color={active ? colors.accent : colors.muted} name={item.icon} size={18} /></View><View style={styles.categoryCopy}><Text selectable style={styles.categoryLabel}>{item.label}</Text><Text selectable style={styles.categoryDetail}>{item.detail}</Text></View><View style={[styles.smallSwitch, active && styles.smallSwitchActive]}><View style={[styles.smallKnob, active && styles.smallKnobActive]} /></View></Pressable>; })}</View>
            </View>
            <View style={styles.sectionCard}>
              <SectionHeading kicker="02 / BLOCK POLICY" title="How blocked references appear" icon="eye-outline" />
              <View style={styles.policyRow}>{(["tag_and_block", "silent_drop"] as BlockPolicy[]).map((policy) => <Pressable accessibilityRole="radio" accessibilityState={{ selected: blockPolicy === policy }} key={policy} onPress={() => setBlockPolicy(policy)} style={[styles.policyOption, blockPolicy === policy && styles.policyOptionActive]}><Ionicons color={blockPolicy === policy ? colors.accent : colors.muted} name={blockPolicy === policy ? "radio-button-on" : "radio-button-off"} size={18} /><View style={styles.policyCopy}><Text selectable style={styles.policyTitle}>{policyLabel(policy)}</Text><Text selectable style={styles.policyDetail}>{policy === "tag_and_block" ? "Keep a blocked record for inspection without queueing it." : "Remove blocked references from the index entirely."}</Text></View></Pressable>)}</View>
            </View>
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeading}><View><Text selectable style={styles.kicker}>03 / CUSTOM RULES</Text><Text selectable style={sharedStyles.sectionTitle}>{customRules.length} manual rule{customRules.length === 1 ? "" : "s"}</Text></View><Pressable accessibilityRole="button" onPress={openAddRule} style={styles.addRuleButton}><Ionicons color="#03111D" name="add" size={16} /><Text selectable style={styles.addRuleText}>Add Rule</Text></Pressable></View>
              <View style={styles.ruleActions}><Pressable accessibilityRole="button" onPress={openImportRules} style={styles.outlineButton}><Ionicons color={colors.accent} name="download-outline" size={16} /><Text selectable style={styles.outlineButtonText}>Import</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void handleExport("text")} style={styles.outlineButton}><Ionicons color={colors.accent} name="copy-outline" size={16} /><Text selectable style={styles.outlineButtonText}>Copy text</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void handleExport("json")} style={styles.outlineButton}><Ionicons color={colors.accent} name="code-slash-outline" size={16} /><Text selectable style={styles.outlineButtonText}>Copy JSON</Text></Pressable></View>
              <Text selectable style={styles.syntaxHelper}>AdGuard: <Text selectable style={styles.syntaxCode}>||domain.com^</Text> · keyword: <Text selectable style={styles.syntaxCode}>*banner*</Text> · regex: <Text selectable style={styles.syntaxCode}>/pixel/</Text> · whitelist: <Text selectable style={styles.syntaxCode}>@@</Text></Text>
              {customRules.length > 0 ? <View style={styles.ruleList}>{customRules.map((item) => <View key={item.id} style={styles.ruleRow}><Pressable accessibilityRole="switch" accessibilityState={{ checked: item.enabled }} onPress={() => toggleCustomRule(item.id)} style={[styles.ruleSwitch, item.enabled && styles.ruleSwitchActive]}><View style={[styles.ruleKnob, item.enabled && styles.ruleKnobActive]} /></Pressable><View style={styles.ruleCopy}><Text selectable numberOfLines={1} style={[styles.ruleText, !item.enabled && styles.ruleTextDisabled]}>{item.ruleText}</Text><Text selectable style={styles.ruleMeta}>{item.hitsCount} hit{item.hitsCount === 1 ? "" : "s"}{item.notes ? ` · ${item.notes}` : ""}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.ruleText}`} onPress={() => openEditRule(item.id)} style={styles.editRuleButton}><Ionicons color={colors.accent} name="create-outline" size={16} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.ruleText}`} onPress={() => deleteCustomRule(item.id)} style={styles.deleteRuleButton}><Ionicons color={colors.error} name="trash-outline" size={17} /></Pressable></View>)}</View> : <View style={styles.emptyRules}><Ionicons color={colors.muted} name="funnel-outline" size={24} /><Text selectable style={styles.emptyRulesText}>No manual rules. Restore recommendations or add a rule to extend the standard shield.</Text></View>}
              <View style={styles.footerActions}><Pressable accessibilityRole="button" onPress={handleRestore} style={styles.textAction}><Ionicons color={colors.accent} name="refresh-outline" size={16} /><Text selectable style={styles.textActionLabel}>Restore Recommended Rules</Text></Pressable><Pressable accessibilityRole="button" disabled={customRules.length === 0} onPress={handleClearRules} style={[styles.textAction, customRules.length === 0 && styles.disabled]}><Ionicons color={colors.error} name="trash-outline" size={16} /><Text selectable style={styles.textActionDanger}>Clear custom rules</Text></Pressable></View>
            </View>
            <View style={styles.testingCard}><View style={styles.sectionHeading}><View><Text selectable style={styles.kicker}>04 / LIVE TESTER</Text><Text selectable style={sharedStyles.sectionTitle}>Probe the active shield</Text></View><Ionicons color={colors.accent} name="flask-outline" size={20} /></View><TextInput accessibilityLabel="Test URL against filter rules" autoCapitalize="none" autoCorrect={false} onChangeText={setTesterUrl} placeholder="https://ad.doubleclick.net/ad.js" placeholderTextColor={colors.muted} style={styles.testInput} value={testerUrl} /><View style={[styles.testResult, testResult.isBlocked ? styles.testResultBlocked : styles.testResultAllowed]}><Ionicons color={testResult.isBlocked ? colors.error : colors.success} name={testResult.isBlocked ? "close-circle-outline" : "checkmark-circle-outline"} size={18} /><View style={styles.testCopy}><Text selectable style={[styles.testTitle, { color: testResult.isBlocked ? colors.error : colors.success }]}>{testResult.isBlocked ? "Blocked by active shield" : "Allowed by active shield"}</Text><Text selectable style={styles.testDetail}>{testResult.isBlocked ? `${testResult.matchedRule ?? "Rule"} · ${testResult.reason ?? "Matched filter"}` : "No enabled rule matches this URL."}</Text></View></View></View>
            {message ? <View style={styles.message}><Ionicons color={colors.success} name="checkmark-circle-outline" size={16} /><Text selectable style={styles.messageText}>{message}</Text></View> : null}
            <Pressable accessibilityRole="button" onPress={resetStats} style={styles.resetStats}><Ionicons color={colors.muted} name="backspace-outline" size={16} /><Text selectable style={styles.resetStatsText}>Reset shield statistics</Text></Pressable>
          </ScrollView>
        </View>
        <RuleEditorModal editing={editingRuleId !== null} error={formError} notes={ruleNotes} onChangeNotes={setRuleNotes} onChangeRule={setRuleText} onClose={() => { setAddVisible(false); setEditingRuleId(null); }} onSave={handleAddRule} rule={ruleText} visible={addVisible} />
        <ImportRulesModal error={formError} onChange={setImportText} onClose={() => setImportVisible(false)} onImport={handleImport} text={importText} visible={importVisible} />
      </View>
    </Modal>
  );
}

function ShieldStat({ label, value, active = false }: { label: string; value: string; active?: boolean }) {
  return <View style={styles.stat}><Text selectable style={[styles.statValue, active && styles.statValueActive]}>{value}</Text><Text selectable style={styles.statLabel}>{label}</Text></View>;
}

function SectionHeading({ kicker, title, icon }: { kicker: string; title: string; icon: keyof typeof Ionicons.glyphMap }) {
  return <View style={styles.sectionHeading}><View><Text selectable style={styles.kicker}>{kicker}</Text><Text selectable style={sharedStyles.sectionTitle}>{title}</Text></View><Ionicons color={colors.accent} name={icon} size={20} /></View>;
}

function RuleEditorModal({ visible, editing, rule, notes, error, onChangeRule, onChangeNotes, onClose, onSave }: { visible: boolean; editing: boolean; rule: string; notes: string; error: string | null; onChangeRule: (value: string) => void; onChangeNotes: (value: string) => void; onClose: () => void; onSave: () => void }) {
  return <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}><View style={styles.editorRoot}><Pressable accessibilityRole="button" accessibilityLabel="Close rule editor" onPress={onClose} style={styles.backdrop} /><View style={styles.editorPanel}><View style={styles.modalHeader}><View><Text selectable style={styles.kicker}>CUSTOM RULE</Text><Text selectable style={styles.editorTitle}>{editing ? "Edit filter rule" : "Add a filter rule"}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close rule editor" onPress={onClose} style={styles.closeButton}><Ionicons color={colors.textSecondary} name="close" size={20} /></Pressable></View><Text selectable style={styles.editorDescription}>Use the same compact syntax as AdGuard and uBlock. The rule is checked against URLs discovered by the crawler.</Text><TextInput accessibilityLabel="Custom filter rule" autoCapitalize="none" autoCorrect={false} onChangeText={onChangeRule} placeholder="||ads.example.com^" placeholderTextColor={colors.muted} style={styles.editorInput} value={rule} /><Text selectable style={styles.syntaxHelper}>Domain <Text selectable style={styles.syntaxCode}>||domain.com^</Text> · path <Text selectable style={styles.syntaxCode}>*/ads/*</Text> · regex <Text selectable style={styles.syntaxCode}>/pixel/</Text> · allow <Text selectable style={styles.syntaxCode}>@@</Text></Text><TextInput accessibilityLabel="Rule notes" onChangeText={onChangeNotes} placeholder="Optional note for your future self" placeholderTextColor={colors.muted} style={styles.editorInput} value={notes} /><Pressable accessibilityRole="button" onPress={onSave} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="save-outline" size={16} /><Text selectable style={styles.primaryButtonText}>{editing ? "Update custom rule" : "Save custom rule"}</Text></Pressable>{error ? <Text selectable style={styles.formError}>{error}</Text> : null}</View></View></Modal>;
}

function ImportRulesModal({ visible, text, error, onChange, onClose, onImport }: { visible: boolean; text: string; error: string | null; onChange: (value: string) => void; onClose: () => void; onImport: () => void }) {
  return <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}><View style={styles.editorRoot}><Pressable accessibilityRole="button" accessibilityLabel="Close import rules" onPress={onClose} style={styles.backdrop} /><View style={styles.editorPanel}><View style={styles.modalHeader}><View><Text selectable style={styles.kicker}>IMPORT / ADBLOCK FORMAT</Text><Text selectable style={styles.editorTitle}>Paste filter rules</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close import rules" onPress={onClose} style={styles.closeButton}><Ionicons color={colors.textSecondary} name="close" size={20} /></Pressable></View><Text selectable style={styles.editorDescription}>Paste one rule per line or a JSON array exported from Webcrawler Pro. Comments and hosts-file lines are ignored or normalized.</Text><TextInput accessibilityLabel="Rules to import" autoCapitalize="none" autoCorrect={false} multiline onChangeText={onChange} placeholder={"! title\n||ads.example.com^\n*/tracking/*"} placeholderTextColor={colors.muted} style={[styles.editorInput, styles.importInput]} textAlignVertical="top" value={text} /><Pressable accessibilityRole="button" onPress={onImport} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="download-outline" size={16} /><Text selectable style={sharedStyles.primaryButtonText}>Import rules</Text></Pressable>{error ? <Text selectable style={styles.formError}>{error}</Text> : null}</View></View></Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.78)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  panel: { backgroundColor: colors.background, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: "94%", overflow: "hidden", width: "100%" },
  modalHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 18, paddingTop: 17 },
  modalTitleCopy: { flex: 1, minWidth: 0 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.2 },
  modalTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 23, marginTop: 4 },
  closeButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  content: { gap: 12, padding: 18, paddingBottom: 38 },
  statusCard: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 15, borderWidth: 1, flexDirection: "row", gap: 11, padding: 13 },
  statusCardActive: { backgroundColor: `${colors.success}12`, borderColor: `${colors.success}80` },
  statusIcon: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 12, borderWidth: 1, height: 48, justifyContent: "center", width: 48 },
  statusIconActive: { backgroundColor: `${colors.success}18`, borderColor: colors.success },
  statusCopy: { flex: 1, minWidth: 0 },
  statusTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  statusDetail: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11, lineHeight: 16, marginTop: 3 },
  switch: { alignItems: "center", backgroundColor: colors.borderBright, borderRadius: 99, height: 28, justifyContent: "center", paddingHorizontal: 3, width: 50 },
  switchActive: { backgroundColor: colors.success },
  switchKnob: { alignSelf: "flex-start", backgroundColor: colors.text, borderRadius: 99, height: 22, width: 22 },
  switchKnobActive: { alignSelf: "flex-end" },
  statRow: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 13, borderWidth: 1, flexDirection: "row", padding: 11 },
  stat: { borderRightColor: colors.border, borderRightWidth: 1, flex: 1, paddingHorizontal: 7 },
  statValue: { color: colors.text, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 17, fontVariant: ["tabular-nums"] },
  statValueActive: { color: colors.error },
  statLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 8, letterSpacing: 0.7, marginTop: 4 },
  sectionCard: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 15, borderWidth: 1, gap: 12, padding: 14 },
  sectionHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: 10 },
  categoryList: { gap: 7 },
  categoryRow: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 11, borderWidth: 1, flexDirection: "row", gap: 9, minHeight: 62, paddingHorizontal: 10 },
  categoryRowActive: { backgroundColor: colors.darkAccent, borderColor: colors.borderBright },
  categoryIcon: { alignItems: "center", backgroundColor: colors.surface, borderRadius: 8, height: 34, justifyContent: "center", width: 34 },
  categoryCopy: { flex: 1, minWidth: 0 },
  categoryLabel: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  categoryDetail: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 10, lineHeight: 15, marginTop: 2 },
  smallSwitch: { alignItems: "center", backgroundColor: colors.borderBright, borderRadius: 99, height: 23, justifyContent: "center", paddingHorizontal: 3, width: 40 },
  smallSwitchActive: { backgroundColor: colors.accent },
  smallKnob: { alignSelf: "flex-start", backgroundColor: colors.text, borderRadius: 99, height: 17, width: 17 },
  smallKnobActive: { alignSelf: "flex-end" },
  policyRow: { gap: 7 },
  policyOption: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 9, minHeight: 57, paddingHorizontal: 10 },
  policyOptionActive: { backgroundColor: colors.darkAccent, borderColor: colors.accent },
  policyCopy: { flex: 1, minWidth: 0 },
  policyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  policyDetail: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 10, lineHeight: 14, marginTop: 2 },
  addRuleButton: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 9, flexDirection: "row", gap: 4, minHeight: 38, paddingHorizontal: 10 },
  addRuleText: { color: "#03111D", fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  ruleActions: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  outlineButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 40, paddingHorizontal: 9 },
  outlineButtonText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  syntaxHelper: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 10, lineHeight: 16 },
  syntaxCode: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular" },
  ruleList: { gap: 6 },
  ruleRow: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 55, paddingHorizontal: 9 },
  ruleSwitch: { alignItems: "center", backgroundColor: colors.borderBright, borderRadius: 99, height: 22, justifyContent: "center", paddingHorizontal: 3, width: 39 },
  ruleSwitchActive: { backgroundColor: colors.success },
  ruleKnob: { alignSelf: "flex-start", backgroundColor: colors.text, borderRadius: 99, height: 16, width: 16 },
  ruleKnobActive: { alignSelf: "flex-end" },
  ruleCopy: { flex: 1, minWidth: 0 },
  ruleText: { color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 11 },
  ruleTextDisabled: { color: colors.muted },
  ruleMeta: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 10, marginTop: 3 },
  deleteRuleButton: { alignItems: "center", height: 42, justifyContent: "center", width: 38 },
  editRuleButton: { alignItems: "center", height: 42, justifyContent: "center", width: 34 },
  emptyRules: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, gap: 7, padding: 16 },
  emptyRulesText: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11, lineHeight: 16, textAlign: "center" },
  footerActions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  textAction: { alignItems: "center", flexDirection: "row", gap: 5, minHeight: 35 },
  textActionLabel: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  textActionDanger: { color: colors.error, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  disabled: { opacity: 0.45 },
  testingCard: { backgroundColor: colors.darkAccent, borderColor: colors.borderBright, borderRadius: 15, borderWidth: 1, gap: 11, padding: 14 },
  testInput: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, minHeight: 46, paddingHorizontal: 11 },
  testResult: { alignItems: "center", borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  testResultBlocked: { backgroundColor: `${colors.error}14`, borderColor: `${colors.error}80` },
  testResultAllowed: { backgroundColor: `${colors.success}14`, borderColor: `${colors.success}80` },
  testCopy: { flex: 1, minWidth: 0 },
  testTitle: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  testDetail: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, lineHeight: 15, marginTop: 3 },
  message: { alignItems: "center", backgroundColor: `${colors.success}14`, borderColor: colors.success, borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 7, padding: 10 },
  messageText: { color: colors.success, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  resetStats: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 5, minHeight: 40, paddingHorizontal: 4 },
  resetStatsText: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  editorRoot: { flex: 1, justifyContent: "center", padding: 18 },
  editorPanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 18, borderWidth: 1, gap: 12, maxWidth: 580, padding: 17, width: "100%" },
  editorTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20, marginTop: 4 },
  editorDescription: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18 },
  editorInput: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, minHeight: 48, paddingHorizontal: 12 },
  primaryButtonText: { color: "#03111D", fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  importInput: { minHeight: 150, paddingVertical: 11 },
  formError: { color: "#FDA4AF", fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, lineHeight: 16 },
});
