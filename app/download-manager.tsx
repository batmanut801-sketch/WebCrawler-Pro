import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useMemo, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmModal } from "@/components/ConfirmModal";
import { IosFilesNotice } from "@/components/IosFilesNotice";
import { ScreenState } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { colors, sharedStyles } from "@/constants/theme";
import { downloadLink, getDownloadFileName } from "@/lib/downloads";
import { getDocumentFilePath } from "@/lib/fileStorage";
import { getOfflineDomain } from "@/lib/offline";
import { formatBytes, formatDate } from "@/lib/utils";
import type { DiscoveredLink, DownloadRecord, OfflineWebsite } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

export default function DownloadManagerScreen() {
  const params = useLocalSearchParams<{ linkId?: string | string[] }>();
  const sessions = useAppStore((state) => state.sessions);
  const downloads = useAppStore((state) => state.downloads);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const addDownload = useAppStore((state) => state.addDownload);
  const updateDownload = useAppStore((state) => state.updateDownload);
  const deleteDownload = useAppStore((state) => state.deleteDownload);
  const clearDownloads = useAppStore((state) => state.clearDownloads);
  const offlineWebsites = useAppStore((state) => state.offlineWebsites);
  const deleteOfflineWebsite = useAppStore((state) => state.deleteOfflineWebsite);
  const saveSinglePageOffline = useAppStore((state) => state.saveSinglePageOffline);
  const [outputFolder, setOutputFolder] = useState(settings.outputFolder);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<"queue" | "offline">("queue");
  const [clearVisible, setClearVisible] = useState(false);
  const [pendingOfflineDelete, setPendingOfflineDelete] = useState<OfflineWebsite | null>(null);
  const linkId = Array.isArray(params.linkId) ? params.linkId[0] : params.linkId;

  const linkMap = useMemo(() => new Map(sessions.flatMap((session) => session.links).map((link) => [link.id, link])), [sessions]);
  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);
  const runDownload = useCallback(async (link: DiscoveredLink) => {
    try {
       const fileName = getDownloadFileName(link);
       const downloadId = addDownload({ linkId: link.id, url: link.url, fileName, fileType: link.fileType, fileSizeKb: link.fileSizeKb, outputPath: getDocumentFilePath(settings.outputFolder, fileName), status: "Downloading" });
      try {
        const result = await downloadLink(link, settings.outputFolder);
        updateDownload(downloadId, { status: "Completed", localUri: result.localUri, fileSizeKb: result.fileSizeKb });
        showToast(`${fileName} downloaded`);
      } catch {
        updateDownload(downloadId, { status: "Failed", error: "The source blocked the download or returned an error." });
        showToast(`${fileName} failed`);
      }
    } catch {
      showToast("Could not start download");
    }
  }, [addDownload, settings.outputFolder, showToast, updateDownload]);

  const handleSaveFolder = useCallback(() => {
    const normalized = outputFolder.trim();
    if (!normalized) {
      showToast("Output folder cannot be empty");
      return;
    }
    updateSettings({ outputFolder: normalized.endsWith("/") ? normalized : `${normalized}/` });
    showToast("Output folder updated");
  }, [outputFolder, showToast, updateSettings]);
  const handleOpen = useCallback(async (download: DownloadRecord) => {
    try {
      await Linking.openURL(download.localUri ?? download.url);
    } catch {
      showToast("Preview unavailable for this file");
    }
  }, [showToast]);
  const handleCopy = useCallback(async (download: DownloadRecord) => {
    try {
      await Clipboard.setStringAsync(download.localUri ?? download.url);
      showToast("File link copied");
    } catch {
      showToast("Could not copy file link");
    }
  }, [showToast]);
  const handleClear = useCallback(() => {
    clearDownloads();
    setClearVisible(false);
    showToast("Download history cleared");
  }, [clearDownloads, showToast]);
  const handleBrowseOffline = useCallback((website: OfflineWebsite) => {
    router.push({ pathname: "/offline-reader", params: { websiteId: website.id, pageUrl: website.rootUrl } });
  }, []);
  const handleDeleteOffline = useCallback(() => {
    if (!pendingOfflineDelete) return;
    deleteOfflineWebsite(pendingOfflineDelete.id);
    setPendingOfflineDelete(null);
    showToast(`${pendingOfflineDelete.domain} removed from Offline Sites`);
  }, [deleteOfflineWebsite, pendingOfflineDelete, showToast]);
  const handleSaveOffline = useCallback(async (download: DownloadRecord) => {
    if (download.fileType !== "Code" && download.fileType !== "Link") return;
    try {
      const response = await fetch(download.localUri ?? download.url);
      if (!response.ok) throw new Error(`Page returned ${response.status}`);
      const html = await response.text();
      if (!html.trim()) throw new Error("The downloaded page is empty.");
      saveSinglePageOffline(download.url, download.fileName, html, getOfflineDomain(download.url));
      showToast(`${download.fileName} saved for offline reading`);
    } catch (error) {
      console.error("Could not save downloaded page for offline reading", error);
      showToast("Could not save this download for offline reading");
    }
  }, [saveSinglePageOffline, showToast]);

  const pendingLink = linkId ? linkMap.get(linkId) : undefined;
  const offlinePages = offlineWebsites.reduce((total, site) => total + site.totalPages, 0);
  const offlineBytes = offlineWebsites.reduce((total, site) => total + site.totalSizeBytes, 0);
  const downloadedKb = downloads.reduce((total, item) => total + (item.status === "Completed" ? item.fileSizeKb ?? 0 : 0), 0);
  const storageUsedKb = downloadedKb + offlineBytes / 1024;
  const activeCount = downloads.filter((item) => item.status === "Downloading").length;
  const folderLabel = Platform.OS === "ios" ? "On My iPhone > Webcrawler Pro" : "App storage folder";

  return (
    <ScreenState>
      <View style={sharedStyles.screen}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
            <Ionicons color={colors.accent} name="chevron-back" size={20} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          <AppHeader eyebrow="Storage / Saved Files" icon="cloud-download" subtitle="Files and websites saved on this device." tint={colors.cyan} title="Downloads" />

          <View style={[sharedStyles.card, styles.storageCard]}>
            <View style={styles.storageRow}>
              <StorageStat color={colors.cyan} icon="document" label="Files" value={String(downloads.length)} />
              <StorageStat color={colors.success} icon="cloud-done" label="Offline sites" value={String(offlineWebsites.length)} />
              <StorageStat color={colors.violet} icon="server" label="Storage used" value={storageUsedKb > 0 ? formatBytes(storageUsedKb) : "0 KB"} />
            </View>
            <View style={styles.pathRow}>
              <Ionicons color={colors.accent} name="folder-open" size={18} />
              <View style={styles.flex}><Text style={styles.pathLabel}>{folderLabel}</Text><Text numberOfLines={1} style={styles.pathValue}>{settings.outputFolder}</Text></View>
            </View>
          </View>

          <View style={styles.tabs}>
            <TabButton active={tab === "queue"} badge={activeCount} icon="download" label="Active Queue" onPress={() => setTab("queue")} />
            <TabButton active={tab === "offline"} badge={offlineWebsites.length} icon="cloud-done" label="Offline Websites" onPress={() => setTab("offline")} />
          </View>

          {pendingLink ? <View style={[sharedStyles.card, styles.pendingCard]}><View style={styles.flex}><Text style={styles.fieldLabel}>Ready to download</Text><Text numberOfLines={2} style={styles.pendingUrl}>{pendingLink.url}</Text></View><Pressable accessibilityRole="button" onPress={() => void runDownload(pendingLink)} style={styles.pendingButton}><Ionicons color="#FFFFFF" name="download" size={16} /><Text style={styles.pendingButtonText}>Download</Text></Pressable></View> : null}

          {tab === "queue" ? (
            <>
              <View style={[sharedStyles.card, styles.folderCard]}>
                <Text style={styles.fieldLabel}>Save to folder</Text>
                <View style={styles.folderRow}>
                  <TextInput accessibilityLabel="Output folder" autoCapitalize="none" onChangeText={setOutputFolder} placeholder="/Downloads/WebcrawlerPro/" placeholderTextColor={colors.muted} style={[sharedStyles.input, styles.flex]} value={outputFolder} />
                  <Pressable accessibilityLabel="Save destination" accessibilityRole="button" onPress={handleSaveFolder} style={styles.saveButton}><Ionicons color="#FFFFFF" name="checkmark" size={22} /></Pressable>
                </View>
              </View>
              <IosFilesNotice />
              <View style={styles.listHeader}>
                <Text style={sharedStyles.sectionTitle}>{downloads.length} file{downloads.length === 1 ? "" : "s"}</Text>
                <Pressable accessibilityRole="button" disabled={downloads.length === 0} onPress={() => setClearVisible(true)} style={[styles.clearButton, downloads.length === 0 && styles.disabled]}><Ionicons color={colors.error} name="trash" size={16} /><Text style={styles.clearText}>Clear All</Text></Pressable>
              </View>
              {downloads.length > 0 ? downloads.map((download) => <DownloadRow download={download} key={download.id} link={linkMap.get(download.linkId)} onCopy={handleCopy} onDelete={deleteDownload} onDownload={runDownload} onOpen={handleOpen} onSaveOffline={handleSaveOffline} />) : <EmptyState icon="download" text="Select images in Media, or send a link here from the link tools." title="No downloads yet" />}
            </>
          ) : (
            <>
              <View style={styles.listHeader}>
                <Text style={sharedStyles.sectionTitle}>{offlineWebsites.length} saved site{offlineWebsites.length === 1 ? "" : "s"}</Text>
                <View style={styles.offlineSummary}><Ionicons color={colors.success} name="documents" size={15} /><Text style={styles.offlineSummaryText}>{offlinePages} pages</Text></View>
              </View>
              {offlineWebsites.length > 0 ? offlineWebsites.map((website) => <OfflineSiteRow key={website.id} onBrowse={handleBrowseOffline} onDelete={setPendingOfflineDelete} website={website} />) : <EmptyState icon="cloud-offline" text="Run a Website Mirror crawl to save a site you can read without internet." title="No offline sites yet" />}
            </>
          )}
        </ScrollView>
        <ConfirmModal confirmLabel="Clear downloads" destructive message="Remove every tracked download from this device? This does not delete files outside the app sandbox." onCancel={() => setClearVisible(false)} onConfirm={handleClear} title="Clear download history" visible={clearVisible} />
        <ConfirmModal confirmLabel="Delete offline site" destructive message={pendingOfflineDelete ? `Remove ${pendingOfflineDelete.domain} and its saved pages from this device?` : "Remove this offline site?"} onCancel={() => setPendingOfflineDelete(null)} onConfirm={handleDeleteOffline} title="Delete offline site" visible={Boolean(pendingOfflineDelete)} />
        <ToastBanner message={toast} />
      </View>
    </ScreenState>
  );
}

function StorageStat({ icon, label, value, color }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; value: string; color: string }) {
  return <View style={[styles.storageStat, { backgroundColor: `${color}12`, borderColor: `${color}30` }]}><View style={[styles.storageIcon, { backgroundColor: `${color}26` }]}><Ionicons color={color} name={icon} size={16} /></View><Text numberOfLines={1} style={styles.storageValue}>{value}</Text><Text numberOfLines={1} style={styles.storageLabel}>{label}</Text></View>;
}

function TabButton({ active, icon, label, badge, onPress }: { active: boolean; icon: ComponentProps<typeof Ionicons>["name"]; label: string; badge: number; onPress: () => void }) {
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.tab, active && styles.tabActive]}><Ionicons color={active ? "#FFFFFF" : colors.muted} name={icon} size={16} /><Text numberOfLines={1} style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>{badge > 0 ? <View style={styles.tabBadge}><Text style={styles.tabBadgeText}>{badge}</Text></View> : null}</Pressable>;
}

function EmptyState({ icon, title, text }: { icon: ComponentProps<typeof Ionicons>["name"]; title: string; text: string }) {
  return <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons color={colors.cyan} name={icon} size={30} /></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View>;
}

function OfflineSiteRow({ website, onBrowse, onDelete }: { website: OfflineWebsite; onBrowse: (website: OfflineWebsite) => void; onDelete: (website: OfflineWebsite) => void }) {
  const browse = useCallback(() => onBrowse(website), [onBrowse, website]);
  const deleteSite = useCallback(() => onDelete(website), [onDelete, website]);
  return (
    <View style={[sharedStyles.card, styles.offlineSiteRow]}>
      <View style={styles.offlineTop}>
        <View style={styles.offlineSiteIcon}><Ionicons color={colors.success} name="globe" size={22} /></View>
        <View style={styles.flex}><Text numberOfLines={1} style={styles.offlineDomain}>{website.domain}</Text><Text numberOfLines={1} style={styles.offlineSiteTitle}>{website.siteTitle}</Text></View>
      </View>
      <Text style={styles.meta}>{website.totalPages} page{website.totalPages === 1 ? "" : "s"} · {formatBytes(website.totalSizeBytes / 1024)} · {formatDate(website.savedAt)}</Text>
      <View style={styles.rowButtons}>
        <Pressable accessibilityRole="button" onPress={browse} style={[styles.pillButton, { backgroundColor: colors.success }]}><Ionicons color="#FFFFFF" name="book" size={16} /><Text style={styles.pillButtonText}>Read Offline</Text></Pressable>
        <Pressable accessibilityLabel={`Delete offline ${website.domain}`} accessibilityRole="button" onPress={deleteSite} style={[styles.pillButton, { backgroundColor: `${colors.error}26` }]}><Ionicons color={colors.error} name="trash" size={16} /><Text style={[styles.pillButtonText, { color: colors.error }]}>Delete</Text></Pressable>
      </View>
    </View>
  );
}

function DownloadRow({ download, link, onOpen, onCopy, onDelete, onDownload, onSaveOffline }: { download: DownloadRecord; link?: DiscoveredLink; onOpen: (download: DownloadRecord) => void; onCopy: (download: DownloadRecord) => void; onDelete: (id: string) => void; onDownload: (link: DiscoveredLink) => Promise<void>; onSaveOffline: (download: DownloadRecord) => Promise<void> }) {
  const retry = useCallback(() => { if (link) void onDownload(link); }, [link, onDownload]);
  const isImage = download.fileType === "Images";
  const statusColor = download.status === "Completed" ? colors.success : download.status === "Failed" ? colors.error : colors.warning;
  const canSaveOffline = download.fileType === "Code" || download.fileType === "Link";
  return (
    <View style={[sharedStyles.card, styles.downloadRow]}>
      <View style={styles.downloadTop}>
        {isImage && link ? <Image contentFit="cover" source={link.url} style={styles.thumbnail} /> : <View style={styles.fileIcon}><Ionicons color={colors.cyan} name="document" size={22} /></View>}
        <View style={styles.flex}>
          <Text numberOfLines={1} style={styles.fileName}>{download.fileName}</Text>
          <Text numberOfLines={1} style={styles.url}>{download.url}</Text>
          <View style={styles.metaRow}>
            <View style={[styles.statusTag, { backgroundColor: `${statusColor}1F` }]}><Text style={[styles.status, { color: statusColor }]}>{download.status}</Text></View>
            <Text style={styles.meta}>{formatBytes(download.fileSizeKb)}</Text>
            <Text style={styles.meta}>{formatDate(download.downloadedAt)}</Text>
          </View>
          {download.status === "Failed" && download.error ? <Text numberOfLines={2} style={styles.rowError}>{download.error}</Text> : null}
        </View>
      </View>
      <View style={styles.rowActions}>
        <IconAction color={colors.accent} icon="open" label="Open downloaded file" onPress={() => onOpen(download)} />
        <IconAction color={colors.cyan} icon="copy" label="Copy downloaded file link" onPress={() => onCopy(download)} />
        {canSaveOffline && download.status === "Completed" ? <IconAction color={colors.success} icon="cloud-download" label="Save downloaded page for offline reading" onPress={() => void onSaveOffline(download)} /> : null}
        {download.status === "Failed" && link ? <IconAction color={colors.warning} icon="refresh" label="Retry download" onPress={retry} /> : null}
        <IconAction color={colors.error} icon="trash" label="Delete download" onPress={() => onDelete(download.id)} />
      </View>
    </View>
  );
}

function IconAction({ icon, label, color, onPress }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; color: string; onPress: () => void }) {
  return <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={onPress} style={[styles.iconButton, { backgroundColor: `${color}1F` }]}><Ionicons color={color} name={icon} size={18} /></Pressable>;
}

const styles = StyleSheet.create({
  content: { ...sharedStyles.content, gap: 14, paddingBottom: 42 },
  flex: { flex: 1, minWidth: 0 },
  backButton: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 3, minHeight: 44 },
  backText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 15 },
  storageCard: { gap: 12, padding: 14 },
  storageRow: { flexDirection: "row", gap: 8 },
  storageStat: { borderRadius: 16, borderWidth: 1, flex: 1, gap: 3, minWidth: 0, padding: 12 },
  storageIcon: { alignItems: "center", borderRadius: 10, height: 32, justifyContent: "center", marginBottom: 4, width: 32 },
  storageValue: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18, fontVariant: ["tabular-nums"] },
  storageLabel: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  pathRow: { alignItems: "center", backgroundColor: colors.input, borderRadius: 12, flexDirection: "row", gap: 10, padding: 12 },
  pathLabel: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  pathValue: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, marginTop: 2 },
  tabs: { backgroundColor: colors.card, borderRadius: 16, flexDirection: "row", gap: 4, padding: 4 },
  tab: { alignItems: "center", borderRadius: 12, flex: 1, flexDirection: "row", gap: 6, justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  tabActive: { backgroundColor: colors.accent },
  tabText: { color: colors.muted, flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  tabTextActive: { color: "#FFFFFF" },
  tabBadge: { alignItems: "center", backgroundColor: colors.error, borderRadius: 9, height: 18, justifyContent: "center", minWidth: 18, paddingHorizontal: 4 },
  tabBadgeText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 10 },
  fieldLabel: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  pendingCard: { alignItems: "center", flexDirection: "row", gap: 10, padding: 14 },
  pendingUrl: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 16, marginTop: 4 },
  pendingButton: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 12, flexDirection: "row", gap: 5, minHeight: 44, paddingHorizontal: 12 },
  pendingButtonText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  folderCard: { gap: 10, padding: 14 },
  folderRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  saveButton: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 12, height: 48, justifyContent: "center", width: 48 },
  offlineSummary: { alignItems: "center", flexDirection: "row", gap: 5 },
  offlineSummaryText: { color: colors.success, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  offlineSiteRow: { gap: 10, padding: 14 },
  offlineTop: { alignItems: "center", flexDirection: "row", gap: 12 },
  offlineSiteIcon: { alignItems: "center", backgroundColor: `${colors.success}26`, borderRadius: 14, height: 44, justifyContent: "center", width: 44 },
  offlineDomain: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  offlineSiteTitle: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  rowButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pillButton: { alignItems: "center", borderRadius: 12, flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 14 },
  pillButtonText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  listHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  clearButton: { alignItems: "center", backgroundColor: `${colors.error}1F`, borderRadius: 12, flexDirection: "row", gap: 5, minHeight: 44, paddingHorizontal: 12 },
  clearText: { color: colors.error, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  disabled: { opacity: 0.4 },
  downloadRow: { gap: 10, padding: 12 },
  downloadTop: { alignItems: "center", flexDirection: "row", gap: 12 },
  thumbnail: { backgroundColor: colors.input, borderRadius: 12, height: 64, width: 64 },
  fileIcon: { alignItems: "center", backgroundColor: `${colors.cyan}26`, borderRadius: 12, height: 64, justifyContent: "center", width: 64 },
  fileName: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  url: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, marginTop: 2 },
  rowError: { color: "#FFB3C1", fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, lineHeight: 15, marginTop: 6 },
  metaRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  statusTag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  status: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  meta: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
  rowActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  iconButton: { alignItems: "center", borderRadius: 12, height: 44, justifyContent: "center", width: 44 },
  empty: { alignItems: "center", gap: 9, paddingVertical: 48 },
  emptyIcon: { alignItems: "center", backgroundColor: `${colors.cyan}26`, borderRadius: 32, height: 64, justifyContent: "center", width: 64 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 17 },
  emptyText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19, maxWidth: 320, textAlign: "center" },
});
