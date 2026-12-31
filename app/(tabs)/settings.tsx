import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { Children, isValidElement, useCallback, useState } from "react";
import { LayoutAnimation, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AppHeader } from "@/components/AppHeader";
import { AdBlockerModal } from "@/components/AdBlockerModal";
import { BookmarksModal } from "@/components/BookmarksModal";
import { SpeedPresetChips } from "@/components/SpeedPresetChips";
import { Chip } from "@/components/Chip";
import { ClearanceCookiesModal } from "@/components/ClearanceCookiesModal";
import { ConfirmModal } from "@/components/ConfirmModal";
import { DeepParserControl } from "@/components/DeepParserControl";
import { ExclusionsModal } from "@/components/ExclusionsModal";
import { IosFilesNotice } from "@/components/IosFilesNotice";
import { RatioBuilderModal } from "@/components/RatioBuilderModal";
import { ScreenState } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { ToggleRow } from "@/components/ToggleRow";
import { UserAgentBadge } from "@/components/UserAgentBadge";
import { colors, ratioPresets, sharedStyles } from "@/constants/theme";
import { formatCustomHeaders, parseCustomHeaders } from "@/lib/session";
import { formatRatio } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type { CustomRatioProfile, UserAgentProfile } from "@/store/types";

const delays = [0, 250, 500, 1000];

type SectionId = "engine" | "identity" | "filters" | "storage" | "bookmarks" | "about";
const sectionIds: SectionId[] = ["engine", "identity", "filters", "storage", "bookmarks", "about"];

export default function SettingsScreen() {
  const settings = useAppStore((state) => state.settings);
  const agents = useAppStore((state) => state.userAgents);
  const sessions = useAppStore((state) => state.sessions);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const setConcurrency = useAppStore((state) => state.setConcurrency);
  const setRequestDelayMs = useAppStore((state) => state.setRequestDelayMs);
  const saveCustomRatio = useAppStore((state) => state.saveCustomRatio);
  const removeCustomRatio = useAppStore((state) => state.removeCustomRatio);
  const clearSessions = useAppStore((state) => state.clearSessions);
  const resetSettings = useAppStore((state) => state.resetSettings);
  const setSessionCookies = useAppStore((state) => state.setSessionCookies);
  const clearSessionCookies = useAppStore((state) => state.clearSessionCookies);
  const setCustomHeaders = useAppStore((state) => state.setCustomHeaders);
  const bookmarks = useAppStore((state) => state.bookmarks);
  const clearBookmarks = useAppStore((state) => state.clearBookmarks);
  const exclusions = useAppStore((state) => state.exclusions);
  const addExclusion = useAppStore((state) => state.addExclusion);
  const removeExclusion = useAppStore((state) => state.removeExclusion);
  const clearExclusions = useAppStore((state) => state.clearExclusions);
  const isShieldActive = useAppStore((state) => state.isShieldActive);
  const filterStats = useAppStore((state) => state.stats);
  const activeAgent = agents.find((agent) => agent.id === settings.activeUserAgentId);
  const [builderVisible, setBuilderVisible] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [agentPickerVisible, setAgentPickerVisible] = useState(false);
  const [adBlockerVisible, setAdBlockerVisible] = useState(false);
  const [minWidth, setMinWidth] = useState(String(settings.minImageWidth));
  const [minHeight, setMinHeight] = useState(String(settings.minImageHeight));
  const [outputFolder, setOutputFolder] = useState(settings.outputFolder);
  const [keywordText, setKeywordText] = useState(settings.targetKeywords.join(", "));
  const [customHeadersText, setCustomHeadersText] = useState(() => formatCustomHeaders(settings.customHeaders));
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [bookmarksVisible, setBookmarksVisible] = useState(false);
  const [bookmarkPanel, setBookmarkPanel] = useState<"manage" | "import" | "export">("manage");
  const [confirmBookmarksClear, setConfirmBookmarksClear] = useState(false);
  const [exclusionsVisible, setExclusionsVisible] = useState(false);
  const clearanceCookies = useAppStore((state) => state.clearanceCookies);
  const [clearanceVisible, setClearanceVisible] = useState(false);
  const [clearanceDomain, setClearanceDomain] = useState("");
  const [open, setOpen] = useState<Record<SectionId, boolean>>({ engine: true, identity: false, filters: false, storage: false, bookmarks: false, about: false });
  const allOpen = sectionIds.every((id) => open[id]);
  const toggleSection = useCallback((id: SectionId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);
  const toggleAll = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((prev) => {
      const next = !sectionIds.every((id) => prev[id]);
      return { engine: next, identity: next, filters: next, storage: next, bookmarks: next, about: next };
    });
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);
  const handleSaveRatio = useCallback((ratio: CustomRatioProfile) => {
    saveCustomRatio(ratio);
    setBuilderVisible(false);
    showToast(`Saved ${ratio.label}`);
  }, [saveCustomRatio, showToast]);
  const chooseRatio = useCallback((value: string) => updateSettings({ imageRatioFilter: value }), [updateSettings]);
  const updateMinWidth = useCallback((value: string) => {
    setMinWidth(value);
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) updateSettings({ minImageWidth: parsed });
  }, [updateSettings]);
  const updateMinHeight = useCallback((value: string) => {
    setMinHeight(value);
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) updateSettings({ minImageHeight: parsed });
  }, [updateSettings]);
  const handleClear = useCallback(() => {
    clearSessions();
    setConfirmClear(false);
    showToast("Indexed sites cleared");
  }, [clearSessions, showToast]);
  const handleReset = useCallback(() => {
    resetSettings();
    setMinWidth("50");
    setMinHeight("50");
    setOutputFolder("/Downloads/WebcrawlerPro/");
    setKeywordText("");
    setCustomHeadersText("");
    setSessionMessage(null);
    setConfirmReset(false);
    showToast("Crawler defaults restored");
  }, [resetSettings, showToast]);
  const handleSaveOutputFolder = useCallback(() => {
    const normalized = outputFolder.trim();
    if (!normalized) {
      showToast("Output folder cannot be empty");
      return;
    }
    updateSettings({ outputFolder: normalized.endsWith("/") ? normalized : `${normalized}/` });
    showToast("Output folder updated");
  }, [outputFolder, showToast, updateSettings]);
  const handleKeywords = useCallback((value: string) => {
    setKeywordText(value);
    updateSettings({ targetKeywords: value.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean).filter((item, index, all) => all.indexOf(item) === index) });
  }, [updateSettings]);
  const handleCustomHeaders = useCallback((value: string) => {
    setCustomHeadersText(value);
    const parsed = parseCustomHeaders(value);
    if (parsed.invalidLines.length > 0) {
      setSessionMessage(`Fix invalid header line${parsed.invalidLines.length === 1 ? "" : "s"}: ${parsed.invalidLines.join(", ")}`);
      return;
    }
    setSessionMessage(null);
    setCustomHeaders(parsed.headers);
  }, [setCustomHeaders]);
  const handleClearSession = useCallback(() => {
    clearSessionCookies();
    setCustomHeaders({});
    setCustomHeadersText("");
    setSessionMessage(null);
    showToast("Session cookies and custom headers cleared");
  }, [clearSessionCookies, setCustomHeaders, showToast]);
  const handleQuickAgentSelect = useCallback((agent: UserAgentProfile) => {
    updateSettings({ activeUserAgentId: agent.id });
    setAgentPickerVisible(false);
    showToast(`${agent.name} selected`);
  }, [showToast, updateSettings]);
  const openAgentManager = useCallback(() => {
    setAgentPickerVisible(false);
    router.push("/user-agent-modal");
  }, []);
  const toggleDeepFileParser = useCallback(() => {
    updateSettings({ deepFileParserEnabled: !settings.deepFileParserEnabled });
  }, [settings.deepFileParserEnabled, updateSettings]);
  const openBookmarks = useCallback((panel: "manage" | "import" | "export") => {
    setBookmarkPanel(panel);
    setBookmarksVisible(true);
  }, []);
  const handleClearBookmarks = useCallback(() => {
    clearBookmarks();
    setConfirmBookmarksClear(false);
    showToast("All bookmarks cleared");
  }, [clearBookmarks, showToast]);
  const handleCrawlBookmark = useCallback((url: string) => {
    setBookmarksVisible(false);
    router.push({ pathname: "/(tabs)", params: { targetUrl: url } });
  }, []);

  const sessionActive = Boolean(settings.sessionCookies) || Object.keys(settings.customHeaders ?? {}).length > 0;
  const appVersion = Constants.expoConfig?.version ?? "1.1.0";

  return (
    <ScreenState>
      <View style={sharedStyles.screen}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AppHeader icon="settings" subtitle="Tune how the crawler finds and saves things." tint={colors.indigo} title="Settings" badge={<Pressable accessibilityLabel={allOpen ? "Collapse all categories" : "Expand all categories"} accessibilityRole="button" onPress={toggleAll} style={styles.expandAll}><Ionicons color={colors.accent} name={allOpen ? "contract-outline" : "expand-outline"} size={16} /><Text style={styles.expandAllText}>{allOpen ? "Collapse" : "Expand"}</Text></Pressable>} />

          <Accordion color={colors.accent} expanded={open.engine} icon="rocket" onToggle={() => toggleSection("engine")} summary={`Depth ${settings.maxDepth} • ${settings.crawlMode === "mirror" ? "Mirror" : "Extractor"}`} title="Crawler & Engine">
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.accent} icon="git-network" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Crawl depth</Text><Text style={styles.settingDescription}>Level 1 is the first page only.</Text></View><Text style={styles.valuePill}>{settings.maxDepth}</Text></View>
              <DepthScale value={settings.maxDepth} onChange={(value) => updateSettings({ maxDepth: value })} />
            </View>
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.warning} icon="speedometer" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Speed preset</Text><Text style={styles.settingDescription}>Parallel workers and delay in one tap.</Text></View></View>
              <SpeedPresetChips />
              <View style={styles.settingRow}><IconSquare color={colors.warning} icon="layers" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Concurrency</Text><Text style={styles.settingDescription}>Pages fetched in parallel (1-8).</Text></View><Text style={styles.valuePill}>{settings.concurrency}x</Text></View>
              <View style={styles.delayRow}>{[1, 2, 3, 4, 5, 6, 7, 8].map((count) => <Chip color={colors.warning} compact key={count} label={`${count}`} onPress={() => setConcurrency(count)} selected={settings.concurrency === count} />)}</View>
            </View>
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.warning} icon="timer" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Request delay</Text><Text style={styles.settingDescription}>Be gentle with the websites you visit.</Text></View><Text style={styles.valuePill}>{settings.requestDelayMs}ms</Text></View>
              <View style={styles.delayRow}>{delays.map((delay) => <Chip color={colors.warning} compact key={delay} label={`${delay}ms`} onPress={() => setRequestDelayMs(delay)} selected={settings.requestDelayMs === delay} />)}</View>
            </View>
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.violet} icon="copy" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Crawl mode</Text></View></View>
              <View style={styles.delayRow}><Chip compact icon="scan-outline" label="File Extractor" onPress={() => updateSettings({ crawlMode: "extractor" })} selected={settings.crawlMode === "extractor"} /><Chip compact icon="copy-outline" label="Website Mirror" onPress={() => updateSettings({ crawlMode: "mirror" })} selected={settings.crawlMode === "mirror"} /></View>
            </View>
            <View style={styles.block}><DeepParserControl enabled={settings.deepFileParserEnabled} onToggle={toggleDeepFileParser} /></View>
            <View style={styles.block}><ToggleRow color={colors.accent} description="Only index the website you entered" icon="lock-closed" onChange={(value) => updateSettings({ stayOnSeedDomain: value })} title="Seed Domain Only" value={settings.stayOnSeedDomain} /></View>
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.cyan} icon="key" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Keywords</Text><Text style={styles.settingDescription}>Highlight links that match these words.</Text></View></View>
              <TextInput accessibilityLabel="Target keywords" autoCapitalize="none" onChangeText={handleKeywords} placeholder="invoice, manual, report, logo" placeholderTextColor={colors.muted} style={sharedStyles.input} value={keywordText} />
              <ToggleRow color={colors.cyan} description="Hide links that do not match" icon="funnel" onChange={(value) => updateSettings({ matchKeywordsOnly: value })} title="Match keywords only" value={settings.matchKeywordsOnly} />
            </View>
          </Accordion>

          <Accordion color={colors.violet} expanded={open.filters} icon="funnel" onToggle={() => toggleSection("filters")} summary={`${exclusions.length} Excluded • ${settings.imageRatioFilter}`} title="Filters, Ratios & Exclusions">
            <NavRow color={colors.error} icon="shield" onPress={() => setExclusionsVisible(true)} subtitle="URLs, domains and wildcard paths" title={`Exclusions (${exclusions.length})`} />
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.violet} icon="crop" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Default shape</Text><Text style={styles.settingDescription}>Which image proportions to keep.</Text></View></View>
              <ScrollView horizontal contentContainerStyle={styles.chipRow} showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
                {ratioPresets.map((ratio) => <Chip color={colors.violet} compact key={ratio.value} label={ratio.shortLabel} onPress={() => chooseRatio(ratio.value)} selected={settings.imageRatioFilter === ratio.value} />)}
                <Chip color={colors.pink} compact icon="create-outline" label="Custom" onPress={() => setBuilderVisible(true)} selected={settings.imageRatioFilter === "Custom"} />
              </ScrollView>
              <View style={styles.customRatioCard}>
                <View style={styles.settingCopy}><Text style={styles.settingDescription}>Custom ratio</Text><Text style={styles.customRatioTitle}>{settings.customRatio.width}:{settings.customRatio.height} <Text style={styles.customRatioSub}>({formatRatio(settings.customRatio.width, settings.customRatio.height)}, ±{settings.customRatio.tolerancePct}%)</Text></Text></View>
                <Pressable accessibilityRole="button" onPress={() => setBuilderVisible(true)} style={styles.editButton}><Ionicons color={colors.accent} name="create" size={16} /><Text style={styles.editButtonText}>Edit</Text></Pressable>
              </View>
            </View>
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.pink} icon="resize" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Minimum size</Text><Text style={styles.settingDescription}>Tiny icons and tracking pixels are ignored.</Text></View></View>
              <View style={styles.dimensionRow}><View style={styles.dimensionField}><Text style={styles.dimensionLabel}>Width (px)</Text><TextInput accessibilityLabel="Minimum image width" keyboardType="number-pad" onChangeText={updateMinWidth} style={sharedStyles.input} value={minWidth} /></View><Text style={styles.dimensionTimes}>×</Text><View style={styles.dimensionField}><Text style={styles.dimensionLabel}>Height (px)</Text><TextInput accessibilityLabel="Minimum image height" keyboardType="number-pad" onChangeText={updateMinHeight} style={sharedStyles.input} value={minHeight} /></View></View>
            </View>
            {settings.savedCustomRatios.length > 0 ? <View style={styles.block}><Text style={styles.groupSubTitle}>Saved ratios</Text>{settings.savedCustomRatios.map((ratio) => <SavedRatio key={ratio.id} ratio={ratio} active={settings.imageRatioFilter === "Custom" && settings.customRatio.id === ratio.id} onSelect={() => { updateSettings({ customRatio: ratio, imageRatioFilter: "Custom" }); showToast(`Using ${ratio.label}`); }} onRemove={() => removeCustomRatio(ratio.id)} />)}</View> : null}
          </Accordion>

          <Accordion color={colors.warning} expanded={open.storage} icon="folder-open" onToggle={() => toggleSection("storage")} summary={`${settings.outputFolder} • ${sessions.length} saved`} title="Storage & iOS Files">
            <View style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.cyan} icon="folder-open" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Save folder</Text><Text style={styles.settingDescription}>Where downloads are saved in the app.</Text></View></View>
              <View style={styles.outputRow}><TextInput accessibilityLabel="Output folder" autoCapitalize="none" onChangeText={setOutputFolder} placeholder="/Downloads/WebcrawlerPro/" placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.outputInput]} value={outputFolder} /><Pressable accessibilityLabel="Save folder" accessibilityRole="button" onPress={handleSaveOutputFolder} style={styles.saveSmall}><Ionicons color="#FFFFFF" name="checkmark" size={22} /></Pressable></View>
              <IosFilesNotice />
            </View>
            <NavRow color={colors.cyan} icon="cloud-download" onPress={() => router.push("/download-manager")} title="Download Manager" />
            <NavRow color={colors.error} destructive disabled={sessions.length === 0} icon="trash" onPress={() => setConfirmClear(true)} subtitle={`${sessions.length} saved crawl${sessions.length === 1 ? "" : "s"}`} title="Clear crawl history" />
          </Accordion>

          <View style={styles.clearanceCard}>
            <View style={styles.settingRow}>
              <IconSquare color={colors.orange} icon="shield-checkmark" />
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Anti-Bot & Clearance Cookies</Text>
                <Text style={styles.helper}>{clearanceCookies.length === 0 ? "No clearance cookies saved" : `${clearanceCookies.length} active clearance cookie${clearanceCookies.length === 1 ? "" : "s"}`}</Text>
              </View>
            </View>
            {clearanceCookies.slice(0, 3).map((entry) => (
              <Pressable accessibilityLabel={`Edit clearance cookies for ${entry.domain}`} accessibilityRole="button" key={entry.id} onPress={() => { setClearanceDomain(entry.domain); setClearanceVisible(true); }} style={styles.clearanceEntry}>
                <Ionicons color={colors.success} name="checkmark-circle" size={16} />
                <Text numberOfLines={1} style={styles.clearanceEntryText}>{entry.domain === "*" ? "All sites (*)" : entry.domain}</Text>
                <Ionicons color={colors.muted} name="create-outline" size={16} />
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" onPress={() => { setClearanceDomain(""); setClearanceVisible(true); }} style={styles.clearanceButton}>
              <Ionicons color="#FFFFFF" name="shield-checkmark" size={17} />
              <Text style={styles.clearanceButtonText}>Manage Clearance Cookies</Text>
            </Pressable>
          </View>

          <Accordion color={colors.indigo} expanded={open.identity} icon="finger-print" onToggle={() => toggleSection("identity")} summary={`${agents.length} Agents • ${activeAgent?.name ?? "None"}${sessionActive ? " • Session" : ""}`} title="Identity & Network">
            <Pressable accessibilityLabel="Quick switch active user agent" accessibilityRole="button" onPress={() => setAgentPickerVisible(true)} style={styles.block}>
              <View style={styles.settingRow}><IconSquare color={colors.indigo} icon="finger-print" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Browser identity</Text><View style={styles.agentNameLine}><Text numberOfLines={1} style={styles.agentActiveName}>{activeAgent?.name ?? "Not selected"}</Text>{activeAgent ? <UserAgentBadge category={activeAgent.category} compact /> : null}</View></View><Ionicons color={colors.muted} name="chevron-down" size={18} /></View>
              <Text style={styles.helper}>The installed app sends this header. Browser previews use the browser&apos;s own identity.</Text>
            </Pressable>
            <NavRow color={colors.indigo} icon="people" onPress={() => router.push("/user-agent-modal")} title="User-Agent Manager" />
            <View style={styles.block}>
              <Text style={styles.settingDescription}>Saved cookies and headers are sent with native crawler requests. Paste the full Cookie string when a site asks you to prove you are a person.</Text>
              <Text style={styles.groupSubTitle}>Cookie header</Text>
              <TextInput accessibilityLabel="Active session cookies" autoCapitalize="none" autoCorrect={false} multiline onChangeText={setSessionCookies} placeholder="cf_clearance=...; csrftoken=..." placeholderTextColor={colors.muted} style={styles.sessionInput} textAlignVertical="top" value={settings.sessionCookies ?? ""} />
              <Text style={styles.groupSubTitle}>Custom headers</Text>
              <TextInput accessibilityLabel="Custom session headers" autoCapitalize="none" autoCorrect={false} multiline onChangeText={handleCustomHeaders} placeholder={"Authorization: Bearer ...\nX-CSRF-Token: ..."} placeholderTextColor={colors.muted} style={styles.sessionInput} textAlignVertical="top" value={customHeadersText} />
              <Text style={styles.helper}>One header per line.</Text>
              {sessionMessage ? <View style={styles.sessionMessage}><Ionicons color={colors.warning} name="information-circle" size={17} /><Text style={styles.sessionMessageText}>{sessionMessage}</Text></View> : null}
            </View>
            <NavRow color={colors.error} destructive disabled={!sessionActive} icon="trash" onPress={handleClearSession} title="Clear active session" />
            <NavRow color={isShieldActive ? colors.success : colors.muted} icon="shield-checkmark" onPress={() => setAdBlockerVisible(true)} subtitle={`${isShieldActive ? "Active" : "Paused"} · ${filterStats.totalBlocked} blocked`} title="Ad & Tracker Shield" />
          </Accordion>

          <Accordion color={colors.success} expanded={open.bookmarks} icon="bookmarks" onToggle={() => toggleSection("bookmarks")} summary={`${bookmarks.length} saved`} title="Bookmarks & Backups">
            <NavRow color={colors.warning} icon="bookmarks" onPress={() => openBookmarks("manage")} subtitle={`${bookmarks.length} saved`} title="Bookmarks Manager" />
            <NavRow color={colors.accent} icon="download" onPress={() => openBookmarks("import")} subtitle="Chrome · Safari · Firefox" title="Import from Browser" />
            <NavRow color={colors.success} disabled={bookmarks.length === 0} icon="share" onPress={() => openBookmarks("export")} subtitle="HTML / JSON" title="Export Bookmarks" />
            <NavRow color={colors.error} destructive disabled={bookmarks.length === 0} icon="trash" onPress={() => setConfirmBookmarksClear(true)} title="Clear All Bookmarks" />
          </Accordion>

          <Accordion color={colors.muted} expanded={open.about} icon="information-circle" onToggle={() => toggleSection("about")} summary={`Webcrawler Pro v${appVersion}`} title="Diagnostics & About">
            <View style={styles.navRow}><IconSquare color={colors.muted} icon="information-circle" /><View style={styles.settingCopy}><Text style={styles.settingTitle}>Version</Text><Text style={styles.settingDescription}>Webcrawler Pro v{appVersion}</Text></View></View>
            <NavRow color={colors.orange} icon="refresh" onPress={() => setConfirmReset(true)} subtitle="Depth, delay, ratio and size" title="Reset crawler defaults" />
          </Accordion>
        </ScrollView>
        <RatioBuilderModal key={`${builderVisible}-${settings.customRatio.id}-${settings.customRatio.width}-${settings.customRatio.height}`} initialRatio={settings.customRatio} onClose={() => setBuilderVisible(false)} onSave={handleSaveRatio} visible={builderVisible} />
        <ConfirmModal confirmLabel="Clear indexed sites" destructive message="Delete every stored crawl session and its link index from this device?" onCancel={() => setConfirmClear(false)} onConfirm={handleClear} title="Clear indexed sites" visible={confirmClear} />
        <ConfirmModal confirmLabel="Reset defaults" message="Restore the default depth, request delay, ratio, and dimension filters?" onCancel={() => setConfirmReset(false)} onConfirm={handleReset} title="Reset crawler defaults" visible={confirmReset} />
        <UserAgentPickerModal agents={agents} activeAgentId={settings.activeUserAgentId} onClose={() => setAgentPickerVisible(false)} onOpenManager={openAgentManager} onSelect={handleQuickAgentSelect} visible={agentPickerVisible} />
        <ClearanceCookiesModal key={`${clearanceVisible}-${clearanceDomain}`} initialDomain={clearanceDomain} onClose={() => setClearanceVisible(false)} visible={clearanceVisible} />
        <AdBlockerModal onClose={() => setAdBlockerVisible(false)} visible={adBlockerVisible} />
        <BookmarksModal key={`${bookmarksVisible}-${bookmarkPanel}`} initialPanel={bookmarkPanel} onClose={() => setBookmarksVisible(false)} onCrawlTarget={handleCrawlBookmark} visible={bookmarksVisible} />
        <ExclusionsModal onAdd={addExclusion} onClear={clearExclusions} onClose={() => setExclusionsVisible(false)} onRemove={removeExclusion} rules={exclusions} visible={exclusionsVisible} />
        <ConfirmModal confirmLabel="Clear bookmarks" destructive message="Delete every saved bookmark and imported folder from this device? This cannot be undone." onCancel={() => setConfirmBookmarksClear(false)} onConfirm={handleClearBookmarks} title="Clear all bookmarks" visible={confirmBookmarksClear} />
        <ToastBanner message={toast} />
      </View>
    </ScreenState>
  );
}

function UserAgentPickerModal({ agents, activeAgentId, onClose, onOpenManager, onSelect, visible }: { agents: UserAgentProfile[]; activeAgentId: string; onClose: () => void; onOpenManager: () => void; onSelect: (agent: UserAgentProfile) => void; visible: boolean }) {
  return <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}><View style={styles.pickerRoot}><Pressable accessibilityRole="button" accessibilityLabel="Close user-agent picker" onPress={onClose} style={styles.pickerBackdrop} /><View style={styles.pickerPanel}><View style={styles.pickerHeader}><View><Text selectable style={styles.kicker}>QUICK SWITCH</Text><Text selectable style={styles.pickerTitle}>Request identity</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close user-agent picker" onPress={onClose} style={styles.pickerClose}><Ionicons color={colors.textSecondary} name="close" size={20} /></Pressable></View><Text selectable style={styles.pickerDescription}>Choose the profile used for the next crawl or open the full library.</Text><ScrollView contentContainerStyle={styles.pickerList} showsVerticalScrollIndicator={false}>{agents.map((agent) => <Pressable accessibilityRole="radio" accessibilityState={{ selected: agent.id === activeAgentId }} key={agent.id} onPress={() => onSelect(agent)} style={[styles.pickerAgent, agent.id === activeAgentId && styles.pickerAgentActive]}><View style={styles.settingCopy}><View style={styles.agentNameLine}><Text selectable style={styles.pickerAgentName}>{agent.name}</Text><UserAgentBadge category={agent.category} compact /></View><Text selectable numberOfLines={1} style={styles.pickerAgentValue}>{agent.value}</Text></View><Ionicons color={agent.id === activeAgentId ? colors.success : colors.muted} name={agent.id === activeAgentId ? "checkmark-circle" : "radio-button-off"} size={19} /></Pressable>)}</ScrollView><Pressable accessibilityRole="button" onPress={onOpenManager} style={styles.managerButton}><Ionicons color={colors.accent} name="library-outline" size={18} /><Text selectable style={styles.managerButtonText}>Open full User-Agent Manager</Text><Ionicons color={colors.muted} name="chevron-forward" size={17} /></Pressable></View></View></Modal>;
}

function Accordion({ title, summary, icon, color, expanded, onToggle, children }: { title: string; summary: string; icon: ComponentProps<typeof Ionicons>["name"]; color: string; expanded: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <View style={[sharedStyles.card, styles.groupCard]}>
      <Pressable accessibilityLabel={`${title}, ${expanded ? "expanded" : "collapsed"}`} accessibilityRole="button" accessibilityState={{ expanded }} onPress={onToggle} style={styles.accordionHeader}>
        <View style={[styles.accordionBadge, { backgroundColor: `${color}26` }]}><Ionicons color={color} name={icon} size={20} /></View>
        <View style={styles.settingCopy}><Text numberOfLines={1} style={styles.settingTitle}>{title}</Text><Text numberOfLines={1} style={styles.settingDescription}>{summary}</Text></View>
        <Ionicons color={colors.muted} name={expanded ? "chevron-up" : "chevron-down"} size={20} />
      </Pressable>
      {expanded ? <View style={styles.accordionBody}><View style={styles.rowDivider} />{Children.toArray(children).map((child, index) => <View key={isValidElement(child) && child.key ? String(child.key) : index}>{index > 0 ? <View style={styles.rowDivider} /> : null}{child}</View>)}</View> : null}
    </View>
  );
}

function IconSquare({ icon, color }: { icon: ComponentProps<typeof Ionicons>["name"]; color: string }) {
  return <View style={[styles.iconSquare, { backgroundColor: color }]}><Ionicons color="#FFFFFF" name={icon} size={17} /></View>;
}

function NavRow({ icon, color, title, subtitle, onPress, disabled = false, destructive = false }: { icon: ComponentProps<typeof Ionicons>["name"]; color: string; title: string; subtitle?: string; onPress: () => void; disabled?: boolean; destructive?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.navRow, disabled && styles.disabled]}>
      <IconSquare color={color} icon={icon} />
      <View style={styles.settingCopy}><Text style={[styles.settingTitle, destructive && { color: colors.error }]}>{title}</Text>{subtitle ? <Text style={styles.settingDescription}>{subtitle}</Text> : null}</View>
      <Ionicons color={colors.muted} name="chevron-forward" size={17} />
    </Pressable>
  );
}

function DepthScale({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <View style={styles.depthScale}>{Array.from({ length: 10 }, (_, index) => { const level = index + 1; return <Pressable accessibilityLabel={`Set max depth to ${level}`} accessibilityRole="button" key={level} onPress={() => onChange(level)} style={[styles.depthPoint, level <= value && styles.depthPointActive, level === value && styles.depthPointCurrent]}><Text style={[styles.depthPointLabel, level <= value && styles.depthPointLabelActive]}>{level}</Text></Pressable>; })}</View>;
}

function SavedRatio({ ratio, active, onSelect, onRemove }: { ratio: CustomRatioProfile; active: boolean; onSelect: () => void; onRemove: () => void }) {
  return <View style={styles.savedRatioRow}><Pressable accessibilityRole="button" onPress={onSelect} style={styles.savedRatioSelect}><Ionicons color={active ? colors.accent : colors.muted} name={active ? "radio-button-on" : "radio-button-off"} size={18} /><Text numberOfLines={1} style={styles.savedRatioLabel}>{ratio.label}</Text><Text style={styles.savedRatioTolerance}>±{ratio.tolerancePct}%</Text></Pressable><Pressable accessibilityLabel={`Remove ${ratio.label}`} accessibilityRole="button" onPress={onRemove} style={styles.removeRatio}><Ionicons color={colors.error} name="trash" size={16} /></Pressable></View>;
}

const styles = StyleSheet.create({
  clearanceCard: { backgroundColor: colors.surface, borderColor: `${colors.orange}55`, borderRadius: 18, borderWidth: 1, gap: 10, padding: 14 },
  clearanceEntry: { alignItems: "center", backgroundColor: colors.darkAccent, borderRadius: 12, flexDirection: "row", gap: 8, minHeight: 44, paddingHorizontal: 12 },
  clearanceEntryText: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  clearanceButton: { alignItems: "center", backgroundColor: colors.orange, borderRadius: 12, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  clearanceButtonText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  content: { ...sharedStyles.content, gap: 20, paddingBottom: 42 },
  accordionHeader: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 64, padding: 14 },
  accordionBadge: { alignItems: "center", borderRadius: 12, height: 40, justifyContent: "center", width: 40 },
  accordionBody: { alignSelf: "stretch" },
  expandAll: { alignItems: "center", backgroundColor: `${colors.accent}1A`, borderRadius: 999, flexDirection: "row", gap: 4, minHeight: 44, paddingHorizontal: 12 },
  expandAllText: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  groupSubTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  groupCard: { overflow: "hidden" },
  rowDivider: { backgroundColor: colors.border, height: 1, marginLeft: 0 },
  block: { gap: 12, padding: 14 },
  navRow: { alignItems: "center", flexDirection: "row", gap: 12, minHeight: 56, padding: 14 },
  iconSquare: { alignItems: "center", borderRadius: 9, height: 32, justifyContent: "center", width: 32 },
  settingRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  settingCopy: { flex: 1, minWidth: 0 },
  settingTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 15 },
  settingDescription: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 17 },
  valuePill: { backgroundColor: `${colors.accent}26`, borderRadius: 999, color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14, minWidth: 44, overflow: "hidden", paddingHorizontal: 10, paddingVertical: 6, textAlign: "center" },
  depthScale: { flexDirection: "row", gap: 4 },
  depthPoint: { alignItems: "center", backgroundColor: colors.input, borderRadius: 10, flex: 1, height: 44, justifyContent: "center" },
  depthPointActive: { backgroundColor: `${colors.accent}40` },
  depthPointCurrent: { backgroundColor: colors.accent },
  depthPointLabel: { color: colors.muted, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  depthPointLabelActive: { color: "#FFFFFF" },
  delayRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  horizontalScroll: { flexGrow: 0 },
  chipRow: { gap: 8 },
  customRatioCard: { alignItems: "center", backgroundColor: colors.input, borderRadius: 14, flexDirection: "row", gap: 10, padding: 12 },
  customRatioTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18, marginTop: 2 },
  customRatioSub: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  editButton: { alignItems: "center", backgroundColor: `${colors.accent}26`, borderRadius: 12, flexDirection: "row", gap: 5, minHeight: 44, paddingHorizontal: 12 },
  editButtonText: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  dimensionRow: { alignItems: "flex-end", flexDirection: "row", gap: 10 },
  dimensionField: { flex: 1, gap: 6 },
  dimensionLabel: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  dimensionTimes: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 17, paddingBottom: 14 },
  helper: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 17 },
  sessionInput: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 12, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, lineHeight: 18, minHeight: 78, padding: 12 },
  sessionMessage: { alignItems: "flex-start", backgroundColor: `${colors.warning}1A`, borderColor: `${colors.warning}55`, borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  sessionMessageText: { color: "#FCD98B", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, lineHeight: 16 },
  savedRatioRow: { alignItems: "center", backgroundColor: colors.input, borderRadius: 12, flexDirection: "row", minHeight: 48 },
  savedRatioSelect: { alignItems: "center", flex: 1, flexDirection: "row", gap: 8, minHeight: 46, minWidth: 0, paddingHorizontal: 11 },
  savedRatioLabel: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  savedRatioTolerance: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
  removeRatio: { alignItems: "center", height: 46, justifyContent: "center", width: 44 },
  agentNameLine: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 7 },
  agentActiveName: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, flexShrink: 1 },
  outputRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  outputInput: { flex: 1, minWidth: 0 },
  saveSmall: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 12, height: 48, justifyContent: "center", width: 48 },
  disabled: { opacity: 0.4 },
  managerButton: { alignItems: "center", backgroundColor: colors.input, borderRadius: 12, flexDirection: "row", gap: 9, minHeight: 48, paddingHorizontal: 13 },
  managerButtonText: { color: colors.accent, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  kicker: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  pickerRoot: { flex: 1, justifyContent: "center", padding: 18 },
  pickerBackdrop: { backgroundColor: "rgba(3, 10, 24, 0.78)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  pickerPanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 22, borderWidth: 1, gap: 12, maxHeight: "88%", maxWidth: 560, padding: 16, width: "100%" },
  pickerHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  pickerTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20, marginTop: 4 },
  pickerClose: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  pickerDescription: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 18 },
  pickerList: { gap: 7, paddingBottom: 2 },
  pickerAgent: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 10, minHeight: 58, paddingHorizontal: 10, paddingVertical: 8 },
  pickerAgentActive: { backgroundColor: `${colors.success}14`, borderColor: colors.success },
  pickerAgentName: { color: colors.text, flexShrink: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  pickerAgentValue: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, marginTop: 4 },
});
