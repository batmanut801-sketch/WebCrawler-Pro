import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OfflineBrowserFrame } from "@/components/OfflineBrowserFrame";
import { ScreenState } from "@/components/ScreenState";
import { colors, sharedStyles } from "@/constants/theme";
import * as FileSystem from "expo-file-system/legacy";
import { getMirrorFileUri, writeTextFileToDocumentsAsync } from "@/lib/fileStorage";
import { buildPathTree, findPageUrlForMirrorPath, urlToMirrorPath, type PathTreeNode } from "@/lib/mirrorPaths";
import { getOfflinePath, htmlToPlainText, normalizeOfflineUrl } from "@/lib/offline";
import { formatBytes, formatDate } from "@/lib/utils";
import type { OfflinePage, OfflineWebsite } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

type ViewMode = "web" | "reader";
type ReaderTheme = "light" | "sepia" | "dark";

const readerThemeColors: Record<ReaderTheme, { background: string; text: string; secondary: string; border: string }> = {
  light: { background: "#F8FAFC", text: "#172033", secondary: "#526071", border: "#D9E0EA" },
  sepia: { background: "#F3EAD7", text: "#483C2C", secondary: "#756650", border: "#D4C5AA" },
  dark: { background: "#15171A", text: "#E8EAED", secondary: "#AEB4BD", border: "#34383F" },
};

export default function OfflineReaderScreen() {
  const params = useLocalSearchParams<{ websiteId?: string | string[]; pageUrl?: string | string[] }>();
  const websites = useAppStore((state) => state.offlineWebsites);
  const outputFolder = useAppStore((state) => state.settings.outputFolder);
  const insets = useSafeAreaInsets();
  const websiteId = Array.isArray(params.websiteId) ? params.websiteId[0] : params.websiteId;
  const requestedPageUrl = Array.isArray(params.pageUrl) ? params.pageUrl[0] : params.pageUrl;
  const website = useMemo(() => websites.find((item) => item.id === websiteId || item.domain === websiteId), [websiteId, websites]);
  const pages = useMemo(() => website ? Object.values(website.pages).sort((left, right) => left.depth - right.depth || left.title.localeCompare(right.title)) : [], [website]);
  const initialUrl = useMemo(() => pages.find((page) => page.url === normalizeOfflineUrl(requestedPageUrl ?? "", website?.rootUrl))?.url ?? pages.find((page) => page.isSeed)?.url ?? pages[0]?.url ?? "", [pages, requestedPageUrl, website?.rootUrl]);
  const [currentUrl, setCurrentUrl] = useState(requestedPageUrl ?? "");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [viewMode, setViewMode] = useState<ViewMode>("reader");
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>("light");
  const [fontSize, setFontSize] = useState(18);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState("");
  const [missingUrl, setMissingUrl] = useState<string | null>(null);
  const [frameError, setFrameError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"html" | "json" | null>(null);

  const effectiveCurrentUrl = currentUrl && website?.pages[normalizeOfflineUrl(currentUrl)] ? currentUrl : initialUrl;
  const effectiveHistory = useMemo(() => history.length > 0 ? history : [initialUrl], [history, initialUrl]);
  const effectiveHistoryIndex = historyIndex >= 0 ? historyIndex : 0;
  const currentPage = useMemo(() => website?.pages[normalizeOfflineUrl(effectiveCurrentUrl)] ?? pages.find((page) => page.url === effectiveCurrentUrl), [effectiveCurrentUrl, pages, website]);
  const filteredPages = useMemo(() => {
    const normalized = drawerQuery.trim().toLowerCase();
    return pages.filter((page) => !normalized || `${page.title} ${page.url}`.toLowerCase().includes(normalized));
  }, [drawerQuery, pages]);
  const palette = readerThemeColors[readerTheme];
  const readerText = currentPage?.plainText ?? (currentPage ? htmlToPlainText(currentPage.html) : "");
  const readingMinutes = Math.max(1, Math.ceil(readerText.split(/\s+/).filter(Boolean).length / 220));

  // Stored with its URL so a page that has no local file never sees another page's URI.
  const [localFile, setLocalFile] = useState<{ url: string; uri?: string } | null>(null);
  const localRootUri = useMemo(() => Platform.OS === "web" ? undefined : `${getMirrorFileUri(outputFolder, "")}/`, [outputFolder]);
  const currentPageUrl = currentPage?.url;
  const localFileUri = currentPageUrl && localFile?.url === currentPageUrl ? localFile.uri : undefined;
  useEffect(() => {
    if (Platform.OS === "web" || !currentPageUrl) return;
    let cancelled = false;
    const candidate = getMirrorFileUri(outputFolder, urlToMirrorPath(currentPageUrl));
    FileSystem.getInfoAsync(candidate)
      .then((info) => { if (!cancelled && info.exists && !info.isDirectory) setLocalFile({ url: currentPageUrl, uri: candidate }); })
      .catch((error: unknown) => console.error("Could not check for a local mirrored page", error));
    return () => { cancelled = true; };
  }, [currentPageUrl, outputFolder]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);

  const navigateToPage = useCallback((url: string) => {
    if (!website) return;
    let requested = url;
    if (url.startsWith("file://")) {
      // A link inside a locally loaded page: translate the file path back to the page it was mirrored from.
      const marker = "/mirrors/";
      const index = url.indexOf(marker);
      let relative = index >= 0 ? url.slice(index + marker.length).split("#")[0].split("?")[0] : "";
      try {
        relative = decodeURIComponent(relative);
      } catch {
        // Keep the undecoded path when it is not valid percent-encoding.
      }
      const match = findPageUrlForMirrorPath(relative, pages.map((page) => page.url));
      if (match) requested = match;
    }
    const normalizedUrl = normalizeOfflineUrl(requested, currentPage?.url ?? website.rootUrl);
    const targetPage = website.pages[normalizedUrl] ?? pages.find((page) => page.url === normalizedUrl);
    if (!targetPage) {
      setMissingUrl(url);
      return;
    }
    setMissingUrl(null);
    setFrameError(null);
    setCurrentUrl(targetPage.url);
    setHistory([...effectiveHistory.slice(0, effectiveHistoryIndex + 1), targetPage.url]);
    setHistoryIndex(effectiveHistoryIndex + 1);
    setDrawerVisible(false);
  }, [currentPage?.url, effectiveHistory, effectiveHistoryIndex, pages, website]);

  const goBack = useCallback(() => {
    if (effectiveHistoryIndex <= 0) return;
    const nextIndex = effectiveHistoryIndex - 1;
    setHistoryIndex(nextIndex);
    setCurrentUrl(effectiveHistory[nextIndex]);
    setFrameError(null);
  }, [effectiveHistory, effectiveHistoryIndex]);

  const goForward = useCallback(() => {
    if (effectiveHistoryIndex >= effectiveHistory.length - 1) return;
    const nextIndex = effectiveHistoryIndex + 1;
    setHistoryIndex(nextIndex);
    setCurrentUrl(effectiveHistory[nextIndex]);
    setFrameError(null);
  }, [effectiveHistory, effectiveHistoryIndex]);

  const openExternal = useCallback(async () => {
    if (!missingUrl) return;
    try {
      await Linking.openURL(missingUrl);
      setMissingUrl(null);
    } catch (error) {
      console.error("Could not open uncrawled page externally", error);
      setFrameError("The external browser could not open this page.");
    }
  }, [missingUrl]);

  const exportWebsite = useCallback(async (format: "html" | "json") => {
    if (!website || !currentPage) return;
    setExporting(format);
    try {
      const content = format === "json" ? JSON.stringify(website, null, 2) : currentPage.html;
      const fileName = `${website.domain.replace(/[^a-z0-9.-]/gi, "-")}-offline.${format}`;
      if (Platform.OS === "web") {
        await Clipboard.setStringAsync(content);
        showToast(`${format.toUpperCase()} archive copied to clipboard`);
        return;
      }
      const uri = await writeTextFileToDocumentsAsync(content, fileName, "/Offline Websites/");
      const sharingAvailable = await Sharing.isAvailableAsync();
      if (sharingAvailable) await Sharing.shareAsync(uri, { dialogTitle: `Share ${website.domain} offline archive` });
      showToast(`${fileName} saved to Documents`);
    } catch (error) {
      console.error(`Could not export offline ${format} archive`, error);
      showToast(`Could not export ${format.toUpperCase()} archive`);
    } finally {
      setExporting(null);
    }
  }, [currentPage, showToast, website]);

  const handleReload = useCallback(() => {
    setFrameError(null);
    setReloadKey((current) => current + 1);
  }, []);

  if (!website || !currentPage) {
    return <ScreenState><View style={styles.missingState}><Stack.Screen options={{ title: "Offline Reader" }} /><Ionicons color={colors.warning} name="cloud-offline-outline" size={42} /><Text selectable style={styles.missingTitle}>Offline site unavailable</Text><Text selectable style={styles.missingText}>This saved website or page is no longer available on this device.</Text><Pressable accessibilityRole="button" onPress={() => router.replace("/download-manager")} style={sharedStyles.ghostButton}><Ionicons color={colors.accentSecondary} name="arrow-back-outline" size={17} /><Text selectable style={sharedStyles.ghostButtonText}>Return to Offline Sites</Text></Pressable></View></ScreenState>;
  }

  return (
    <ScreenState>
      <Stack.Screen options={{ title: website.siteTitle }} />
      <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
        <View style={styles.chromeHeader}>
          <View style={styles.chromeTopRow}><Pressable accessibilityRole="button" accessibilityLabel="Close offline reader" onPress={() => router.back()} style={styles.chromeIconButton}><Ionicons color={colors.accent} name="chevron-back" size={21} /></Pressable><View style={styles.chromeTitleCopy}><Text selectable style={styles.chromeKicker}>OFFLINE READER</Text><Text selectable numberOfLines={1} style={styles.chromeSite}>{website.domain}</Text></View><View style={styles.offlineBadge}><View style={styles.offlineDot} /><Text selectable style={styles.offlineBadgeText}>OFFLINE</Text></View></View>
          <View style={styles.omniboxRow}><Pressable accessibilityRole="button" accessibilityLabel="Go back" disabled={effectiveHistoryIndex <= 0} onPress={goBack} style={[styles.chromeIconButton, effectiveHistoryIndex <= 0 && styles.disabled]}><Ionicons color={effectiveHistoryIndex <= 0 ? colors.muted : colors.textSecondary} name="chevron-back" size={19} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Go forward" disabled={effectiveHistoryIndex >= effectiveHistory.length - 1} onPress={goForward} style={[styles.chromeIconButton, effectiveHistoryIndex >= effectiveHistory.length - 1 && styles.disabled]}><Ionicons color={effectiveHistoryIndex >= effectiveHistory.length - 1 ? colors.muted : colors.textSecondary} name="chevron-forward" size={19} /></Pressable><View style={styles.omnibox}><Ionicons color={colors.success} name="lock-closed" size={14} /><Text selectable ellipsizeMode="middle" numberOfLines={1} style={styles.omniboxText}>offline://{website.domain}{getOfflinePath(currentPage.url)}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Go to website home" onPress={() => navigateToPage(website.rootUrl)} style={styles.chromeIconButton}><Ionicons color={colors.textSecondary} name="home-outline" size={18} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Reload saved page" onPress={handleReload} style={styles.chromeIconButton}><Ionicons color={colors.textSecondary} name="refresh-outline" size={18} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Open saved pages" onPress={() => setDrawerVisible(true)} style={styles.chromeIconButton}><Ionicons color={colors.accent} name="library-outline" size={19} /></Pressable></View>
          <View style={styles.modeRow}><View style={styles.modeToggle}><Pressable accessibilityRole="button" accessibilityState={{ selected: viewMode === "reader" }} onPress={() => setViewMode("reader")} style={[styles.modeButton, viewMode === "reader" && styles.modeButtonActive]}><Ionicons color={viewMode === "reader" ? colors.accent : colors.muted} name="reader-outline" size={15} /><Text selectable style={[styles.modeText, viewMode === "reader" && styles.modeTextActive]}>Reader Mode</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ selected: viewMode === "web" }} onPress={() => setViewMode("web")} style={[styles.modeButton, viewMode === "web" && styles.modeButtonActive]}><Ionicons color={viewMode === "web" ? colors.accent : colors.muted} name="globe-outline" size={15} /><Text selectable style={[styles.modeText, viewMode === "web" && styles.modeTextActive]}>Web View</Text></Pressable></View><View style={styles.exportActions}><Pressable accessibilityRole="button" disabled={Boolean(exporting)} onPress={() => void exportWebsite("html")} style={styles.exportButton}><Ionicons color={colors.accentSecondary} name="document-text-outline" size={15} /><Text selectable style={styles.exportText}>HTML</Text></Pressable><Pressable accessibilityRole="button" disabled={Boolean(exporting)} onPress={() => void exportWebsite("json")} style={styles.exportButton}><Ionicons color={colors.accentSecondary} name="share-outline" size={15} /><Text selectable style={styles.exportText}>JSON</Text></Pressable></View></View>
        </View>
        {frameError ? <View style={styles.frameError}><Ionicons color={colors.warning} name="warning-outline" size={17} /><Text selectable style={styles.frameErrorText}>{frameError}</Text><Pressable accessibilityRole="button" onPress={handleReload} style={styles.retryButton}><Text selectable style={styles.retryText}>Retry</Text></Pressable></View> : null}
        {viewMode === "web" ? <OfflineBrowserFrame html={currentPage.html} localFileUri={localFileUri} localRootUri={localRootUri} onError={setFrameError} onLinkPress={navigateToPage} onLoadEnd={() => setFrameError(null)} onLoadStart={() => setFrameError(null)} pageUrl={currentPage.url} reloadKey={reloadKey} style={styles.webFrame} /> : <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.readerContent, { backgroundColor: palette.background }]}><View style={styles.readerMeta}><Text selectable style={[styles.readerEyebrow, { color: colors.accent }]}>DEPTH {currentPage.depth} · SAVED {formatDate(currentPage.crawledAt).toUpperCase()}</Text><Text selectable style={[styles.readerTitle, { color: palette.text }]}>{currentPage.title}</Text><View style={styles.readerInfoRow}><Text selectable style={[styles.readerInfo, { color: palette.secondary }]}>{readingMinutes} min read</Text><Text selectable style={[styles.readerInfo, { color: palette.secondary }]}>{formatBytes(currentPage.sizeBytes / 1024)}</Text><View style={styles.readerControls}><Pressable accessibilityRole="button" accessibilityLabel="Decrease reader font size" onPress={() => setFontSize((value) => Math.max(14, value - 1))} style={styles.fontButton}><Text selectable style={styles.fontButtonSmall}>A-</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Increase reader font size" onPress={() => setFontSize((value) => Math.min(25, value + 1))} style={styles.fontButton}><Text selectable style={styles.fontButtonLarge}>A+</Text></Pressable></View></View><View style={styles.themeRow}>{(["light", "sepia", "dark"] as ReaderTheme[]).map((theme) => <Pressable accessibilityRole="button" accessibilityState={{ selected: readerTheme === theme }} key={theme} onPress={() => setReaderTheme(theme)} style={[styles.themeButton, { borderColor: readerTheme === theme ? colors.accent : palette.border }]}><View style={[styles.themeSwatch, { backgroundColor: readerThemeColors[theme].background }]} /><Text selectable style={[styles.themeText, { color: palette.secondary }]}>{theme}</Text></Pressable>)}</View></View><Text selectable style={[styles.readerBody, { color: palette.text, fontSize, lineHeight: fontSize * 1.65 }]}>{readerText}</Text></ScrollView>}
        <OfflinePageDrawer onClose={() => setDrawerVisible(false)} onSelect={navigateToPage} pages={filteredPages} query={drawerQuery} setQuery={setDrawerQuery} visible={drawerVisible} website={website} />
        {missingUrl ? <MissingPageModal onClose={() => setMissingUrl(null)} onOpenExternal={() => void openExternal()} url={missingUrl} /> : null}
        {toast ? <View style={styles.toast}><Ionicons color={colors.success} name="checkmark-circle-outline" size={16} /><Text selectable style={styles.toastText}>{toast}</Text>{exporting ? <ActivityIndicator color={colors.success} size="small" /> : null}</View> : null}
      </View>
    </ScreenState>
  );
}

function OfflinePageDrawer({ website, pages, query, setQuery, visible, onClose, onSelect }: { website: OfflineWebsite; pages: OfflinePage[]; query: string; setQuery: (value: string) => void; visible: boolean; onClose: () => void; onSelect: (url: string) => void }) {
  const tree = useMemo(() => buildPathTree(pages.map((page) => ({ url: page.url, title: page.title }))), [pages]);
  return <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}><View style={styles.drawerRoot}><Pressable accessibilityRole="button" accessibilityLabel="Close saved pages" onPress={onClose} style={styles.drawerBackdrop} /><View style={styles.drawerPanel}><View style={styles.drawerHeader}><View style={styles.drawerTitleCopy}><Text selectable style={styles.chromeKicker}>SITE STRUCTURE</Text><Text selectable style={styles.drawerTitle}>{website.domain}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close saved pages" onPress={onClose} style={styles.drawerClose}><Ionicons color={colors.textSecondary} name="close" size={21} /></Pressable></View><View style={styles.drawerSearch}><Ionicons color={colors.muted} name="search" size={17} /><TextInput accessibilityLabel="Search saved pages" autoCapitalize="none" onChangeText={setQuery} placeholder="Search saved pages..." placeholderTextColor={colors.muted} style={styles.drawerSearchInput} value={query} /></View><ScrollView contentContainerStyle={styles.drawerList} showsVerticalScrollIndicator={false} style={styles.drawerScroll}>{pages.length > 0 ? <FolderTree nodes={tree} onSelect={onSelect} depth={0} query={query} /> : <View style={styles.drawerEmpty}><Ionicons color={colors.muted} name="search-outline" size={28} /><Text selectable style={styles.drawerEmptyText}>No saved pages match this search.</Text></View>}</ScrollView><Text selectable style={styles.drawerFooter}>{website.totalPages} saved page{website.totalPages === 1 ? "" : "s"} · {formatBytes(website.totalSizeBytes / 1024)}</Text></View></View></Modal>;
}

function FolderTree({ nodes, depth, onSelect, query }: { nodes: PathTreeNode[]; depth: number; onSelect: (url: string) => void; query: string }) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  return (
    <View>
      {nodes.map((node) => {
        const isCollapsed = !query.trim() && (collapsed[node.path] ?? depth > 1);
        const indent = { paddingLeft: 8 + depth * 14 };
        if (node.isFolder) {
          return (
            <View key={node.path}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: !isCollapsed }} onPress={() => setCollapsed((current) => ({ ...current, [node.path]: !isCollapsed }))} style={[styles.treeRow, indent]}>
                <Ionicons color={colors.warning} name={isCollapsed ? "folder-outline" : "folder-open-outline"} size={18} />
                <Text numberOfLines={1} style={styles.treeFolder}>{node.name}/</Text>
                <Text style={styles.drawerPageMeta}>{node.count}</Text>
              </Pressable>
              {isCollapsed ? null : <FolderTree depth={depth + 1} nodes={node.children} onSelect={onSelect} query={query} />}
            </View>
          );
        }
        return (
          <Pressable accessibilityRole="button" key={node.path} onPress={() => node.url && onSelect(node.url)} style={[styles.treeRow, indent]}>
            <Ionicons color={colors.accent} name="document-text-outline" size={17} />
            <View style={styles.drawerPageCopy}>
              <Text numberOfLines={1} style={styles.drawerPageTitle}>{node.name}</Text>
              {node.title ? <Text numberOfLines={1} style={styles.drawerPageMeta}>{node.title}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function MissingPageModal({ url, onClose, onOpenExternal }: { url: string; onClose: () => void; onOpenExternal: () => void }) {
  return <Modal animationType="fade" transparent visible onRequestClose={onClose}><View style={styles.modalRoot}><Pressable accessibilityRole="button" accessibilityLabel="Stay on current offline page" onPress={onClose} style={styles.modalBackdrop} /><View style={styles.missingPanel}><View style={styles.missingIcon}><Ionicons color={colors.warning} name="cloud-offline-outline" size={25} /></View><Text selectable style={styles.missingPanelTitle}>This page was not crawled for offline reading</Text><Text selectable numberOfLines={3} style={styles.missingPanelUrl}>{url}</Text><Text selectable style={styles.missingPanelText}>You can stay on the saved page or open this link in an external browser when you are online.</Text><View style={styles.missingActions}><Pressable accessibilityRole="button" onPress={onClose} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Stay here</Text></Pressable><Pressable accessibilityRole="button" onPress={onOpenExternal} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="open-outline" size={16} /><Text selectable style={sharedStyles.primaryButtonText}>Open in Browser</Text></Pressable></View></View></View></Modal>;
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  chromeHeader: { backgroundColor: colors.surface, borderBottomColor: colors.border, borderBottomWidth: 1, gap: 9, paddingHorizontal: 12, paddingTop: 10 },
  chromeTopRow: { alignItems: "center", flexDirection: "row", gap: 9 },
  chromeIconButton: { alignItems: "center", borderRadius: 22, height: 44, justifyContent: "center", width: 40 },
  chromeTitleCopy: { flex: 1, minWidth: 0 },
  chromeKicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9, letterSpacing: 1.2 },
  chromeSite: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15, marginTop: 2 },
  offlineBadge: { alignItems: "center", borderColor: colors.success, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 5, paddingHorizontal: 8, paddingVertical: 6 },
  offlineDot: { backgroundColor: colors.success, borderRadius: 99, height: 6, width: 6 },
  offlineBadgeText: { color: colors.success, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9 },
  omniboxRow: { alignItems: "center", flexDirection: "row", gap: 2 },
  omnibox: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 22, borderWidth: 1, flex: 1, flexDirection: "row", gap: 7, minHeight: 44, paddingHorizontal: 12 },
  omniboxText: { color: colors.textSecondary, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, minWidth: 0 },
  modeRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  modeToggle: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, flexDirection: "row", padding: 3 },
  modeButton: { alignItems: "center", borderRadius: 7, flexDirection: "row", gap: 5, minHeight: 36, paddingHorizontal: 9 },
  modeButtonActive: { backgroundColor: colors.darkAccent },
  modeText: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 10 },
  modeTextActive: { color: colors.accent },
  exportActions: { alignItems: "center", flexDirection: "row", gap: 4 },
  exportButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 8, borderWidth: 1, flexDirection: "row", gap: 4, minHeight: 36, paddingHorizontal: 8 },
  exportText: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9 },
  disabled: { opacity: 0.4 },
  webFrame: { backgroundColor: "#FFFFFF", flex: 1, minHeight: 300 },
  readerContent: { minHeight: "100%", paddingBottom: 56, paddingHorizontal: 22, paddingTop: 32 },
  readerMeta: { borderBottomColor: "rgba(95, 99, 104, 0.28)", borderBottomWidth: 1, gap: 10, paddingBottom: 22 },
  readerEyebrow: { fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  readerTitle: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 32, letterSpacing: -0.8, lineHeight: 38 },
  readerInfoRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 10 },
  readerInfo: { fontFamily: "JetBrainsMono_400Regular", fontSize: 10 },
  readerControls: { flexDirection: "row", gap: 5, marginLeft: "auto" },
  fontButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 8, borderWidth: 1, height: 34, justifyContent: "center", width: 38 },
  fontButtonSmall: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  fontButtonLarge: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  themeRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  themeButton: { alignItems: "center", borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 30, paddingHorizontal: 8 },
  themeSwatch: { borderColor: "rgba(0, 0, 0, 0.16)", borderRadius: 99, borderWidth: 1, height: 12, width: 12 },
  themeText: { fontFamily: "JetBrainsMono_400Regular", fontSize: 9, textTransform: "capitalize" },
  readerBody: { fontFamily: "SpaceGrotesk_400Regular", marginTop: 24 },
  frameError: { alignItems: "center", backgroundColor: "#3A2D18", borderBottomColor: colors.warning, borderBottomWidth: 1, flexDirection: "row", gap: 8, paddingHorizontal: 13, paddingVertical: 9 },
  frameErrorText: { color: "#FCD98B", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  retryButton: { minHeight: 34, justifyContent: "center", paddingHorizontal: 7 },
  retryText: { color: colors.warning, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10 },
  drawerRoot: { flex: 1, justifyContent: "flex-end" },
  drawerBackdrop: { backgroundColor: "rgba(0, 0, 0, 0.58)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  drawerPanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 20, borderWidth: 1, gap: 12, maxHeight: "86%", padding: 16 },
  drawerHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  drawerTitleCopy: { flex: 1, minWidth: 0 },
  drawerTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20, marginTop: 3 },
  drawerClose: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  drawerSearch: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, paddingHorizontal: 11 },
  drawerSearchInput: { color: colors.text, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, minHeight: 44 },
  drawerScroll: { flexGrow: 0 },
  drawerList: { gap: 7, paddingBottom: 2 },
  drawerPage: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 11, borderWidth: 1, flexDirection: "row", gap: 9, minHeight: 67, padding: 9 },
  drawerPageIcon: { alignItems: "center", backgroundColor: colors.darkAccent, borderRadius: 8, height: 36, justifyContent: "center", width: 36 },
  drawerPageCopy: { flex: 1, gap: 3, minWidth: 0 },
  drawerPageTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  drawerPageUrl: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 9 },
  drawerPageMeta: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 9 },
  treeRow: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 44, paddingRight: 8 },
  treeFolder: { color: colors.text, flexShrink: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 12 },
  drawerEmpty: { alignItems: "center", gap: 8, paddingVertical: 28 },
  drawerEmptyText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  drawerFooter: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10 },
  modalRoot: { flex: 1, justifyContent: "center", padding: 20 },
  modalBackdrop: { backgroundColor: "rgba(0, 0, 0, 0.65)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  missingPanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 17, borderWidth: 1, gap: 11, padding: 18 },
  missingIcon: { alignItems: "center", backgroundColor: `${colors.warning}1A`, borderRadius: 11, height: 46, justifyContent: "center", width: 46 },
  missingPanelTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 19, lineHeight: 24 },
  missingPanelUrl: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, lineHeight: 15 },
  missingPanelText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19 },
  missingActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end", marginTop: 4 },
  toast: { alignItems: "center", alignSelf: "center", backgroundColor: colors.card, borderColor: colors.borderBright, borderRadius: 999, borderWidth: 1, bottom: 18, flexDirection: "row", gap: 7, maxWidth: "90%", paddingHorizontal: 13, paddingVertical: 10, position: "absolute" },
  toastText: { color: colors.text, flexShrink: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  missingState: { alignItems: "center", backgroundColor: colors.background, flex: 1, gap: 12, justifyContent: "center", padding: 28 },
  missingTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 20 },
  missingText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19, maxWidth: 340, textAlign: "center" },
});
