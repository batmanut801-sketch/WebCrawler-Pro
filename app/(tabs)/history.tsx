import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AppHeader } from "@/components/AppHeader";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ManualLinkModal } from "@/components/ManualLinkModal";
import { ScreenState } from "@/components/ScreenState";
import { ToastBanner } from "@/components/ToastBanner";
import { colors, sharedStyles } from "@/constants/theme";
import { getOfflineDomain } from "@/lib/offline";
import { crawlStatusLabel, formatDate } from "@/lib/utils";
import type { CrawlSession, OfflineWebsite } from "@/store/types";
import { getStats, useAppStore } from "@/store/useAppStore";

export default function HistoryScreen() {
  const sessions = useAppStore((state) => state.sessions);
  const offlineWebsites = useAppStore((state) => state.offlineWebsites);
  const deleteSession = useAppStore((state) => state.deleteSession);
  const clearSessions = useAppStore((state) => state.clearSessions);
  const addManualLink = useAppStore((state) => state.addManualLink);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<CrawlSession | null>(null);
  const [clearConfirmVisible, setClearConfirmVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [manualLinkVisible, setManualLinkVisible] = useState(false);
  const stats = useMemo(() => getStats(sessions), [sessions]);
  const filteredSessions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return sessions.filter((session) => !normalized || session.targetUrl.toLowerCase().includes(normalized));
  }, [query, sessions]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 2400);
  }, []);

  const handleOpenSession = useCallback((sessionId: string) => {
    router.push({ pathname: "/crawl-detail", params: { sessionId } });
  }, []);
  const handleOpenOffline = useCallback((website: OfflineWebsite) => {
    router.push({ pathname: "/offline-reader", params: { websiteId: website.id, pageUrl: website.rootUrl } });
  }, []);

  const handleDelete = useCallback(() => {
    if (!pendingDelete) return;
    deleteSession(pendingDelete.id);
    setPendingDelete(null);
    showToast("Crawl removed from the local index");
  }, [deleteSession, pendingDelete, showToast]);

  const handleClearAll = useCallback(() => {
    clearSessions();
    setClearConfirmVisible(false);
    showToast("History cleared");
  }, [clearSessions, showToast]);
  const handleManualLink = useCallback((input: Parameters<typeof addManualLink>[0]) => {
    addManualLink(input);
    setManualLinkVisible(false);
    showToast("Manual link added to the local index");
  }, [addManualLink, showToast]);

  return (
    <ScreenState>
      <View style={sharedStyles.screen}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <AppHeader
            badge={<Pressable accessibilityLabel="Add link" accessibilityRole="button" onPress={() => setManualLinkVisible(true)} style={styles.addButton}><Ionicons color="#FFFFFF" name="add" size={24} /></Pressable>}
            eyebrow="Workspace / Crawl Log"
            icon="time"
            subtitle="Every crawl stays searchable on this device."
            tint={colors.indigo}
            title="History"
          />
          <View style={styles.summaryRow}>
            <SummaryStat color={colors.accent} icon="layers" label="Sessions" value={String(sessions.length)} />
            <SummaryStat color={colors.cyan} icon="link" label="Links" value={String(stats.links)} />
            <SummaryStat color={colors.violet} icon="images" label="Media" value={String(stats.media)} />
          </View>
          <View style={styles.toolbar}>
            <View style={styles.searchWrap}><Ionicons color={colors.muted} name="search" size={18} /><TextInput accessibilityLabel="Search crawl history" onChangeText={setQuery} placeholder="Search websites" placeholderTextColor={colors.muted} style={styles.searchInput} value={query} /></View>
            <Pressable accessibilityLabel="Clear all history" accessibilityRole="button" disabled={sessions.length === 0} onPress={() => setClearConfirmVisible(true)} style={[styles.clearButton, sessions.length === 0 && styles.disabledButton]}><Ionicons color={colors.error} name="trash" size={18} /></Pressable>
          </View>
          {filteredSessions.length > 0 ? filteredSessions.map((session) => <SessionCard key={session.id} offlineWebsite={offlineWebsites.find((website) => website.domain === getOfflineDomain(session.targetUrl))} onDelete={setPendingDelete} onOpen={handleOpenSession} onOpenOffline={handleOpenOffline} session={session} />) : <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons color={colors.indigo} name="file-tray" size={30} /></View><Text style={styles.emptyTitle}>{sessions.length === 0 ? "No crawls yet" : "No sessions match"}</Text><Text style={styles.emptyText}>{sessions.length === 0 ? "Start a crawl or add a link to build your history." : "Try a different website name."}</Text>{sessions.length === 0 ? <View style={styles.emptyActions}><Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)")} style={sharedStyles.primaryButton}><Ionicons color="#FFFFFF" name="planet" size={17} /><Text style={sharedStyles.primaryButtonText}>Start a crawl</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setManualLinkVisible(true)} style={sharedStyles.ghostButton}><Ionicons color={colors.accentSecondary} name="add" size={17} /><Text style={sharedStyles.ghostButtonText}>Add Link</Text></Pressable></View> : null}</View>}
        </ScrollView>
        <ConfirmModal confirmLabel="Delete session" destructive message="Delete this crawl session from the local index? Its discovered links and asset metadata will be removed." onCancel={() => setPendingDelete(null)} onConfirm={handleDelete} title="Delete crawl session" visible={Boolean(pendingDelete)} />
        <ConfirmModal confirmLabel="Clear history" destructive message="Clear every indexed crawl from this device? This cannot be undone." onCancel={() => setClearConfirmVisible(false)} onConfirm={handleClearAll} title="Clear all history" visible={clearConfirmVisible} />
        <ManualLinkModal onClose={() => setManualLinkVisible(false)} onSave={handleManualLink} visible={manualLinkVisible} />
        <ToastBanner message={toast} />
      </View>
    </ScreenState>
  );
}

function SummaryStat({ value, label, icon, color }: { value: string; label: string; icon: ComponentProps<typeof Ionicons>["name"]; color: string }) {
  return <View style={[sharedStyles.card, styles.summaryStat, { backgroundColor: `${color}12`, borderColor: `${color}30` }]}><View style={[styles.summaryIcon, { backgroundColor: `${color}26` }]}><Ionicons color={color} name={icon} size={16} /></View><Text style={styles.summaryValue}>{value}</Text><Text style={styles.summaryLabel}>{label}</Text></View>;
}

function SessionCard({ session, offlineWebsite, onOpen, onDelete, onOpenOffline }: { session: CrawlSession; offlineWebsite?: OfflineWebsite; onOpen: (sessionId: string) => void; onDelete: (session: CrawlSession) => void; onOpenOffline: (website: OfflineWebsite) => void }) {
  const domain = session.targetUrl.replace(/^https?:\/\//, "").split("/")[0];
  const statusColor = session.statusMessage ? colors.warning : session.status === "Completed" ? colors.success : colors.warning;
  const open = useCallback(() => onOpen(session.id), [onOpen, session.id]);
  const deleteItem = useCallback(() => onDelete(session), [onDelete, session]);
  const readOffline = useCallback(() => { if (offlineWebsite) onOpenOffline(offlineWebsite); }, [offlineWebsite, onOpenOffline]);
  return (
    <View style={[sharedStyles.card, styles.sessionCard]}>
      <Pressable accessibilityRole="button" onPress={open} style={styles.sessionMain}>
        <View style={styles.domainRow}>
          <View style={styles.favicon}><Ionicons color={colors.accent} name="globe" size={20} /></View>
          <View style={styles.domainText}><Text numberOfLines={1} style={styles.domain}>{domain}</Text><Text style={styles.date}>{formatDate(session.endTime)} · Depth {session.maxDepth}</Text></View>
          <Ionicons color={colors.muted} name="chevron-forward" size={18} />
        </View>
        <Text numberOfLines={1} style={styles.target}>{session.targetUrl}</Text>
        <View style={styles.breakdown}>
          <View style={[styles.badge, { backgroundColor: `${colors.accent}1F` }]}><Ionicons color={colors.accent} name="link" size={13} /><Text style={[styles.badgeText, { color: colors.accent }]}>{session.stats.totalLinks} links</Text></View>
          <View style={[styles.badge, { backgroundColor: `${colors.violet}1F` }]}><Ionicons color={colors.violet} name="image" size={13} /><Text style={[styles.badgeText, { color: colors.violet }]}>{session.stats.imagesCount} images</Text></View>
          <View style={[styles.badge, { backgroundColor: `${colors.orange}1F` }]}><Ionicons color={colors.orange} name="document-text" size={13} /><Text style={[styles.badgeText, { color: colors.orange }]}>{session.stats.docsCount} docs</Text></View>
        </View>
        <View style={[styles.statusTag, { backgroundColor: `${statusColor}1F` }]}><View style={[styles.statusDot, { backgroundColor: statusColor }]} /><Text numberOfLines={1} style={[styles.statusText, { color: statusColor }]}>{crawlStatusLabel(session.status, session.browserFallbackUsed, session.statusMessage)}</Text></View>
      </Pressable>
      <View style={styles.cardActions}>
        {offlineWebsite ? <Pressable accessibilityRole="button" onPress={readOffline} style={[styles.actionButton, { backgroundColor: `${colors.success}1F` }]}><Ionicons color={colors.success} name="book" size={16} /><Text style={[styles.actionText, { color: colors.success }]}>Read Offline</Text></Pressable> : null}
        <Pressable accessibilityLabel={`Delete ${domain} crawl`} accessibilityRole="button" onPress={deleteItem} style={[styles.actionButton, { backgroundColor: `${colors.error}1F` }]}><Ionicons color={colors.error} name="trash" size={16} /><Text style={[styles.actionText, { color: colors.error }]}>Delete</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...sharedStyles.content, gap: 14, paddingBottom: 42 },
  addButton: { alignItems: "center", backgroundColor: colors.indigo, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  toolbar: { alignItems: "center", flexDirection: "row", gap: 8 },
  searchWrap: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 16, borderWidth: 1, flex: 1, flexDirection: "row", gap: 8, minWidth: 0, paddingHorizontal: 12 },
  searchInput: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_400Regular", fontSize: 14, minHeight: 48 },
  clearButton: { alignItems: "center", backgroundColor: `${colors.error}1F`, borderColor: `${colors.error}45`, borderRadius: 16, borderWidth: 1, height: 50, justifyContent: "center", width: 50 },
  disabledButton: { opacity: 0.4 },
  summaryRow: { flexDirection: "row", gap: 10 },
  summaryStat: { flex: 1, gap: 2, padding: 14 },
  summaryIcon: { alignItems: "center", borderRadius: 12, height: 34, justifyContent: "center", marginBottom: 6, width: 34 },
  summaryValue: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 26, fontVariant: ["tabular-nums"] },
  summaryLabel: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  sessionCard: { overflow: "hidden" },
  sessionMain: { gap: 10, padding: 14 },
  domainRow: { alignItems: "center", flexDirection: "row", gap: 10 },
  favicon: { alignItems: "center", backgroundColor: `${colors.accent}26`, borderRadius: 14, height: 44, justifyContent: "center", width: 44 },
  domainText: { flex: 1, minWidth: 0 },
  domain: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16 },
  date: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, marginTop: 2 },
  target: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11 },
  breakdown: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  badge: { alignItems: "center", borderRadius: 999, flexDirection: "row", gap: 5, paddingHorizontal: 10, paddingVertical: 6 },
  badgeText: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  statusTag: { alignItems: "center", alignSelf: "flex-start", borderRadius: 999, flexDirection: "row", gap: 6, maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 5 },
  statusDot: { borderRadius: 99, height: 6, width: 6 },
  statusText: { flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  cardActions: { borderTopColor: colors.border, borderTopWidth: 1, flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 12, paddingHorizontal: 14 },
  actionButton: { alignItems: "center", borderRadius: 12, flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 14 },
  actionText: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 54 },
  emptyIcon: { alignItems: "center", backgroundColor: `${colors.indigo}26`, borderRadius: 32, height: 64, justifyContent: "center", width: 64 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 17 },
  emptyText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19, maxWidth: 330, textAlign: "center" },
  emptyActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 5 },
});
