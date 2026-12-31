import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ScreenState } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { UserAgentBadge, userAgentCategoryMeta } from "@/components/UserAgentBadge";
import { colors, sharedStyles } from "@/constants/theme";
import { writeTextFileToDocumentsAsync } from "@/lib/fileStorage";
import { createId, formatDate } from "@/lib/utils";
import { userAgentCategories } from "@/lib/presetData";
import type { UserAgentCategory, UserAgentProfile } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const categoryFilters: { value: "all" | UserAgentCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: "all", label: "All", icon: "apps-outline" },
  ...userAgentCategories.map((category) => ({ value: category, label: userAgentCategoryMeta[category].label, icon: userAgentCategoryMeta[category].icon })),
];

export default function UserAgentModal() {
  const insets = useSafeAreaInsets();
  const agents = useAppStore((state) => state.userAgents);
  const backups = useAppStore((state) => state.backups);
  const activeUserAgentId = useAppStore((state) => state.settings.activeUserAgentId);
  const addUserAgent = useAppStore((state) => state.addUserAgent);
  const updateUserAgent = useAppStore((state) => state.updateUserAgent);
  const deleteUserAgent = useAppStore((state) => state.deleteUserAgent);
  const setActiveUserAgent = useAppStore((state) => state.setActiveUserAgent);
  const importUserAgents = useAppStore((state) => state.importUserAgents);
  const createBackup = useAppStore((state) => state.createBackup);
  const restoreBackup = useAppStore((state) => state.restoreBackup);
  const deleteBackup = useAppStore((state) => state.deleteBackup);
  const settings = useAppStore((state) => state.settings);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [exportedJson, setExportedJson] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<"all" | UserAgentCategory>("all");
  const [search, setSearch] = useState("");
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [agentToDelete, setAgentToDelete] = useState<UserAgentProfile | null>(null);
  const customCount = useMemo(() => agents.filter((agent) => !agent.isPreset).length, [agents]);
  const filteredAgents = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return agents.filter((agent) => {
      const matchesCategory = categoryFilter === "all" || agent.category === categoryFilter;
      const matchesSearch = !normalized || `${agent.name} ${agent.value} ${userAgentCategoryMeta[agent.category].label}`.toLowerCase().includes(normalized);
      return matchesCategory && matchesSearch;
    });
  }, [agents, categoryFilter, search]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);
  const resetEditor = useCallback(() => {
    setEditingAgentId(null);
    setName("");
    setValue("");
  }, []);

  const handleAddOrUpdate = useCallback(() => {
    const cleanName = name.trim();
    const cleanValue = value.trim();
    if (!cleanName || !cleanValue) {
      setError("Name and user-agent string are both required.");
      return;
    }
    if (editingAgentId) {
      updateUserAgent(editingAgentId, { name: cleanName, value: cleanValue });
      resetEditor();
      setError(null);
      showToast("Custom user-agent updated");
      return;
    }
    const profile: UserAgentProfile = { id: createId("agent"), name: cleanName, value: cleanValue, category: "custom", isPreset: false, addedVia: "manual" };
    addUserAgent(profile);
    resetEditor();
    setError(null);
    showToast("Custom user-agent added");
  }, [addUserAgent, editingAgentId, name, resetEditor, showToast, updateUserAgent, value]);

  const handleSelect = useCallback((agent: UserAgentProfile) => {
    setActiveUserAgent(agent.id);
    showToast(`${agent.name} selected`);
  }, [setActiveUserAgent, showToast]);

  const handleCopy = useCallback(async (agent: UserAgentProfile) => {
    try {
      await Clipboard.setStringAsync(agent.value);
      showToast("User-agent copied to clipboard");
    } catch (copyError) {
      console.error("Could not copy user-agent", copyError);
      setError("Could not copy the user-agent to the clipboard.");
    }
  }, [showToast]);

  const handleEdit = useCallback((agent: UserAgentProfile) => {
    setEditingAgentId(agent.id);
    setName(agent.name);
    setValue(agent.value);
    setError(null);
  }, []);

  const handleDelete = useCallback(() => {
    if (!agentToDelete) return;
    deleteUserAgent(agentToDelete.id);
    if (editingAgentId === agentToDelete.id) resetEditor();
    setAgentToDelete(null);
    showToast("Custom user-agent deleted");
  }, [agentToDelete, deleteUserAgent, editingAgentId, resetEditor, showToast]);

  const clearFilters = useCallback(() => {
    setSearch("");
    setCategoryFilter("all");
  }, []);

  const handlePasteJson = useCallback(async () => {
    try {
      const clipboard = await Clipboard.getStringAsync();
      setJsonText(clipboard);
      setError(null);
    } catch (clipboardError) {
      console.error("Could not read clipboard", clipboardError);
      setError("Clipboard access was unavailable.");
    }
  }, []);

  const handleImport = useCallback(() => {
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (!Array.isArray(parsed)) throw new Error("JSON must be an array");
      const imported = parsed.flatMap((entry) => {
        if (!isRecord(entry) || typeof entry.name !== "string" || typeof entry.value !== "string" || !entry.name.trim() || !entry.value.trim()) return [];
         return [{ id: createId("agent"), name: entry.name.trim(), value: entry.value.trim(), category: "custom" as const, isPreset: false, addedVia: "import" as const }];
      });
      if (imported.length === 0) throw new Error("No valid profiles found");
      importUserAgents(imported);
      setJsonText("");
      setError(null);
      showToast(`${imported.length} user-agent${imported.length === 1 ? "" : "s"} imported`);
    } catch (importError) {
      console.error("Could not import user-agents", importError);
      setError("Import expects a JSON array of objects with name and value strings.");
    }
  }, [importUserAgents, jsonText, showToast]);

  const handleExport = useCallback(async () => {
    try {
      const json = JSON.stringify(agents, null, 2);
      await Clipboard.setStringAsync(json);
      setExportedJson(json);
      setError(null);
      if (Platform.OS !== "web") {
        const fileName = `user-agents-${Date.now()}.json`;
        const fileUri = await writeTextFileToDocumentsAsync(json, fileName, settings.outputFolder);
        showToast(`JSON copied and saved to ${fileUri}`);
      } else {
        showToast("User-agent JSON copied to clipboard");
      }
    } catch (exportError) {
      console.error("Could not export user-agents", exportError);
      setError("Could not write the export to clipboard.");
    }
  }, [agents, settings.outputFolder, showToast]);

  const handleBackup = useCallback(() => {
    createBackup(`Snapshot ${new Date().toLocaleDateString()}`);
    showToast("Backup snapshot created");
  }, [createBackup, showToast]);

  return (
    <ScreenState>
      <View style={[sharedStyles.screen, { paddingBottom: insets.bottom }]}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <View style={styles.backRow}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Ionicons color={colors.accent} name="chevron-back" size={20} /><Text selectable style={styles.backText}>Settings</Text></Pressable><Text selectable style={styles.routeLabel}>MANAGER</Text></View>
           <AppHeader badge={<View style={styles.agentCount}><Text selectable style={styles.agentCountValue}>{agents.length}</Text><Text selectable style={styles.agentCountLabel}>profiles · {customCount} custom</Text></View>} eyebrow="IDENTITY / REQUEST HEADERS" icon="finger-print-outline" title="User-Agent Manager" subtitle="Select a request profile, import a JSON list, or checkpoint your local profiles." />
           <View style={[sharedStyles.card, styles.card]}>
             <View style={styles.cardHeader}><View><Text selectable style={styles.kicker}>PROFILE LIBRARY</Text><Text selectable style={sharedStyles.sectionTitle}>Choose a request identity</Text></View><Ionicons color={colors.accent} name="radio-outline" size={21} /></View>
             <View style={styles.searchWrap}><Ionicons color={colors.muted} name="search-outline" size={18} /><TextInput accessibilityLabel="Search user-agent profiles" autoCapitalize="none" autoCorrect={false} onChangeText={setSearch} placeholder="Search names, brands, or UA strings..." placeholderTextColor={colors.muted} style={styles.searchInput} value={search} /></View>
             <ScrollView contentContainerStyle={styles.categoryRow} horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
               {categoryFilters.map((filter) => {
                 const selected = categoryFilter === filter.value;
                 const color = filter.value === "all" ? colors.accent : userAgentCategoryMeta[filter.value].color;
                 return <Pressable accessibilityRole="button" accessibilityState={{ selected }} key={filter.value} onPress={() => setCategoryFilter(filter.value)} style={[styles.categoryChip, selected && { backgroundColor: `${color}1A`, borderColor: color }]}><Ionicons color={selected ? color : colors.textSecondary} name={filter.icon} size={14} /><Text selectable style={[styles.categoryChipText, selected && { color }]}>{filter.label}</Text></Pressable>;
               })}
             </ScrollView>
             <View style={styles.resultRow}><Text selectable style={styles.resultText}>{filteredAgents.length} of {agents.length} profiles</Text>{search || categoryFilter !== "all" ? <Pressable accessibilityRole="button" onPress={clearFilters} style={styles.clearButton}><Text selectable style={styles.clearText}>Clear filters</Text></Pressable> : null}</View>
             {filteredAgents.length > 0 ? <View style={styles.agentList}>{filteredAgents.map((agent) => <AgentCard key={agent.id} agent={agent} selected={agent.id === activeUserAgentId} onCopy={handleCopy} onDelete={setAgentToDelete} onEdit={handleEdit} onSelect={handleSelect} />)}</View> : <View style={styles.emptyAgents}><Ionicons color={colors.muted} name="search-outline" size={28} /><Text selectable style={styles.emptyTitle}>No profiles match those filters</Text><Text selectable style={styles.emptyText}>Try another browser, bot brand, or user-agent substring.</Text></View>}
           </View>
           <View style={[sharedStyles.card, styles.card]}>
             <View style={styles.cardHeader}><View><Text selectable style={styles.kicker}>CUSTOM PROFILE</Text><Text selectable style={sharedStyles.sectionTitle}>{editingAgentId ? "Edit custom user-agent" : "Add a user-agent"}</Text></View><Ionicons color={colors.accent} name={editingAgentId ? "create-outline" : "add-circle-outline"} size={21} /></View>
             <TextInput accessibilityLabel="User-agent profile name" onChangeText={setName} placeholder="Profile name, e.g. Audit Bot" placeholderTextColor={colors.muted} style={sharedStyles.input} value={name} />
             <TextInput accessibilityLabel="User-agent string" autoCapitalize="none" onChangeText={setValue} placeholder="Mozilla/5.0 ..." placeholderTextColor={colors.muted} style={sharedStyles.input} value={value} />
             <View style={styles.editorActions}><Pressable accessibilityRole="button" onPress={handleAddOrUpdate} style={[sharedStyles.primaryButton, styles.editorPrimary]}><Ionicons color="#03111D" name={editingAgentId ? "save-outline" : "add"} size={18} /><Text selectable style={sharedStyles.primaryButtonText}>{editingAgentId ? "Save changes" : "Add custom profile"}</Text></Pressable>{editingAgentId ? <Pressable accessibilityRole="button" onPress={resetEditor} style={styles.cancelButton}><Text selectable style={styles.outlineText}>Cancel</Text></Pressable> : null}</View>
          </View>
          <View style={[sharedStyles.card, styles.card]}>
            <View style={styles.cardHeader}><View><Text selectable style={styles.kicker}>PORTABLE CONFIG</Text><Text selectable style={sharedStyles.sectionTitle}>Import and export</Text></View><Ionicons color={colors.accent} name="swap-vertical-outline" size={21} /></View>
            <Text selectable style={styles.description}>Paste a JSON array with {`{"name":"...","value":"..."}`} objects. Imported profiles are kept separately from built-in presets.</Text>
            <TextInput accessibilityLabel="User-agent JSON import" autoCapitalize="none" multiline onChangeText={setJsonText} placeholder={'[{"name": "QA bot", "value": "Mozilla/5.0 ..."}]'} placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.jsonInput]} value={jsonText} />
            <View style={styles.buttonRow}><Pressable accessibilityRole="button" onPress={() => void handlePasteJson()} style={styles.outlineButton}><Ionicons color={colors.accentSecondary} name="clipboard-outline" size={16} /><Text selectable style={styles.outlineText}>Paste JSON</Text></Pressable><Pressable accessibilityRole="button" onPress={handleImport} style={styles.outlineButton}><Ionicons color={colors.accentSecondary} name="download-outline" size={16} /><Text selectable style={styles.outlineText}>Import</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void handleExport()} style={styles.outlineButton}><Ionicons color={colors.accentSecondary} name="copy-outline" size={16} /><Text selectable style={styles.outlineText}>Export</Text></Pressable></View>
            {exportedJson ? <View style={styles.exportPreview}><Text selectable style={styles.exportLabel}>COPIED EXPORT</Text><Text selectable numberOfLines={7} style={styles.exportText}>{exportedJson}</Text></View> : null}
          </View>
          <View style={[sharedStyles.card, styles.card]}>
            <View style={styles.cardHeader}><View><Text selectable style={styles.kicker}>LOCAL SNAPSHOTS</Text><Text selectable style={sharedStyles.sectionTitle}>Backup and restore</Text></View><Ionicons color={colors.accent} name="archive-outline" size={21} /></View>
            <Text selectable style={styles.description}>Snapshots include every current preset and custom profile and remain on this device.</Text>
            <Pressable accessibilityRole="button" onPress={handleBackup} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="camera-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Create backup snapshot</Text></Pressable>
            {backups.length > 0 ? backups.map((backup) => <View key={backup.id} style={styles.backupRow}><View style={styles.settingCopy}><Text selectable style={styles.backupLabel}>{backup.label}</Text><Text selectable style={styles.backupMeta}>{formatDate(backup.timestamp)} · {backup.profiles.length} profiles</Text><Text selectable numberOfLines={1} style={styles.backupPath}>{backup.outputPath ?? "Output path follows current folder"}</Text></View><Pressable accessibilityRole="button" onPress={() => { restoreBackup(backup.id); showToast("Backup restored"); }} style={styles.restoreButton}><Text selectable style={styles.restoreText}>Restore</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Delete ${backup.label}`} onPress={() => { deleteBackup(backup.id); showToast("Backup deleted"); }} style={styles.deleteButton}><Ionicons color={colors.error} name="trash-outline" size={16} /></Pressable></View>) : <Text selectable style={styles.emptyText}>No snapshots yet. Create one before changing a profile set.</Text>}
          </View>
          {error ? <View style={styles.errorBanner}><Ionicons color={colors.error} name="warning-outline" size={17} /><Text selectable style={styles.errorText}>{error}</Text></View> : null}
        </ScrollView>
         <ToastBanner message={toast} />
         <ConfirmModal confirmLabel="Delete profile" destructive message={`Delete ${agentToDelete?.name ?? "this custom profile"}? This cannot be undone.`} onCancel={() => setAgentToDelete(null)} onConfirm={handleDelete} title="Delete custom profile" visible={agentToDelete !== null} />
       </View>
    </ScreenState>
  );
}

function AgentCard({ agent, selected, onCopy, onDelete, onEdit, onSelect }: { agent: UserAgentProfile; selected: boolean; onCopy: (agent: UserAgentProfile) => void; onDelete: (agent: UserAgentProfile) => void; onEdit: (agent: UserAgentProfile) => void; onSelect: (agent: UserAgentProfile) => void }) {
  return <View style={[styles.agentCard, selected && styles.agentRowSelected]}><View style={styles.agentTop}><View style={styles.settingCopy}><View style={styles.agentNameRow}><Text selectable style={styles.agentName}>{agent.name}</Text><UserAgentBadge category={agent.category} compact /></View><Text selectable style={styles.agentSource}>{agent.isPreset ? "BUILT-IN PRESET" : `${agent.addedVia.toUpperCase()} PROFILE`}</Text></View>{selected ? <View style={styles.activeMark}><Ionicons color={colors.success} name="checkmark-circle" size={16} /><Text selectable style={styles.activeText}>ACTIVE</Text></View> : null}</View><View style={styles.uaPreview}><Text selectable style={styles.agentValue}>{agent.value}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Copy ${agent.name} user-agent`} onPress={() => onCopy(agent)} style={styles.copyButton}><Ionicons color={colors.accentSecondary} name="copy-outline" size={16} /><Text selectable style={styles.copyText}>Copy</Text></Pressable></View><View style={styles.agentActions}><Pressable accessibilityRole="button" onPress={() => onSelect(agent)} style={[styles.selectButton, selected && styles.selectButtonActive]}><Ionicons color={selected ? colors.success : colors.accent} name={selected ? "checkmark-circle-outline" : "radio-button-on-outline"} size={16} /><Text selectable style={[styles.selectText, selected && styles.selectTextActive]}>{selected ? "Active" : "Select"}</Text></Pressable>{!agent.isPreset ? <><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${agent.name}`} onPress={() => onEdit(agent)} style={styles.iconAction}><Ionicons color={colors.accentSecondary} name="create-outline" size={17} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Delete ${agent.name}`} onPress={() => onDelete(agent)} style={styles.iconAction}><Ionicons color={colors.error} name="trash-outline" size={17} /></Pressable></> : null}</View></View>;
}

const styles = StyleSheet.create({
  content: { ...sharedStyles.content, paddingBottom: 42 },
  backRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  backButton: { alignItems: "center", flexDirection: "row", gap: 3, minHeight: 44 },
  backText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  routeLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  agentCount: { alignItems: "center", backgroundColor: colors.darkAccent, borderColor: colors.borderBright, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 38, paddingHorizontal: 12 },
  agentCountValue: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 16 },
  agentCountLabel: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  card: { gap: 13, padding: 16 },
  cardHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.2 },
  searchWrap: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 46, paddingHorizontal: 11 },
  searchInput: { color: colors.text, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, minWidth: 0 },
  categoryScroll: { flexGrow: 0 },
  categoryRow: { gap: 7 },
  categoryChip: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 36, paddingHorizontal: 10 },
  categoryChipText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  resultRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  resultText: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10 },
  clearButton: { minHeight: 36, justifyContent: "center", paddingHorizontal: 5 },
  clearText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  agentList: { gap: 9 },
  agentCard: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 12, borderWidth: 1, gap: 10, padding: 12 },
  agentRowSelected: { backgroundColor: colors.darkAccent, borderColor: colors.accentSecondary },
  settingCopy: { flex: 1, minWidth: 0 },
  agentTop: { alignItems: "flex-start", flexDirection: "row", gap: 9 },
  agentNameRow: { alignItems: "flex-start", flexDirection: "row", flexWrap: "wrap", gap: 7 },
  agentName: { color: colors.text, flexShrink: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  agentValue: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, lineHeight: 15 },
  agentSource: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 8, letterSpacing: 0.5 },
  activeMark: { alignItems: "center", flexDirection: "row", gap: 4, paddingTop: 2 },
  activeText: { color: colors.success, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 8 },
  uaPreview: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 9, borderWidth: 1, gap: 8, padding: 10 },
  copyButton: { alignItems: "center", alignSelf: "flex-start", borderColor: colors.borderBright, borderRadius: 7, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 34, paddingHorizontal: 9 },
  copyText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  agentActions: { alignItems: "center", flexDirection: "row", gap: 8 },
  selectButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 8, borderWidth: 1, flex: 1, flexDirection: "row", gap: 6, justifyContent: "center", minHeight: 42, paddingHorizontal: 10 },
  selectButtonActive: { backgroundColor: `${colors.success}14`, borderColor: colors.success },
  selectText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  selectTextActive: { color: colors.success },
  iconAction: { alignItems: "center", borderColor: colors.border, borderRadius: 8, borderWidth: 1, height: 42, justifyContent: "center", width: 42 },
  emptyAgents: { alignItems: "center", gap: 7, paddingVertical: 28 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14 },
  editorActions: { flexDirection: "row", gap: 8 },
  editorPrimary: { flex: 1 },
  cancelButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 9, borderWidth: 1, justifyContent: "center", minHeight: 48, paddingHorizontal: 14 },
  description: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18 },
  jsonInput: { minHeight: 100, paddingTop: 13, textAlignVertical: "top" },
  buttonRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  outlineButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 43, paddingHorizontal: 11 },
  outlineText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  exportPreview: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, gap: 7, padding: 11 },
  exportLabel: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9, letterSpacing: 1 },
  exportText: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, lineHeight: 15 },
  backupRow: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 56, paddingHorizontal: 10 },
  backupLabel: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  backupMeta: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, marginTop: 3 },
  backupPath: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 9, marginTop: 3 },
  restoreButton: { borderColor: colors.borderBright, borderRadius: 8, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 8 },
  restoreText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  deleteButton: { alignItems: "center", height: 38, justifyContent: "center", width: 34 },
  emptyText: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  errorBanner: { alignItems: "center", backgroundColor: "#351A2A", borderColor: colors.error, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 12 },
  errorText: { color: "#FDA4AF", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, lineHeight: 17 },
});
