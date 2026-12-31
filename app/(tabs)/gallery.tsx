import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { AppHeader } from "@/components/AppHeader";
import { Chip } from "@/components/Chip";
import { DeveloperToolsModal } from "@/components/DeveloperToolsModal";
import { ExcludeLinkModal } from "@/components/ExclusionsModal";
import { LightboxModal } from "@/components/LightboxModal";
import { ManualLinkModal } from "@/components/ManualLinkModal";
import { RatioBuilderModal } from "@/components/RatioBuilderModal";
import { ScreenState } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { colors, sharedStyles, sizeOptions } from "@/constants/theme";
import { downloadLink, getDownloadFileName } from "@/lib/downloads";
import { refetchLink } from "@/lib/crawler";
import { getDocumentFilePath } from "@/lib/fileStorage";
import { buildFilterRules, checkUrlAgainstFilters } from "@/lib/filterEngine";
import { formatBytes, formatRatio, getHttpStatusText, matchesRatio } from "@/lib/utils";
import { isUrlExcluded, getExclusionDomain } from "@/lib/exclusions";
import type { CustomRatioProfile, DiscoveredLink } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

const domainAll = "All domains";

export default function GalleryScreen() {
  const sessions = useAppStore((state) => state.sessions);
  const settings = useAppStore((state) => state.settings);
  const activeUserAgent = useAppStore((state) => state.userAgents.find((agent) => agent.id === state.settings.activeUserAgentId));
  const updateSettings = useAppStore((state) => state.updateSettings);
  const saveCustomRatio = useAppStore((state) => state.saveCustomRatio);
  const addManualLink = useAppStore((state) => state.addManualLink);
  const addDownload = useAppStore((state) => state.addDownload);
  const updateDownload = useAppStore((state) => state.updateDownload);
  const addExclusion = useAppStore((state) => state.addExclusion);
  const exclusions = useAppStore((state) => state.exclusions);
  const isShieldActive = useAppStore((state) => state.isShieldActive);
  const blockAds = useAppStore((state) => state.blockAds);
  const blockTrackers = useAppStore((state) => state.blockTrackers);
  const blockPopups = useAppStore((state) => state.blockPopups);
  const customRules = useAppStore((state) => state.customRules);
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [sizeFilter, setSizeFilter] = useState<string>("Any Size");
  const [domain, setDomain] = useState(domainAll);
  const [builderVisible, setBuilderVisible] = useState(false);
  const [previewLink, setPreviewLink] = useState<DiscoveredLink | null>(null);
  const [developerLink, setDeveloperLink] = useState<DiscoveredLink | null>(null);
  const [manualLinkVisible, setManualLinkVisible] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [excludeLink, setExcludeLink] = useState<DiscoveredLink | null>(null);

  const filterRules = useMemo(() => buildFilterRules({ isShieldActive, blockAds, blockTrackers, blockPopups, customRules }), [blockAds, blockPopups, blockTrackers, customRules, isShieldActive]);

  const media = useMemo(() => {
    const seen = new Set<string>();
    return sessions.flatMap((session) => session.links.filter((link) => link.fileType === "Images" && !link.isBlocked && !isUrlExcluded(link.url, exclusions) && !checkUrlAgainstFilters(link.url, filterRules, isShieldActive).isBlocked)).filter((link) => {
      if (seen.has(link.url)) return false;
      seen.add(link.url);
      return true;
    });
  }, [exclusions, filterRules, isShieldActive, sessions]);
  const domains = useMemo(() => [domainAll, ...Array.from(new Set(media.map((link) => { try { return new URL(link.url).hostname; } catch { return "Unknown domain"; } })))], [media]);
  const filteredMedia = useMemo(() => media.filter((link) => {
    const normalized = search.trim().toLowerCase();
    const currentDomain = (() => { try { return new URL(link.url).hostname; } catch { return ""; } })();
    const imageSize = link.dimensions ? Math.max(link.dimensions.width, link.dimensions.height) : undefined;
    const sizeMatch = sizeFilter === "Any Size" || (sizeFilter === "<500px" && imageSize !== undefined && imageSize < 500) || (sizeFilter === "500-1200px" && imageSize !== undefined && imageSize >= 500 && imageSize <= 1200) || (sizeFilter === ">1200px" && imageSize !== undefined && imageSize > 1200);
    const minimumMatch = !link.dimensions || (link.dimensions.width >= settings.minImageWidth && link.dimensions.height >= settings.minImageHeight);
    return (!normalized || `${link.url} ${link.altText ?? ""}`.toLowerCase().includes(normalized)) && (domain === domainAll || currentDomain === domain) && sizeMatch && minimumMatch && matchesRatio(link, settings.imageRatioFilter, settings.customRatio);
  }), [domain, media, search, settings.customRatio, settings.imageRatioFilter, settings.minImageHeight, settings.minImageWidth, sizeFilter]);
  const columns = width >= 860 ? 3 : 2;
  const gap = 10;
  const tileWidth = Math.max(132, (Math.min(width, 1040) - 36 - gap * (columns - 1)) / columns);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);
  const chooseRatio = useCallback((value: string) => {
    if (value === "Custom") setBuilderVisible(true);
    else updateSettings({ imageRatioFilter: value });
  }, [updateSettings]);
  const handleSaveRatio = useCallback((ratio: CustomRatioProfile) => {
    saveCustomRatio(ratio);
    setBuilderVisible(false);
    showToast(`Saved ${ratio.label}`);
  }, [saveCustomRatio, showToast]);
  const startCrawl = useCallback(() => router.push("/(tabs)"), []);
  const toggleSelected = useCallback((link: DiscoveredLink) => setSelectedIds((current) => current.includes(link.id) ? current.filter((id) => id !== link.id) : [...current, link.id]), []);
  const selectAll = useCallback(() => setSelectedIds((current) => current.length === filteredMedia.length ? [] : filteredMedia.map((link) => link.id)), [filteredMedia]);
  const handleDownload = useCallback(async (links: DiscoveredLink[]) => {
    if (links.length === 0) return;
    try {
      for (const link of links) {
        const fileName = getDownloadFileName(link);
        const downloadId = addDownload({ linkId: link.id, url: link.url, fileName, fileType: link.fileType, fileSizeKb: link.fileSizeKb, outputPath: getDocumentFilePath(settings.outputFolder, fileName), status: "Downloading" });
        try {
          const result = await downloadLink(link, settings.outputFolder);
          updateDownload(downloadId, { status: "Completed", localUri: result.localUri, fileSizeKb: result.fileSizeKb });
        } catch {
          updateDownload(downloadId, { status: "Failed", error: "The source blocked the download or returned an error." });
        }
      }
      setSelectedIds([]);
      setSelectMode(false);
      showToast(`${links.length} download${links.length === 1 ? "" : "s"} queued`);
    } catch {
      showToast("Could not start downloads");
    }
  }, [addDownload, settings.outputFolder, showToast, updateDownload]);
  const handleManualLink = useCallback((input: Parameters<typeof addManualLink>[0]) => {
    addManualLink(input);
    setManualLinkVisible(false);
    showToast("Manual link added to the local index");
  }, [addManualLink, showToast]);
  const handleInspectorDownload = useCallback((link: DiscoveredLink) => {
    setDeveloperLink(null);
    void handleDownload([link]);
  }, [handleDownload]);
  const handleRefetch = useCallback(async (link: DiscoveredLink) => {
    try {
      const result = await refetchLink(link.url, activeUserAgent?.value, settings.sessionCookies, settings.customHeaders);
      setDeveloperLink({ ...link, statusCode: result.status, statusText: result.statusText, responseTimeMs: result.responseTimeMs, mimeType: result.mimeType, protocol: "https/1.1" });
      showToast(result.status ? `Re-fetched ${result.status} ${getHttpStatusText(result.status)} in ${result.responseTimeMs} ms` : result.error ?? "Re-fetch unavailable");
    } catch {
      showToast("Re-fetch failed");
    }
  }, [activeUserAgent, settings.customHeaders, settings.sessionCookies, showToast]);
  const requestExclude = useCallback((link: DiscoveredLink) => {
    setDeveloperLink(null);
    setExcludeLink(link);
  }, []);
  const handleExcludeExact = useCallback(() => {
    if (!excludeLink) return;
    addExclusion(excludeLink.url);
    setExcludeLink(null);
    showToast("Asset excluded and removed from the media gallery");
  }, [addExclusion, excludeLink, showToast]);
  const handleExcludeDomain = useCallback(() => {
    const domain = excludeLink ? getExclusionDomain(excludeLink.url) : undefined;
    if (!domain) {
      showToast("This asset has no valid domain");
      setExcludeLink(null);
      return;
    }
    addExclusion(domain);
    setExcludeLink(null);
    showToast(`${domain} and its subdomains excluded`);
  }, [addExclusion, excludeLink, showToast]);

  const queuedCount = useAppStore((state) => state.downloads.filter((download) => download.status === "Downloading").length);
  const ratioIcons: Record<string, ComponentProps<typeof Ionicons>["name"]> = { "Any Ratio": "apps", "1:1": "square", "16:9": "tv", "4:3": "tablet-landscape", "9:16": "phone-portrait", "21:9": "film" };
  const ratioFilters = [
    { value: "Any Ratio", label: "All" },
    { value: "1:1", label: "1:1 Square" },
    { value: "16:9", label: "16:9 Widescreen" },
    { value: "4:3", label: "4:3 Standard" },
    { value: "9:16", label: "9:16 Story" },
    { value: "21:9", label: "21:9 Ultrawide" },
  ];

  return (
    <ScreenState>
      <View style={sharedStyles.screen}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <AppHeader
            badge={<Pressable accessibilityLabel="Open downloads" accessibilityRole="button" onPress={() => router.push("/download-manager")} style={styles.downloadsButton}><Ionicons color="#FFFFFF" name="download" size={20} />{queuedCount > 0 ? <View style={styles.queueBadge}><Text style={styles.queueBadgeText}>{queuedCount}</Text></View> : null}</Pressable>}
            icon="images"
            subtitle={`${media.length} image${media.length === 1 ? "" : "s"} collected from your crawls`}
            tint={colors.violet}
            eyebrow="Library"
            title="Media browser"
          />
          <View style={[sharedStyles.card, styles.filterCard]}>
            <View style={styles.searchWrap}><Ionicons color={colors.muted} name="search" size={18} /><TextInput accessibilityLabel="Search media assets" onChangeText={setSearch} placeholder="Search images" placeholderTextColor={colors.muted} style={styles.searchInput} value={search} />{search ? <Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={() => setSearch("")} style={styles.clearSearch}><Ionicons color={colors.muted} name="close-circle" size={18} /></Pressable> : null}</View>
            <Text style={styles.filterLabel}>Aspect ratio</Text>
            <ScrollView horizontal contentContainerStyle={styles.chipRow} showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
              {ratioFilters.map((ratio) => <Chip color={colors.violet} compact icon={ratioIcons[ratio.value]} key={ratio.value} label={ratio.label} onPress={() => chooseRatio(ratio.value)} selected={settings.imageRatioFilter === ratio.value} />)}
              <Chip color={colors.pink} compact icon="create" label={settings.imageRatioFilter === "Custom" ? `Custom ${settings.customRatio.width}:${settings.customRatio.height}` : "Custom W:H"} onPress={() => chooseRatio("Custom")} selected={settings.imageRatioFilter === "Custom"} />
            </ScrollView>
            <View style={styles.filterDivider} />
            <Text style={styles.filterLabel}>Size and website</Text>
            <ScrollView horizontal contentContainerStyle={styles.chipRow} showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
              {sizeOptions.map((option) => <Chip color={colors.cyan} compact key={option} label={option} onPress={() => setSizeFilter(option)} selected={sizeFilter === option} />)}
              {domains.map((item) => <Chip color={colors.accent} compact icon={item === domainAll ? "globe" : "link"} key={item} label={item} onPress={() => setDomain(item)} selected={domain === item} />)}
            </ScrollView>
          </View>
          <View style={styles.resultHeader}>
            <Text style={sharedStyles.sectionTitle}>{filteredMedia.length} matching</Text>
            <View style={styles.resultActions}>
              <Pressable accessibilityRole="button" onPress={() => setManualLinkVisible(true)} style={styles.selectButton}><Ionicons color={colors.accent} name="add" size={16} /><Text style={styles.selectButtonText}>Add Link</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setSelectMode((value) => !value); setSelectedIds([]); }} style={[styles.selectButton, selectMode && styles.selectButtonActive]}><Ionicons color={colors.violet} name={selectMode ? "close" : "checkmark-circle"} size={16} /><Text style={[styles.selectButtonText, { color: colors.violet }]}>{selectMode ? "Done" : "Select"}</Text></Pressable>
            </View>
          </View>
          {selectMode ? <View style={styles.selectionBar}><Pressable accessibilityRole="button" onPress={selectAll} style={styles.selectionLink}><Text style={styles.selectionLinkText}>{selectedIds.length === filteredMedia.length && filteredMedia.length > 0 ? "Clear All" : "Select All"}</Text></Pressable><Pressable accessibilityRole="button" disabled={selectedIds.length === 0} onPress={() => void handleDownload(filteredMedia.filter((link) => selectedIds.includes(link.id)))} style={[sharedStyles.primaryButton, selectedIds.length === 0 && styles.disabled]}><Ionicons color="#FFFFFF" name="download" size={16} /><Text style={sharedStyles.primaryButtonText}>Download ({selectedIds.length})</Text></Pressable></View> : null}
          {filteredMedia.length > 0 ? <View style={styles.grid}>{filteredMedia.map((link) => <ImageTile key={link.id} link={link} onExclude={requestExclude} onInspect={setDeveloperLink} onPress={selectMode ? toggleSelected : setPreviewLink} selectMode={selectMode} selected={selectedIds.includes(link.id)} width={tileWidth} />)}</View> : <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons color={colors.violet} name="images" size={32} /></View><Text style={styles.emptyTitle}>{media.length === 0 ? "No images yet" : "No images match"}</Text><Text style={styles.emptyText}>{media.length === 0 ? "Crawl a website or add a link to fill your gallery." : "Try All ratios, Any Size or another website."}</Text>{media.length === 0 ? <View style={styles.emptyActions}><Pressable accessibilityRole="button" onPress={startCrawl} style={sharedStyles.primaryButton}><Ionicons color="#FFFFFF" name="planet" size={17} /><Text style={sharedStyles.primaryButtonText}>Start a crawl</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setManualLinkVisible(true)} style={sharedStyles.ghostButton}><Ionicons color={colors.accentSecondary} name="add" size={17} /><Text style={sharedStyles.ghostButtonText}>Add Link</Text></Pressable></View> : null}</View>}
        </ScrollView>
        <ManualLinkModal onClose={() => setManualLinkVisible(false)} onSave={handleManualLink} visible={manualLinkVisible} />
        <DeveloperToolsModal link={developerLink} onClose={() => setDeveloperLink(null)} onDownload={handleInspectorDownload} onExclude={requestExclude} onRefetch={handleRefetch} onToast={showToast} />
        <ExcludeLinkModal link={excludeLink} onClose={() => setExcludeLink(null)} onDomain={handleExcludeDomain} onExact={handleExcludeExact} />
        <RatioBuilderModal key={`${builderVisible}-${settings.customRatio.id}-${settings.customRatio.width}-${settings.customRatio.height}`} initialRatio={settings.customRatio} onClose={() => setBuilderVisible(false)} onSave={handleSaveRatio} visible={builderVisible} />
        <LightboxModal link={previewLink} onClose={() => setPreviewLink(null)} onToast={showToast} />
        <ToastBanner message={toast} />
      </View>
    </ScreenState>
  );
}

function ImageTile({ link, width, onPress, onInspect, onExclude, selected, selectMode }: { link: DiscoveredLink; width: number; onPress: (link: DiscoveredLink) => void; onInspect: (link: DiscoveredLink) => void; onExclude: (link: DiscoveredLink) => void; selected: boolean; selectMode: boolean }) {
  const dimensions = link.dimensions;
  const height = Math.round(width * 0.85);
  const handlePress = useCallback(() => onPress(link), [link, onPress]);
  const inspect = useCallback(() => onInspect(link), [link, onInspect]);
  const exclude = useCallback(() => onExclude(link), [link, onExclude]);
  return (
    <View style={[styles.tile, { width }, selected && styles.tileSelected]}>
      <Pressable accessibilityLabel="Preview image" accessibilityRole="button" accessibilityState={{ selected }} onPress={handlePress}>
        <View style={[styles.imageWrap, { height }]}>
          <Image contentFit="cover" source={link.url} style={styles.image} transition={200} />
          <View style={styles.ratioBadge}><Text numberOfLines={1} style={styles.ratioBadgeText}>{dimensions ? `${dimensions.width}×${dimensions.height} · ${formatRatio(dimensions.width, dimensions.height)}` : "Image"}</Text></View>
          {selectMode ? <View style={[styles.checkBadge, !selected && styles.checkBadgeOff]}><Ionicons color="#FFFFFF" name={selected ? "checkmark" : "ellipse-outline"} size={16} /></View> : null}
        </View>
      </Pressable>
      <View style={styles.tileMeta}>
        <View style={styles.tileTitleRow}>
          <View style={styles.tileInfo}><Text numberOfLines={1} style={styles.tileDomain}>{link.url.replace(/^https?:\/\//, "").split("/")[0]}</Text><Text style={styles.fileSize}>.{(link.extension ?? "img").toUpperCase()} · {formatBytes(link.fileSizeKb)}</Text></View>
          <Pressable accessibilityLabel="Inspect image link" accessibilityRole="button" onPress={inspect} style={styles.inspectButton}><Ionicons color={colors.cyan} name="code-slash" size={15} /></Pressable>
          <Pressable accessibilityLabel="Exclude image link" accessibilityRole="button" onPress={exclude} style={styles.inspectButton}><Ionicons color={colors.error} name="shield" size={15} /></Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...sharedStyles.content, gap: 14, paddingBottom: 42 },
  downloadsButton: { alignItems: "center", backgroundColor: colors.violet, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  queueBadge: { alignItems: "center", backgroundColor: colors.error, borderRadius: 10, height: 20, justifyContent: "center", minWidth: 20, paddingHorizontal: 4, position: "absolute", right: -4, top: -4 },
  queueBadgeText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  filterCard: { gap: 10, padding: 14 },
  filterLabel: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_700Bold", fontSize: 10, letterSpacing: 0.9, textTransform: "uppercase" },
  filterDivider: { backgroundColor: colors.border, height: 1 },
  horizontalScroll: { flexGrow: 0 },
  chipRow: { gap: 8 },
  searchWrap: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 16, borderWidth: 1, flexDirection: "row", gap: 8, paddingHorizontal: 12 },
  searchInput: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_400Regular", fontSize: 14, minHeight: 48 },
  clearSearch: { alignItems: "center", height: 44, justifyContent: "center", width: 36 },
  resultHeader: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "space-between" },
  resultActions: { alignItems: "center", flexDirection: "row", gap: 8 },
  selectButton: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 44, paddingHorizontal: 12 },
  selectButtonActive: { backgroundColor: `${colors.violet}26`, borderColor: `${colors.violet}80` },
  selectButtonText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  selectionBar: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 18, borderWidth: 1, flexDirection: "row", gap: 8, justifyContent: "space-between", padding: 9 },
  selectionLink: { justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  selectionLinkText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  disabled: { opacity: 0.45 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 20, borderWidth: 1, overflow: "hidden" },
  tileSelected: { borderColor: colors.violet, borderWidth: 2 },
  imageWrap: { backgroundColor: colors.input, overflow: "hidden", position: "relative" },
  image: { height: "100%", width: "100%" },
  ratioBadge: { backgroundColor: "rgba(11, 15, 25, 0.82)", borderRadius: 8, bottom: 8, left: 8, maxWidth: "88%", paddingHorizontal: 7, paddingVertical: 4, position: "absolute" },
  ratioBadgeText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 10 },
  checkBadge: { alignItems: "center", backgroundColor: colors.violet, borderRadius: 99, height: 28, justifyContent: "center", position: "absolute", right: 8, top: 8, width: 28 },
  checkBadgeOff: { backgroundColor: "rgba(11,15,25,0.6)" },
  tileMeta: { padding: 10 },
  tileTitleRow: { alignItems: "center", flexDirection: "row", gap: 2 },
  tileInfo: { flex: 1, gap: 2, minWidth: 0 },
  tileDomain: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  fileSize: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
  inspectButton: { alignItems: "center", height: 36, justifyContent: "center", width: 32 },
  empty: { alignItems: "center", gap: 9, paddingVertical: 56 },
  emptyIcon: { alignItems: "center", backgroundColor: `${colors.violet}26`, borderRadius: 32, height: 64, justifyContent: "center", width: 64 },
  emptyActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 5 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18, textAlign: "center" },
  emptyText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19, maxWidth: 340, textAlign: "center" },
});
