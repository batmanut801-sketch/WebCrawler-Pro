import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AppHeader } from "@/components/AppHeader";
import { Chip } from "@/components/Chip";
import { ConfirmModal } from "@/components/ConfirmModal";
import { DeveloperToolsModal } from "@/components/DeveloperToolsModal";
import { ExcludeLinkModal } from "@/components/ExclusionsModal";
import { LightboxModal } from "@/components/LightboxModal";
import { LinkRow } from "@/components/LinkRow";
import { ScreenState } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { colors, sharedStyles } from "@/constants/theme";
import { refetchLink } from "@/lib/crawler";
import { getOfflineDomain } from "@/lib/offline";
import { crawlStatusLabel, formatDate, formatDuration, getHttpStatusText } from "@/lib/utils";
import { getExclusionDomain } from "@/lib/exclusions";
import type { DiscoveredLink } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

const filters = ["All", "Images", "Documents", "Audio", "Video", "Code", "Links"] as const;

export default function CrawlDetailScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessions = useAppStore((state) => state.sessions);
  const settings = useAppStore((state) => state.settings);
  const offlineWebsites = useAppStore((state) => state.offlineWebsites);
  const activeUserAgent = useAppStore((state) => state.userAgents.find((agent) => agent.id === state.settings.activeUserAgentId));
  const deleteSession = useAppStore((state) => state.deleteSession);
  const addExclusion = useAppStore((state) => state.addExclusion);
  const rawId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
  const session = sessions.find((item) => item.id === rawId);
  const offlineWebsite = session ? offlineWebsites.find((website) => website.domain === getOfflineDomain(session.targetUrl)) : undefined;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("All");
  const [developerLink, setDeveloperLink] = useState<DiscoveredLink | null>(null);
  const [previewLink, setPreviewLink] = useState<DiscoveredLink | null>(null);
  const [excludeLink, setExcludeLink] = useState<DiscoveredLink | null>(null);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);

  const links = useMemo(() => {
    if (!session) return [];
    const normalized = query.trim().toLowerCase();
    return session.links.filter((link) => {
      const filterMatch = filter === "All" || (filter === "Links" ? link.fileType === "Link" : link.fileType === filter);
      return filterMatch && (!normalized || link.url.toLowerCase().includes(normalized));
    });
  }, [filter, query, session]);
  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);
  const handlePreview = useCallback((link: DiscoveredLink) => {
    setDeveloperLink(null);
    setPreviewLink(link);
  }, []);
  const requestExclude = useCallback((link: DiscoveredLink) => {
    setDeveloperLink(null);
    setExcludeLink(link);
  }, []);
  const handleExcludeExact = useCallback(() => {
    if (!excludeLink) return;
    addExclusion(excludeLink.url);
    setExcludeLink(null);
    showToast("URL excluded and removed from this index");
  }, [addExclusion, excludeLink, showToast]);
  const handleExcludeDomain = useCallback(() => {
    const domain = excludeLink ? getExclusionDomain(excludeLink.url) : undefined;
    if (!domain) {
      showToast("This link has no valid domain");
      setExcludeLink(null);
      return;
    }
    addExclusion(domain);
    setExcludeLink(null);
    showToast(`${domain} and its subdomains excluded`);
  }, [addExclusion, excludeLink, showToast]);
  const handleInspectorDownload = useCallback((link: DiscoveredLink) => {
    setDeveloperLink(null);
    router.push({ pathname: "/download-manager", params: { linkId: link.id } });
  }, []);
  const handleRefetch = useCallback(async (link: DiscoveredLink) => {
    try {
      const result = await refetchLink(link.url, activeUserAgent?.value, settings.sessionCookies, settings.customHeaders);
      setDeveloperLink({ ...link, statusCode: result.status, statusText: result.statusText, responseTimeMs: result.responseTimeMs, mimeType: result.mimeType, protocol: "https/1.1" });
      showToast(result.status ? `Re-fetched ${result.status} ${getHttpStatusText(result.status)} in ${result.responseTimeMs} ms` : result.error ?? "Re-fetch unavailable");
    } catch {
      showToast("Re-fetch failed");
    }
  }, [activeUserAgent, settings.customHeaders, settings.sessionCookies, showToast]);
  const handleDelete = useCallback(() => {
    if (!session) return;
    deleteSession(session.id);
    setDeleteVisible(false);
    router.back();
  }, [deleteSession, session]);
  const handleRecrawl = useCallback(() => {
    if (!session) return;
    router.replace({ pathname: "/(tabs)", params: { targetUrl: session.targetUrl } });
  }, [session]);
  const handleExport = useCallback(async (format: "json" | "csv") => {
    if (!session) return;
    try {
      const output = format === "json" ? JSON.stringify(session.links, null, 2) : ["url,depth,fileType,extension,statusCode,fileSizeKb", ...session.links.map((link) => [link.url, link.depth, link.fileType, link.extension, link.statusCode, link.fileSizeKb ?? ""].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))].join("\n");
      await Clipboard.setStringAsync(output);
      setExported(format.toUpperCase());
      showToast(`${format.toUpperCase()} export copied`);
    } catch {
      showToast("Could not create export");
    }
  }, [session, showToast]);

  if (!session) {
    return <ScreenState><View style={styles.missing}><Ionicons color={colors.error} name="alert-circle-outline" size={38} /><Text selectable style={styles.missingTitle}>Crawl session unavailable</Text><Text selectable style={styles.missingText}>This indexed session may have been deleted or is not on this device.</Text><Pressable accessibilityRole="button" onPress={() => router.back()} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Return to history</Text></Pressable></View></ScreenState>;
  }

  return (
    <ScreenState>
      <View style={sharedStyles.screen}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <View style={styles.backRow}><Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}><Ionicons color={colors.accent} name="chevron-back" size={20} /><Text selectable style={styles.backText}>History</Text></Pressable><Text selectable style={styles.routeLabel}>INDEX DETAIL</Text></View>
           <AppHeader eyebrow="SESSION / LINK INDEX" icon="list-outline" title={session.targetUrl.replace(/^https?:\/\//, "").split("/")[0]} subtitle={`${formatDate(session.endTime)} · ${crawlStatusLabel(session.status, session.browserFallbackUsed, session.statusMessage)}`} />
           <View style={[sharedStyles.card, styles.overviewCard]}>
             <Text selectable style={styles.targetUrl}>{session.targetUrl}</Text>
             {session.statusMessage ? <View style={styles.restrictionNotice}><Ionicons color={colors.warning} name="shield-outline" size={18} /><Text selectable style={styles.restrictionText}>{session.statusMessage} Response details are available in the link inspector.</Text></View> : null}
             <View style={styles.overviewGrid}><OverviewStat color={colors.accent} label="DEPTH" value={String(session.maxDepth)} /><OverviewStat color={colors.cyan} label="DURATION" value={formatDuration(session.startTime, session.endTime)} /><OverviewStat color={colors.violet} label="LINKS" value={String(session.stats.totalLinks)} /><OverviewStat color={colors.success} label="IMAGES" value={String(session.stats.imagesCount)} /><OverviewStat color={colors.orange} label="DOCS" value={String(session.stats.docsCount)} /></View>
          </View>
          <View style={[sharedStyles.card, styles.linksCard]}>
            <View style={styles.filterHeader}><View><Text selectable style={styles.kicker}>FULL LINK INDEX</Text><Text selectable style={sharedStyles.sectionTitle}>{links.length} matching records</Text></View><Text selectable style={styles.exported}>{exported ? `${exported} READY` : "LOCAL"}</Text></View>
            <View style={styles.searchWrap}><Ionicons color={colors.muted} name="search" size={18} /><TextInput accessibilityLabel="Search indexed links" onChangeText={setQuery} placeholder="Search URLs..." placeholderTextColor={colors.muted} style={styles.searchInput} value={query} /></View>
            <ScrollView horizontal contentContainerStyle={styles.chipRow} showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>{filters.map((item) => <Chip key={item} compact label={item} onPress={() => setFilter(item)} selected={filter === item} />)}</ScrollView>
              {links.length > 0 ? links.map((link) => <LinkRow key={link.id} link={link} onExclude={requestExclude} onInspect={setDeveloperLink} onPreview={handlePreview} onToast={showToast} />) : <View style={styles.empty}><Ionicons color={colors.muted} name="search-outline" size={30} /><Text selectable style={styles.emptyTitle}>No links match</Text><Text selectable style={styles.emptyText}>Try a different URL search or filetype filter.</Text></View>}
          </View>
             <View style={[sharedStyles.card, styles.actionsCard]}>
             <Text selectable style={styles.kicker}>SESSION ACTIONS</Text>
             <View style={styles.actionRow}><Pressable accessibilityRole="button" onPress={handleRecrawl} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="refresh-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Re-crawl target</Text></Pressable>{offlineWebsite ? <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/offline-reader", params: { websiteId: offlineWebsite.id, pageUrl: offlineWebsite.rootUrl } })} style={styles.offlineButton}><Ionicons color="#03111D" name="book-outline" size={17} /><Text selectable style={styles.offlineButtonText}>Open Offline Reader</Text></Pressable> : null}<Pressable accessibilityRole="button" onPress={() => void handleExport("json")} style={styles.outlineButton}><Text selectable style={styles.outlineText}>JSON</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void handleExport("csv")} style={styles.outlineButton}><Text selectable style={styles.outlineText}>CSV</Text></Pressable></View>
            <Pressable accessibilityRole="button" onPress={() => setDeleteVisible(true)} style={styles.deleteSessionButton}><Ionicons color={colors.error} name="trash-outline" size={17} /><Text selectable style={styles.deleteSessionText}>Delete this session</Text></Pressable>
          </View>
        </ScrollView>
        <ConfirmModal confirmLabel="Delete session" destructive message="Remove this session and its full discovered link index from local storage?" onCancel={() => setDeleteVisible(false)} onConfirm={handleDelete} title="Delete indexed crawl" visible={deleteVisible} />
          <DeveloperToolsModal link={developerLink} onClose={() => setDeveloperLink(null)} onDownload={handleInspectorDownload} onExclude={requestExclude} onRefetch={handleRefetch} onToast={showToast} />
         <ExcludeLinkModal link={excludeLink} onClose={() => setExcludeLink(null)} onDomain={handleExcludeDomain} onExact={handleExcludeExact} />
        <LightboxModal link={previewLink} onClose={() => setPreviewLink(null)} onToast={showToast} />
        <ToastBanner message={toast} />
      </View>
    </ScreenState>
  );
}

function OverviewStat({ label, value, color }: { label: string; value: string; color: string }) {
  return <View style={[styles.overviewStat, { backgroundColor: `${color}12`, borderColor: `${color}30` }]}><Text selectable style={styles.overviewLabel}>{label}</Text><Text selectable style={[styles.overviewValue, { color }]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  content: { ...sharedStyles.content, paddingBottom: 42 },
  backRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  backButton: { alignItems: "center", flexDirection: "row", gap: 3, minHeight: 44 },
  backText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  routeLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  overviewCard: { gap: 15, padding: 16 },
  targetUrl: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, lineHeight: 18 },
  restrictionNotice: { alignItems: "flex-start", backgroundColor: "#3A2D18", borderColor: colors.warning, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 11 },
  restrictionText: { color: "#FCD98B", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, lineHeight: 18 },
  overviewGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  overviewStat: { borderRadius: 14, borderWidth: 1, flex: 1, gap: 2, minWidth: 88, paddingHorizontal: 11, paddingVertical: 10 },
  overviewLabel: { color: colors.textSecondary, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9, letterSpacing: 0.8 },
  overviewValue: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 21, fontVariant: ["tabular-nums"], marginTop: 2 },
  linksCard: { gap: 13, overflow: "hidden", paddingTop: 16 },
  filterHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 16 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.2 },
  exported: { color: colors.success, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10 },
  searchWrap: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 8, marginHorizontal: 12, paddingHorizontal: 12 },
  searchInput: { color: colors.text, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, minHeight: 46 },
  horizontalScroll: { flexGrow: 0, paddingHorizontal: 12 },
  chipRow: { gap: 7 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 44 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16 },
  emptyText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  actionsCard: { gap: 13, padding: 16 },
  actionRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  outlineButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 14, borderWidth: 1, justifyContent: "center", minHeight: 48, minWidth: 54, paddingHorizontal: 13 },
  outlineText: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 11 },
  offlineButton: { alignItems: "center", backgroundColor: colors.success, borderRadius: 14, flexDirection: "row", gap: 7, justifyContent: "center", minHeight: 48, paddingHorizontal: 13 },
  offlineButtonText: { color: "#03111D", fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  deleteSessionButton: { alignItems: "center", borderColor: `${colors.error}70`, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  deleteSessionText: { color: colors.error, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  missing: { alignItems: "center", backgroundColor: colors.background, flex: 1, gap: 10, justifyContent: "center", padding: 28 },
  missingTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 19 },
  missingText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19, maxWidth: 340, textAlign: "center" },
});
