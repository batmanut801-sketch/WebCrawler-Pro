import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { AdBlockerModal } from "@/components/AdBlockerModal";
import { AppHeader } from "@/components/AppHeader";
import { BookmarksModal } from "@/components/BookmarksModal";
import { WebViewFetcher } from "@/components/WebViewFetcher";
import { BrowserSolverModal } from "@/components/BrowserSolverModal";
import { Chip } from "@/components/Chip";
import { ClearanceCookiesModal } from "@/components/ClearanceCookiesModal";
import { DeveloperToolsModal } from "@/components/DeveloperToolsModal";
import { DeepParserControl } from "@/components/DeepParserControl";
import { ExcludeLinkModal, ExclusionsModal } from "@/components/ExclusionsModal";
import { LightboxModal } from "@/components/LightboxModal";
import { ManualLinkModal } from "@/components/ManualLinkModal";
import { LinkRow } from "@/components/LinkRow";
import { RatioBuilderModal } from "@/components/RatioBuilderModal";
import { SpeedPresetChips } from "@/components/SpeedPresetChips";
import { ScreenState } from "@/components/ScreenState";
import { ToggleRow } from "@/components/ToggleRow";
import { ToastBanner } from "@/components/ToastBanner";
import { UserAgentBadge } from "@/components/UserAgentBadge";
import { colors, fileTypeMeta, fileTypeOptions, ratioPresets, sharedStyles } from "@/constants/theme";
import { crawlTarget, refetchLink } from "@/lib/crawler";
import { buildFilterRules } from "@/lib/filterEngine";
import type { FilterResult } from "@/lib/filterEngine";
import { downloadLink, getDownloadFileName, getMirrorRelativePath } from "@/lib/downloads";
import { getMirrorFileUri, writeMirrorTextFileAsync } from "@/lib/fileStorage";
import { getExclusionDomain, isUrlExcluded } from "@/lib/exclusions";
import { rewriteMirrorHtml, urlToMirrorPath } from "@/lib/mirrorPaths";
import { createOfflinePage, getOfflineDomain, pageIsReadableOffline } from "@/lib/offline";
import { crawlStatusLabel, formatBytes, formatDuration, getFileType, getHttpStatusText, isRestrictedStatus } from "@/lib/utils";
import type { Bookmark, CrawlMode, CrawlSession, CrawlStatus, CustomRatioProfile, DiscoveredLink, OfflineWebsite } from "@/store/types";
import { findClearanceCookie, normalizeClearanceDomain, useAppStore } from "@/store/useAppStore";

export default function CrawlerScreen() {
  const params = useLocalSearchParams<{ targetUrl?: string | string[] }>();
  const sessions = useAppStore((state) => state.sessions);
  const activeSessionId = useAppStore((state) => state.activeSessionId);
  const settings = useAppStore((state) => state.settings);
  const activeUserAgent = useAppStore((state) => state.userAgents.find((agent) => agent.id === state.settings.activeUserAgentId));
  const startSession = useAppStore((state) => state.startSession);
  const appendLink = useAppStore((state) => state.appendLink);
  const appendLinks = useAppStore((state) => state.appendLinks);
  const recordFilterChecks = useAppStore((state) => state.recordFilterChecks);
  const filterChecksRef = useRef<FilterResult[]>([]);
  const updateSession = useAppStore((state) => state.updateSession);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const addManualLink = useAppStore((state) => state.addManualLink);
  const addDownload = useAppStore((state) => state.addDownload);
  const updateDownload = useAppStore((state) => state.updateDownload);
  const saveCustomRatio = useAppStore((state) => state.saveCustomRatio);
  const clearSessions = useAppStore((state) => state.clearSessions);
  const clearDownloads = useAppStore((state) => state.clearDownloads);
  const offlineWebsites = useAppStore((state) => state.offlineWebsites);
  const saveWebsiteForOffline = useAppStore((state) => state.saveWebsiteForOffline);
  const exclusions = useAppStore((state) => state.exclusions);
  const addExclusion = useAppStore((state) => state.addExclusion);
  const removeExclusion = useAppStore((state) => state.removeExclusion);
  const clearExclusions = useAppStore((state) => state.clearExclusions);
  const setSessionCookies = useAppStore((state) => state.setSessionCookies);
  const setCustomHeaders = useAppStore((state) => state.setCustomHeaders);
  const filterStats = useAppStore((state) => state.stats);
  const isShieldActive = useAppStore((state) => state.isShieldActive);
  const blockAds = useAppStore((state) => state.blockAds);
  const blockTrackers = useAppStore((state) => state.blockTrackers);
  const blockPopups = useAppStore((state) => state.blockPopups);
  const customRules = useAppStore((state) => state.customRules);
  const blockPolicy = useAppStore((state) => state.blockPolicy);
  const bookmarks = useAppStore((state) => state.bookmarks);
  const addBookmark = useAppStore((state) => state.addBookmark);
  const removeBookmark = useAppStore((state) => state.removeBookmark);
  const activeSession = sessions.find((session) => session.id === activeSessionId);
  const targetParam = Array.isArray(params.targetUrl) ? params.targetUrl[0] : params.targetUrl;
  const [targetUrl, setTargetUrl] = useState(targetParam ?? (activeSession?.targetUrl?.startsWith("http") ? activeSession.targetUrl : ""));
  const [selectedFileTypes, setSelectedFileTypes] = useState<string[]>(["Images", "Documents", "Code"]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [previewLink, setPreviewLink] = useState<DiscoveredLink | null>(null);
  const [ratioBuilderVisible, setRatioBuilderVisible] = useState(false);
  const [manualLinkVisible, setManualLinkVisible] = useState(false);
  const [developerLink, setDeveloperLink] = useState<DiscoveredLink | null>(null);
  const [solverVisible, setSolverVisible] = useState(false);
  const [solverTargetUrl, setSolverTargetUrl] = useState("");
  const [menuVisible, setMenuVisible] = useState(false);
  const [clearanceVisible, setClearanceVisible] = useState(false);
  const [clearanceDomain, setClearanceDomain] = useState("");
  const clearanceCookies = useAppStore((state) => state.clearanceCookies);
  const [adBlockerVisible, setAdBlockerVisible] = useState(false);
  const [bookmarksVisible, setBookmarksVisible] = useState(false);
  const [exclusionsVisible, setExclusionsVisible] = useState(false);
  const [excludeLink, setExcludeLink] = useState<DiscoveredLink | null>(null);
  const [bookmarkToEdit, setBookmarkToEdit] = useState<Bookmark | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [now, setNow] = useState(0);
  const [filterBlockedBaseline, setFilterBlockedBaseline] = useState(filterStats.totalBlocked);
  const abortRef = useRef<AbortController | null>(null);
  const pausedRef = useRef(false);
  const mirroredUrlsRef = useRef<Set<string>>(new Set());

  const filterRules = useMemo(() => buildFilterRules({ isShieldActive, blockAds, blockTrackers, blockPopups, customRules }), [blockAds, blockPopups, blockTrackers, customRules, isShieldActive]);

  useEffect(() => {
    if (!targetParam) return;
    const timeout = setTimeout(() => setTargetUrl(targetParam), 0);
    return () => clearTimeout(timeout);
  }, [targetParam]);

  useEffect(() => {
    if (activeSession?.status !== "Crawling" && activeSession?.status !== "Paused") return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeSession?.status]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(timeout);
  }, [toast]);

  const displayLinks = useMemo(() => {
    const links = activeSession?.links ?? [];
    const normalized = query.trim().toLowerCase();
    if (!normalized) return links;
    return links.filter((link) => [link.url, link.fileType, link.title ?? "", link.anchorText ?? ""].some((value) => value.toLowerCase().includes(normalized)));
  }, [activeSession?.links, query]);

  const bookmarkedUrls = useMemo(() => new Set(bookmarks.map((bookmark) => bookmark.url)), [bookmarks]);
  const normalizedTargetUrl = useMemo(() => {
    try {
      const parsed = new URL(targetUrl.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
    } catch {
      return "";
    }
  }, [targetUrl]);
  const targetHasClearance = useMemo(() => Boolean(normalizedTargetUrl && findClearanceCookie(clearanceCookies, normalizedTargetUrl)), [clearanceCookies, normalizedTargetUrl]);
  const openClearance = useCallback((urlOrDomain?: string) => {
    const source = urlOrDomain || normalizedTargetUrl || targetUrl || activeSession?.targetUrl || "";
    setClearanceDomain(normalizeClearanceDomain(source));
    setClearanceVisible(true);
  }, [activeSession?.targetUrl, normalizedTargetUrl, targetUrl]);


  const allSelected = selectedFileTypes.length === fileTypeOptions.length;
  const toggleFileType = useCallback((fileType: string) => {
    if (fileType === "All") {
      setSelectedFileTypes(allSelected ? [] : [...fileTypeOptions]);
      return;
    }
    setSelectedFileTypes((current) => current.includes(fileType) ? current.filter((item) => item !== fileType) : [...current, fileType]);
  }, [allSelected]);

  const showToast = useCallback((message: string) => setToast(message), []);
  const bookmarkLink = useCallback((url: string, title?: string) => {
    const normalizedUrl = url.trim();
    const existing = bookmarks.find((bookmark) => bookmark.url === normalizedUrl);
    if (existing) {
      removeBookmark(existing.id);
      showToast("Bookmark removed");
      return;
    }
    let fallbackTitle = normalizedUrl;
    try {
      fallbackTitle = new URL(normalizedUrl).hostname;
    } catch {
      // The store rejects invalid URLs; keep the original value for its error-safe path.
    }
    addBookmark(title?.trim() || fallbackTitle, normalizedUrl);
    showToast("Link bookmarked");
  }, [addBookmark, bookmarks, removeBookmark, showToast]);
  const handleTargetBookmark = useCallback(() => {
    try {
      const parsed = new URL(targetUrl.trim());
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Unsupported protocol");
      const existing = bookmarks.find((bookmark) => bookmark.url === parsed.toString());
      if (existing) {
        setBookmarkToEdit(existing);
        setBookmarksVisible(true);
        return;
      }
      addBookmark(parsed.hostname, parsed.toString());
      showToast("Target bookmarked");
    } catch (bookmarkError) {
      console.error("Could not bookmark crawler target", bookmarkError);
      setError("Enter a complete http:// or https:// URL before bookmarking the target.");
    }
  }, [addBookmark, bookmarks, showToast, targetUrl]);
  const handleBookmarkLink = useCallback((link: DiscoveredLink) => bookmarkLink(link.url, link.title ?? link.anchorText), [bookmarkLink]);
  const handleCrawlBookmark = useCallback((url: string) => {
    setTargetUrl(url);
    setBookmarksVisible(false);
    setBookmarkToEdit(null);
    showToast("Bookmark loaded into the crawler target");
  }, [showToast]);
  const keywordText = settings.targetKeywords.join(", ");
  const handleKeywords = useCallback((value: string) => {
    updateSettings({ targetKeywords: value.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean).filter((item, index, all) => all.indexOf(item) === index) });
  }, [updateSettings]);
  const toggleDeepFileParser = useCallback(() => {
    updateSettings({ deepFileParserEnabled: !settings.deepFileParserEnabled });
  }, [settings.deepFileParserEnabled, updateSettings]);

  const handleMirrorDownload = useCallback(async (link: DiscoveredLink) => {
    try {
       const fileName = getDownloadFileName(link);
       const mirrorPath = getMirrorRelativePath(link);
       const downloadId = addDownload({ linkId: link.id, url: link.url, fileName, fileType: link.fileType, fileSizeKb: link.fileSizeKb, outputPath: getMirrorFileUri(settings.outputFolder, mirrorPath), status: "Downloading" });
      try {
        const result = await downloadLink(link, settings.outputFolder, true, useAppStore.getState().sessions.find((item) => item.id === useAppStore.getState().activeSessionId)?.targetUrl ?? "");
        updateDownload(downloadId, { status: "Completed", localUri: result.localUri, fileSizeKb: result.fileSizeKb });
      } catch {
        updateDownload(downloadId, { status: "Failed", error: "The asset could not be saved from the target." });
      }
    } catch {
      setError("The mirror download could not be started.");
    }
  }, [addDownload, settings.outputFolder, updateDownload]);

  const handleStart = useCallback(async (requestedTargetUrl?: string, sessionOverride?: { sessionCookies?: string; customHeaders?: Record<string, string> }) => {
    setError(null);
    const requestedUrl = (requestedTargetUrl ?? targetUrl).trim();
    if (!requestedUrl) {
      setError("Please enter a valid website address like https://example.com");
      showToast("Enter a website address first");
      return;
    }
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(requestedUrl) ? requestedUrl : `https://${requestedUrl}`;
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(withScheme);
      if ((parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") || !parsedUrl.hostname.includes(".")) throw new Error("Unsupported URL");
    } catch {
      setError("Please enter a valid website address like https://example.com");
      showToast("That website address is not valid");
      return;
    }
    setTargetUrl(parsedUrl.toString());
    if (selectedFileTypes.length === 0) {
      setError("Select at least one file type before starting.");
      return;
    }
    let createdSessionId: string | null = null;
    const controller = new AbortController();
    try {
      const userAgent = activeUserAgent?.value ?? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
      const sessionCookies = sessionOverride?.sessionCookies ?? settings.sessionCookies ?? "";
      const customHeaders = sessionOverride?.customHeaders ?? settings.customHeaders ?? {};
      const targetKeywords = keywordText.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean).filter((item, index, all) => all.indexOf(item) === index);
      if (settings.matchKeywordsOnly && targetKeywords.length === 0) {
        setError("Add at least one target keyword before using Match Keywords Only.");
        return;
      }
      createdSessionId = startSession({ targetUrl: parsedUrl.toString(), maxDepth: settings.maxDepth, fileTypes: selectedFileTypes, userAgent, crawlMode: settings.crawlMode, targetKeywords, matchKeywordsOnly: settings.matchKeywordsOnly });
      setFilterBlockedBaseline(filterStats.totalBlocked);
      const sessionId = createdSessionId;
      pausedRef.current = false;
      mirroredUrlsRef.current = new Set();
      abortRef.current = controller;
      const crawlResult = await crawlTarget({
        targetUrl: parsedUrl.toString(),
        maxDepth: settings.maxDepth,
        fileTypes: selectedFileTypes,
        requestDelayMs: settings.requestDelayMs,
        concurrency: settings.concurrency,
        userAgent,
        sessionCookies,
        customHeaders,
        crawlMode: settings.crawlMode,
        targetKeywords,
        matchKeywordsOnly: settings.matchKeywordsOnly,
        signal: controller.signal,
        shouldPause: () => pausedRef.current,
          onProgress: (link) => appendLink(sessionId, link),
          onLinksBatch: (links) => {
            const { exclusions } = useAppStore.getState();
            const allowed = links.filter((link) => !isUrlExcluded(link.url, exclusions));
            appendLinks(sessionId, allowed);
            if (settings.crawlMode === "mirror") allowed.filter((link) => !link.isBlocked).forEach((link) => {
              if (mirroredUrlsRef.current.has(link.url)) return;
              mirroredUrlsRef.current.add(link.url);
              void handleMirrorDownload(link);
            });
          },
          onQueueProgress: (progress) => {
            const checks = filterChecksRef.current;
            filterChecksRef.current = [];
            recordFilterChecks(checks);
            updateSession(sessionId, { progress });
          },
          onPage: (page) => {
            const currentSession = useAppStore.getState().sessions.find((session) => session.id === sessionId);
            const shouldSave = currentSession?.crawlMode === "mirror" || pageIsReadableOffline(page.url, page.mimeType) || getFileType(page.url) === "Code";
            if (!currentSession || !shouldSave) return;
            if (currentSession.crawlMode === "mirror" && Platform.OS !== "web" && pageIsReadableOffline(page.url, page.mimeType)) {
              const seedHost = getOfflineDomain(currentSession.targetUrl);
              const rewritten = rewriteMirrorHtml(page.html, page.url, (absolute) => { const host = getOfflineDomain(absolute); return host === seedHost || host.endsWith(`.${seedHost}`); });
              writeMirrorTextFileAsync(rewritten, useAppStore.getState().settings.outputFolder, urlToMirrorPath(page.url)).catch((writeError: unknown) => console.error("Could not write mirrored page", writeError));
            }
            saveWebsiteForOffline(currentSession, [createOfflinePage({ url: page.url, html: page.html, domain: getOfflineDomain(page.url), depth: page.depth, isSeed: page.depth === 1 })]);
          },
          filterRules,
         isShieldActive,
          blockPolicy,
           onFilterCheck: ({ result }) => { filterChecksRef.current.push(result); },
           deepFileParserEnabled: settings.deepFileParserEnabled,
           getExclusionRules: () => useAppStore.getState().exclusions,
           getStayOnSeedDomain: () => useAppStore.getState().settings.stayOnSeedDomain,
         });
      if (!controller.signal.aborted && createdSessionId) {
        updateSession(createdSessionId, { status: "Completed", statusMessage: crawlResult.statusMessage, endTime: Date.now(), browserFallbackUsed: crawlResult.usedBrowserFallback });
        showToast(crawlResult.statusMessage ?? (crawlResult.usedBrowserFallback ? "Completed in Browser Mode" : "Crawl completed and indexed"));
      }
    } catch (crawlError) {
      if (!controller.signal.aborted) {
        const message = crawlError instanceof Error ? crawlError.message : "The crawl could not be completed.";
        setError(message);
        if (createdSessionId ?? activeSessionId) updateSession(createdSessionId ?? activeSessionId, { status: "Stopped", endTime: Date.now() });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      pausedRef.current = false;
    }
  }, [activeSessionId, activeUserAgent, appendLink, blockPolicy, filterRules, filterStats.totalBlocked, handleMirrorDownload, isShieldActive, keywordText, appendLinks, recordFilterChecks, saveWebsiteForOffline, selectedFileTypes, settings.crawlMode, settings.customHeaders, settings.deepFileParserEnabled, settings.matchKeywordsOnly, settings.maxDepth, settings.requestDelayMs, settings.concurrency, settings.sessionCookies, showToast, startSession, targetUrl, updateSession]);

  const handlePause = useCallback(() => {
    if (!activeSession || activeSession.status === "Completed" || activeSession.status === "Stopped") return;
    pausedRef.current = !pausedRef.current;
    updateSession(activeSession.id, { status: pausedRef.current ? "Paused" : "Crawling" });
  }, [activeSession, updateSession]);

  const handleStop = useCallback(() => {
    if (!activeSession || activeSession.status === "Completed" || activeSession.status === "Stopped") return;
    abortRef.current?.abort();
    abortRef.current = null;
    pausedRef.current = false;
    updateSession(activeSession.id, { status: "Stopped", endTime: Date.now() });
    setNow(Date.now());
    showToast("Crawl stopped and indexed");
  }, [activeSession, showToast, updateSession]);

  const handlePreview = useCallback((link: DiscoveredLink) => {
    setPreviewLink(link);
  }, []);
  const handleManualLink = useCallback((input: Parameters<typeof addManualLink>[0]) => {
    addManualLink(input, activeSessionId || undefined);
    setManualLinkVisible(false);
    showToast("Manual link added to the local index");
  }, [activeSessionId, addManualLink, showToast]);
  const handleDownload = useCallback((link: DiscoveredLink) => {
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
  const openSolver = useCallback((candidateUrl?: string) => {
    const nextUrl = (candidateUrl?.trim() || targetUrl.trim() || activeSession?.targetUrl || "").trim();
    try {
      const parsedUrl = new URL(nextUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") throw new Error("Unsupported URL protocol");
      setSolverTargetUrl(parsedUrl.toString());
      setSolverVisible(true);
    } catch {
      setError("Enter a complete http:// or https:// target URL before opening Browser Solver.");
    }
  }, [activeSession?.targetUrl, targetUrl]);
  const handleSolveLink = useCallback((link: DiscoveredLink) => openSolver(link.url), [openSolver]);
  const handleApplySession = useCallback((cookies: string, headers: Record<string, string>) => {
    setSessionCookies(cookies);
    setCustomHeaders(headers);
    setSolverVisible(false);
    setTargetUrl(solverTargetUrl);
    void handleStart(solverTargetUrl, { sessionCookies: cookies, customHeaders: headers });
    showToast("Session applied and crawl retry started");
  }, [handleStart, setCustomHeaders, setSessionCookies, showToast, solverTargetUrl]);
  const handleSaveRatio = useCallback((ratio: CustomRatioProfile) => {
    saveCustomRatio(ratio);
    setRatioBuilderVisible(false);
    showToast(`Saved ${ratio.label}`);
  }, [saveCustomRatio, showToast]);
  const requestExclude = useCallback((link: DiscoveredLink) => {
    setDeveloperLink(null);
    setExcludeLink(link);
  }, []);
  const closeExclude = useCallback(() => setExcludeLink(null), []);
  const excludeExact = useCallback(() => {
    const link = excludeLink;
    if (!link) return;
    addExclusion(link.url);
    setExcludeLink(null);
    showToast("URL excluded and removed from the live index");
  }, [addExclusion, excludeLink, showToast]);
  const excludeDomain = useCallback(() => {
    const link = excludeLink;
    const domain = link ? getExclusionDomain(link.url) : undefined;
    if (!domain) {
      setError("This link does not have a valid domain to exclude.");
      setExcludeLink(null);
      return;
    }
    addExclusion(domain);
    setExcludeLink(null);
    showToast(`${domain} and its subdomains excluded`);
  }, [addExclusion, excludeLink, showToast]);

  const status: CrawlStatus = activeSession?.status ?? "Idle";
  const browserFallbackUsed = Boolean(activeSession?.browserFallbackUsed);
  const depthReached = activeSession?.links.reduce((max, link) => Math.max(max, link.depth), 0) ?? 0;
  const elapsed = formatDuration(activeSession?.startTime, activeSession?.endTime ?? now);
  const blockedInSession = activeSession ? Math.max(0, filterStats.totalBlocked - filterBlockedBaseline) : filterStats.totalBlocked;
  const activeOfflineWebsite = useMemo(() => {
    if (!activeSession) return undefined;
    const domain = getOfflineDomain(activeSession.targetUrl);
    return offlineWebsites.find((website) => website.domain === domain);
  }, [activeSession, offlineWebsites]);

  const renderLink = ({ item }: { item: DiscoveredLink }) => <LinkRow bookmarked={bookmarkedUrls.has(item.url)} link={item} onBookmark={handleBookmarkLink} onExclude={requestExclude} onInspect={setDeveloperLink} onPreview={handlePreview} onSolve={handleSolveLink} onToast={showToast} />;

  const isRunning = status === "Crawling" || status === "Paused";
  const targetBookmarked = Boolean(normalizedTargetUrl && bookmarks.some((bookmark) => bookmark.url === normalizedTargetUrl));

  return (
    <ScreenState>
      <View style={sharedStyles.screen}>
        <FlatList
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          data={displayLinks}
          initialNumToRender={10}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(link) => link.id}
          maxToRenderPerBatch={10}
          removeClippedSubviews={Platform.OS !== "web"}
          renderItem={renderLink}
          windowSize={5}
          ListEmptyComponent={<EmptyLinks isCrawling={status === "Crawling"} />}
          ListHeaderComponent={<View style={styles.listHeader}>
          <AppHeader
            badge={<Pressable accessibilityLabel="Open menu" accessibilityRole="button" onPress={() => setMenuVisible(true)} style={styles.menuButton}><Ionicons color={colors.textSecondary} name="ellipsis-horizontal" size={20} /></Pressable>}
            eyebrow="Chrome / Workspace"
            icon="planet"
            subtitle="Find every link, image and file on any website."
            title="Crawler"
          />
          <View style={styles.pillRow}>
            <HeaderPill color={colors.accent} icon="bookmarks" label={`Bookmarks (${bookmarks.length})`} onPress={() => setBookmarksVisible(true)} />
            <HeaderPill color={isShieldActive ? colors.success : colors.muted} icon="shield-checkmark" label="Ad Shield" onPress={() => setAdBlockerVisible(true)} />
            <HeaderPill color={colors.violet} icon="add-circle" label="Add Link" onPress={() => setManualLinkVisible(true)} />
            <HeaderPill color={colors.cyan} icon="download" label="Downloads" onPress={() => router.push("/download-manager")} />
          </View>

          <View style={[sharedStyles.card, styles.card]}>
            <View style={styles.omnibox}>
              <View style={styles.globeGlow}><Ionicons color={colors.accent} name="globe" size={20} /></View>
              <TextInput accessibilityLabel="Target URL" autoCapitalize="none" autoCorrect={false} keyboardType="url" onChangeText={setTargetUrl} onSubmitEditing={() => void handleStart()} placeholder="Enter a website, e.g. https://example.com" placeholderTextColor={colors.muted} returnKeyType="go" style={styles.omniboxInput} value={targetUrl} />
              {targetUrl ? <Pressable accessibilityLabel="Clear target URL" accessibilityRole="button" onPress={() => setTargetUrl("")} style={styles.omniIcon}><Ionicons color={colors.muted} name="close-circle" size={20} /></Pressable> : null}
              <Pressable accessibilityLabel={targetBookmarked ? "Edit bookmark" : "Bookmark target"} accessibilityRole="button" onPress={handleTargetBookmark} style={styles.omniIcon}><Ionicons color={targetBookmarked ? colors.warning : colors.muted} name={targetBookmarked ? "star" : "star-outline"} size={19} /></Pressable>
            </View>

            <Pressable accessibilityLabel="Clearance Cookies" accessibilityRole="button" onPress={() => openClearance()} style={[styles.clearanceChip, targetHasClearance && styles.clearanceChipActive]}>
              <Ionicons color={targetHasClearance ? colors.success : colors.orange} name="shield-checkmark" size={16} />
              <Text style={styles.clearanceChipText}>Clearance Cookies</Text>
              {targetHasClearance ? <View style={styles.clearanceBadge}><Text style={styles.clearanceBadgeText}>Active</Text></View> : null}
            </Pressable>

            <Text style={styles.fieldLabel}>What should we find?</Text>
            <View style={styles.optionList}>
              {[...fileTypeOptions, "All"].map((fileType, index) => {
                const meta = fileTypeMeta[fileType];
                const selected = fileType === "All" ? allSelected : selectedFileTypes.includes(fileType);
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    key={fileType}
                    onPress={() => toggleFileType(fileType)}
                    style={({ pressed }) => [styles.optionRow, index > 0 && styles.optionRowDivider, pressed && styles.optionRowPressed]}
                  >
                    <Text style={styles.optionEmoji}>{meta.emoji}</Text>
                    <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{fileType}</Text>
                    {selected ? <Ionicons color={meta.color} name="checkmark" size={17} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.depthHeading}>
              <Text style={styles.fieldLabel}>Crawl depth</Text>
              <View style={styles.depthBadge}><Text style={styles.depthValue}>Depth: {settings.maxDepth} {settings.maxDepth === 1 ? "level" : "levels"}</Text></View>
            </View>
            <DepthControl onChange={(value) => updateSettings({ maxDepth: value })} value={settings.maxDepth} />

            <Text style={styles.fieldLabel}>Crawl speed</Text>
            <SpeedPresetChips />

            <View style={styles.divider} />
            <DeepParserControl enabled={settings.deepFileParserEnabled} onToggle={toggleDeepFileParser} />
            <ToggleRow color={colors.accent} description="Stay on the website you entered" icon="lock-closed" onChange={(value) => updateSettings({ stayOnSeedDomain: value })} title="Seed Domain Only" value={settings.stayOnSeedDomain} />

            <Pressable accessibilityRole="button" accessibilityState={{ expanded: advancedOpen }} onPress={() => setAdvancedOpen((open) => !open)} style={styles.advancedToggle}>
              <Ionicons color={colors.textSecondary} name="options" size={16} />
              <Text style={styles.advancedText}>More options</Text>
              <Ionicons color={colors.muted} name={advancedOpen ? "chevron-up" : "chevron-down"} size={16} />
            </Pressable>
            {advancedOpen ? (
              <View style={styles.advanced}>
                <Pressable accessibilityLabel="Open user-agent manager" accessibilityRole="button" onPress={() => router.push("/user-agent-modal")} style={styles.rowButton}>
                  <View style={[styles.rowIcon, { backgroundColor: `${colors.indigo}26` }]}><Ionicons color={colors.indigo} name="finger-print" size={17} /></View>
                  <View style={styles.rowCopy}><Text style={styles.rowTitle}>Browser identity</Text><Text numberOfLines={1} style={styles.rowSub}>{activeUserAgent?.name ?? "Default crawler identity"}</Text></View>
                  {activeUserAgent ? <UserAgentBadge category={activeUserAgent.category} compact /> : null}
                  <Ionicons color={colors.muted} name="chevron-forward" size={16} />
                </Pressable>
                <Text style={styles.fieldLabel}>Crawl mode</Text>
                <View style={styles.wrapRow}>{([["extractor", "File Extractor"], ["mirror", "Website Mirror"]] as [CrawlMode, string][]).map(([mode, label]) => <Chip compact icon={mode === "mirror" ? "copy-outline" : "file-tray-stacked-outline"} key={mode} label={label} onPress={() => updateSettings({ crawlMode: mode })} selected={settings.crawlMode === mode} />)}</View>
                <Text style={styles.fieldLabel}>Keywords</Text>
                <TextInput accessibilityLabel="Target keywords" autoCapitalize="none" onChangeText={handleKeywords} placeholder="invoice, manual, report, logo" placeholderTextColor={colors.muted} style={sharedStyles.input} value={keywordText} />
                <ToggleRow color={colors.cyan} description="Hide links that do not match" icon="funnel" onChange={(value) => updateSettings({ matchKeywordsOnly: value })} title="Match keywords only" value={settings.matchKeywordsOnly} />
                <Pressable accessibilityRole="button" onPress={() => setExclusionsVisible(true)} style={styles.rowButton}>
                  <View style={[styles.rowIcon, { backgroundColor: `${colors.error}26` }]}><Ionicons color={colors.error} name="shield" size={17} /></View>
                  <View style={styles.rowCopy}><Text style={styles.rowTitle}>Exclusions</Text><Text style={styles.rowSub}>{exclusions.length} active rule{exclusions.length === 1 ? "" : "s"}</Text></View>
                  <Ionicons color={colors.muted} name="chevron-forward" size={16} />
                </Pressable>
                <View style={styles.depthHeading}>
                  <Text style={styles.fieldLabel}>Image shape</Text>
                  <Text style={styles.rowSub}>{settings.imageRatioFilter === "Custom" ? `Custom ${settings.customRatio.width}:${settings.customRatio.height}` : settings.imageRatioFilter}</Text>
                </View>
                <ScrollView horizontal contentContainerStyle={styles.chipRow} showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
                  {ratioPresets.slice(0, 5).map((ratio) => <Chip compact key={ratio.value} label={ratio.shortLabel} onPress={() => updateSettings({ imageRatioFilter: ratio.value })} selected={settings.imageRatioFilter === ratio.value} />)}
                  <Chip compact icon="options-outline" label="Custom" onPress={() => setRatioBuilderVisible(true)} selected={settings.imageRatioFilter === "Custom"} />
                </ScrollView>
              </View>
            ) : null}
          </View>

          <View style={styles.actionRow}>
            {isRunning ? (
              <>
                <Pressable accessibilityRole="button" onPress={handlePause} style={[styles.bigButton, styles.pauseButton]}><Ionicons color="#FFFFFF" name={status === "Paused" ? "play" : "pause"} size={20} /><Text style={styles.bigButtonText}>{status === "Paused" ? "Resume" : "Pause"}</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={handleStop} style={[styles.bigButton, styles.stopButton]}>{status === "Crawling" ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons color="#FFFFFF" name="stop" size={20} />}<Text style={styles.bigButtonText}>Stop Crawl</Text></Pressable>
              </>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => void handleStart()} style={[styles.bigButton, styles.startButton]}><Ionicons color="#FFFFFF" name="play" size={20} /><Text style={styles.bigButtonText}>Start Crawl</Text></Pressable>
            )}
          </View>
          <View style={styles.statusLine}>
            <StatusPill browserFallbackUsed={browserFallbackUsed} status={status} statusMessage={activeSession?.statusMessage} />
            {activeSession ? <Text style={styles.elapsed}>{elapsed}</Text> : null}
          </View>

          {error ? <View style={styles.errorBanner}><Ionicons color={colors.error} name="warning" size={18} /><View style={styles.errorBody}><Text selectable style={styles.errorText}>{error}</Text>{/\b403\b|protected domain/i.test(error) ? <Pressable accessibilityRole="button" onPress={() => openClearance()} style={styles.errorAction}><Ionicons color="#FFFFFF" name="shield-checkmark" size={15} /><Text style={styles.solveButtonText}>Set Clearance Cookies</Text></Pressable> : null}</View><Pressable accessibilityLabel="Dismiss error" accessibilityRole="button" onPress={() => setError(null)} style={styles.dismiss}><Ionicons color={colors.error} name="close" size={18} /></Pressable></View> : null}
          {activeSession?.statusMessage ? <View style={styles.restrictionNotice}><Ionicons color={colors.warning} name="information-circle" size={18} /><View style={styles.errorBody}><Text selectable style={styles.restrictionNoticeText}>{activeSession.statusMessage}</Text>{/\b40[13]\b|protected domain/i.test(activeSession.statusMessage) ? <Pressable accessibilityRole="button" onPress={() => openClearance(activeSession.targetUrl)} style={styles.errorAction}><Ionicons color="#FFFFFF" name="shield-checkmark" size={15} /><Text style={styles.solveButtonText}>Set Clearance Cookies</Text></Pressable> : null}</View></View> : null}
          {browserFallbackUsed && status === "Completed" ? <View style={styles.browserNotice}><Ionicons color={colors.cyan} name="globe" size={18} /><Text selectable style={styles.browserNoticeText}>Browser Mode indexed a snapshot because the site blocked a direct request.</Text></View> : null}

          <View style={styles.statGrid}>
            <StatCard color={colors.accent} detail="links found" icon="link" label="Discovered Links" value={String(activeSession?.stats.totalLinks ?? 0)} />
            <StatCard color={colors.violet} detail="visual files" icon="images" label="Images & Media" value={String(activeSession?.stats.imagesCount ?? 0)} />
            <StatCard color={colors.success} detail={`of ${activeSession?.maxDepth ?? settings.maxDepth}`} icon="flash" label="Current Depth" value={String(depthReached)} />
            <StatCard color={colors.warning} detail="this crawl" icon="shield-checkmark" label="Ads/Trackers Blocked" value={String(blockedInSession)} />
          </View>
          <QueueStatus onClearance={openClearance} onSolve={openSolver} session={activeSession} status={status} />
          {activeOfflineWebsite ? <OfflineReadyCard onOpen={() => router.push({ pathname: "/offline-reader", params: { websiteId: activeOfflineWebsite.id, pageUrl: activeOfflineWebsite.rootUrl } })} website={activeOfflineWebsite} /> : null}

          <View style={styles.linksHeaderCard}>
            <View style={styles.linksHeader}>
              <View style={styles.rowCopy}><Text style={sharedStyles.sectionTitle}>Discovered links</Text><Text style={styles.rowSub}>{status === "Crawling" ? "Updating live" : `${displayLinks.length} shown`}</Text></View>
              <View style={[styles.liveLabel, status === "Crawling" && styles.liveLabelActive]}><View style={[styles.liveDot, status === "Crawling" && styles.liveDotActive]} /><Text style={[styles.liveText, status === "Crawling" && styles.liveTextActive]}>{status === "Crawling" ? "Live" : "Idle"}</Text></View>
            </View>
            <View style={styles.searchWrap}><Ionicons color={colors.muted} name="search" size={18} /><TextInput accessibilityLabel="Filter discovered links" onChangeText={setQuery} placeholder="Search links or file types" placeholderTextColor={colors.muted} style={styles.searchInput} value={query} /></View>
            {status === "Crawling" ? <View style={styles.streaming}><ActivityIndicator color={colors.accent} size="small" /><Text style={styles.streamingText}>Finding links...</Text></View> : null}
          </View>
          </View>}
        />
        <ManualLinkModal onClose={() => setManualLinkVisible(false)} onSave={handleManualLink} visible={manualLinkVisible} />
        <DeveloperToolsModal link={developerLink} onClose={() => setDeveloperLink(null)} onDownload={handleDownload} onExclude={requestExclude} onRefetch={handleRefetch} onToast={showToast} />
        <ExcludeLinkModal link={excludeLink} onClose={closeExclude} onDomain={excludeDomain} onExact={excludeExact} />
        <ExclusionsModal onAdd={addExclusion} onClear={clearExclusions} onClose={() => setExclusionsVisible(false)} onRemove={removeExclusion} rules={exclusions} visible={exclusionsVisible} />
        <RatioBuilderModal key={`${ratioBuilderVisible}-${settings.customRatio.id}-${settings.customRatio.width}-${settings.customRatio.height}`} initialRatio={settings.customRatio} onClose={() => setRatioBuilderVisible(false)} onSave={handleSaveRatio} visible={ratioBuilderVisible} />
        <LightboxModal link={previewLink} onClose={() => setPreviewLink(null)} onToast={showToast} />
        <ChromeMenu onAddLink={() => { setMenuVisible(false); setManualLinkVisible(true); }} onClearData={() => { setMenuVisible(false); clearSessions(); clearDownloads(); showToast("Crawl and download data cleared"); }} onClose={() => setMenuVisible(false)} onDeveloperTools={() => { setMenuVisible(false); showToast(developerLink ? "Developer Tools is open below" : "Select a discovered link to open Developer Tools"); }} onSolve={() => { setMenuVisible(false); openSolver(); }} visible={menuVisible} />
        <WebViewFetcher />
        <BrowserSolverModal key={`${solverVisible}-${solverTargetUrl}`} customHeaders={settings.customHeaders} onApply={handleApplySession} onClose={() => setSolverVisible(false)} sessionCookies={settings.sessionCookies} targetUrl={solverTargetUrl} visible={solverVisible} />
        <ClearanceCookiesModal key={`${clearanceVisible}-${clearanceDomain}`} initialDomain={clearanceDomain} onClose={() => setClearanceVisible(false)} visible={clearanceVisible} />
        <AdBlockerModal onClose={() => setAdBlockerVisible(false)} visible={adBlockerVisible} />
        <BookmarksModal key={`${bookmarksVisible}-${bookmarkToEdit?.id ?? "manager"}`} initialEditBookmark={bookmarkToEdit} onClose={() => { setBookmarksVisible(false); setBookmarkToEdit(null); }} onCrawlTarget={handleCrawlBookmark} visible={bookmarksVisible} />
        <ToastBanner message={toast} />
      </View>
    </ScreenState>
  );
}

function HeaderPill({ icon, label, color, onPress }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; color: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.headerPill, { backgroundColor: `${color}1F`, borderColor: `${color}40` }]}><Ionicons color={color} name={icon} size={16} /><Text style={[styles.headerPillText, { color }]}>{label}</Text></Pressable>;
}

function StatusPill({ status, browserFallbackUsed, statusMessage }: { status: CrawlStatus; browserFallbackUsed?: boolean; statusMessage?: string }) {
  const color = statusMessage ? colors.warning : status === "Crawling" ? colors.accent : status === "Completed" ? colors.success : status === "Stopped" || status === "Paused" ? colors.warning : colors.muted;
  return <View style={[styles.statusPill, { backgroundColor: `${color}22`, borderColor: `${color}55` }]}><View style={[styles.statusDot, { backgroundColor: color, boxShadow: `0 0 8px ${color}` }]} /><Text numberOfLines={1} style={[styles.statusPillText, { color }]}>{crawlStatusLabel(status, browserFallbackUsed, statusMessage)}</Text></View>;
}

function StatCard({ icon, label, value, detail, color }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; value: string; detail: string; color: string }) {
  return <View style={[styles.stat, { backgroundColor: `${color}12`, borderColor: `${color}30` }]}><View style={[styles.statIcon, { backgroundColor: `${color}26` }]}><Ionicons color={color} name={icon} size={20} /></View><Text style={styles.statValue}>{value}</Text><Text numberOfLines={1} style={styles.statLabel}>{label}</Text><Text style={styles.statDetail}>{detail}</Text></View>;
}

function DepthControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <View style={styles.depthControl}>{Array.from({ length: 10 }, (_, index) => { const level = index + 1; return <Pressable accessibilityLabel={`Set crawl depth to ${level}`} accessibilityRole="button" key={level} onPress={() => onChange(level)} style={[styles.depthStop, level <= value && styles.depthStopActive, level === value && styles.depthStopCurrent]}><Text style={[styles.depthStopText, level <= value && styles.depthStopTextActive]}>{level}</Text></Pressable>; })}</View>;
}

function EmptyLinks({ isCrawling }: { isCrawling: boolean }) {
  return <View style={styles.emptyLinks}><View style={styles.emptyIcon}><Ionicons color={isCrawling ? colors.accent : colors.muted} name={isCrawling ? "radio" : "compass"} size={28} /></View><Text style={styles.emptyTitle}>{isCrawling ? "Looking for links..." : "No links discovered yet"}</Text><Text style={styles.emptyDescription}>{isCrawling ? "The first page is being read now." : "Enter a website above and tap Start Crawl."}</Text></View>;
}

function OfflineReadyCard({ website, onOpen }: { website: OfflineWebsite; onOpen: () => void }) {
  return <View style={styles.offlineReadyCard}><View style={styles.rowCopy}><View style={styles.offlineReadyLabel}><Ionicons color={colors.success} name="cloud-done" size={15} /><Text style={styles.offlineReadyKicker}>Saved for offline</Text></View><Text numberOfLines={1} style={styles.offlineReadyTitle}>{website.siteTitle}</Text><Text style={styles.offlineReadyMeta}>{website.totalPages} page{website.totalPages === 1 ? "" : "s"} · {formatBytes(website.totalSizeBytes / 1024)}</Text></View><Pressable accessibilityRole="button" onPress={onOpen} style={styles.offlineReadyButton}><Ionicons color="#FFFFFF" name="book" size={16} /><Text style={styles.offlineReadyButtonText}>Read</Text></Pressable></View>;
}

function QueueStatus({ session, status, onSolve, onClearance }: { session?: CrawlSession; status: CrawlStatus; onSolve: (url: string) => void; onClearance: (url: string) => void }) {
  if (!session) return null;
  const progress = session.progress;
  const restrictedLink = session.links.find((link) => isRestrictedStatus(link.statusCode, link.statusText));
  const restrictionText = `${session.statusMessage ?? ""} ${progress.lastError ?? ""}`;
  const forbiddenCount = session.links.filter((link) => link.statusCode === 403).length;
  const hasForbidden = forbiddenCount > 0 || /\b403\b/.test(restrictionText);
  const isRestricted = Boolean(restrictedLink || isRestrictedStatus(0, restrictionText));
  const restrictedUrl = restrictedLink?.url ?? progress.activeUrl ?? session.targetUrl;
  const title = status === "Crawling" ? "Crawler is working" : status === "Paused" ? "Crawler is paused" : status === "Completed" ? "Crawl completed" : status === "Stopped" ? "Crawl stopped" : "Ready";
  return (
    <View style={[sharedStyles.card, styles.queueCard]}>
      <View style={styles.queueHeader}><Text style={sharedStyles.sectionTitle}>{title}</Text><View style={styles.modeBadge}><Ionicons color={colors.indigo} name={session.crawlMode === "mirror" ? "copy" : "scan"} size={13} /><Text style={styles.modeBadgeText}>{session.crawlMode === "mirror" ? "Mirror" : "Extractor"}</Text></View></View>
      <Text ellipsizeMode="middle" numberOfLines={1} style={styles.activeUrl}>{progress.activeUrl ?? "No active request"}</Text>
      <View style={styles.queueMetrics}>
        <QueueMetric icon="list" label="Queue" value={String(progress.queueSize)} />
        <QueueMetric icon="checkmark-done" label="Processed" value={String(progress.processedLinks)} />
        <QueueMetric icon="document-attach" label="Files" value={String(progress.discoveredFiles)} />
      </View>
      {session.statusMessage ? <Text numberOfLines={3} selectable style={styles.queueError}>{session.statusMessage}</Text> : null}
      {progress.lastError && progress.lastError !== session.statusMessage ? <Text numberOfLines={2} selectable style={styles.queueError}>Note: {progress.lastError}</Text> : null}
      {hasForbidden ? (
        <View style={styles.forbiddenCard}>
          <View style={styles.forbiddenHeader}><Ionicons color={colors.warning} name="lock-closed" size={16} /><Text style={styles.forbiddenTitle}>403 Forbidden (Anti-bot / Hotlink protection detected)</Text></View>
          <Text style={styles.queueError}>{forbiddenCount > 0 ? `${forbiddenCount} request${forbiddenCount === 1 ? "" : "s"} stayed blocked after an automatic retry with another browser identity. ` : ""}Tip: Switch User-Agent in Settings or add Clearance Cookies.</Text>
          <Pressable accessibilityRole="button" onPress={() => onClearance(session.targetUrl)} style={styles.forbiddenButton}><Ionicons color="#FFFFFF" name="shield-checkmark" size={16} /><Text style={styles.solveButtonText}>Set Clearance Cookies</Text></Pressable>
        </View>
      ) : null}
      {isRestricted ? <Pressable accessibilityRole="button" onPress={() => onSolve(restrictedUrl)} style={styles.solveButton}><Ionicons color="#FFFFFF" name="shield-checkmark" size={17} /><Text style={styles.solveButtonText}>Solve in Browser / Session Cookies</Text><Ionicons color="#FFFFFF" name="arrow-forward" size={16} /></Pressable> : null}
    </View>
  );
}

function QueueMetric({ icon, label, value }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; value: string }) {
  return <View style={styles.queueMetric}><Ionicons color={colors.accent} name={icon} size={16} /><View><Text style={styles.queueMetricLabel}>{label}</Text><Text style={styles.queueMetricValue}>{value}</Text></View></View>;
}

function ChromeMenu({ visible, onClose, onAddLink, onClearData, onDeveloperTools, onSolve }: { visible: boolean; onClose: () => void; onAddLink: () => void; onClearData: () => void; onDeveloperTools: () => void; onSolve: () => void }) {
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.menuRoot}>
        <Pressable accessibilityLabel="Close menu" accessibilityRole="button" onPress={onClose} style={styles.menuBackdrop} />
        <View style={styles.menuPanel}>
          <View style={styles.menuHeader}>
            <View style={styles.menuHeaderCopy}>
              <View style={styles.menuIcon}><Ionicons color={colors.accent} name="apps" size={18} /></View>
              <View style={styles.rowCopy}>
                <Text style={styles.menuTitle}>Menu</Text>
                <Text style={styles.menuSubtitle}>Tools and workspace</Text>
              </View>
            </View>
            <Pressable accessibilityLabel="Close menu panel" accessibilityRole="button" hitSlop={8} onPress={onClose} style={styles.menuClose}><Ionicons color={colors.textSecondary} name="close" size={18} /></Pressable>
          </View>
          <Text style={styles.menuSectionLabel}>Tools</Text>
          <MenuAction color={colors.orange} icon="shield-checkmark" label="Browser Solver" onPress={onSolve} />
          <MenuAction color={colors.cyan} icon="download" label="Download Manager" onPress={() => { onClose(); router.push("/download-manager"); }} />
          <MenuAction color={colors.indigo} icon="code-slash" label="Developer Tools" onPress={onDeveloperTools} />
          <MenuAction color={colors.violet} icon="add-circle" label="Add Manual Link" onPress={onAddLink} />
          <Text style={styles.menuSectionLabel}>Workspace</Text>
          <MenuAction color={colors.accent} icon="settings" label="Settings" onPress={() => { onClose(); router.push("/(tabs)/settings"); }} />
          <View style={styles.menuDivider} />
          <MenuAction color={colors.error} destructive icon="trash" label="Clear Data" onPress={onClearData} />
        </View>
      </View>
    </Modal>
  );
}

function MenuAction({ icon, label, onPress, color, destructive = false }: { icon: ComponentProps<typeof Ionicons>["name"]; label: string; onPress: () => void; color: string; destructive?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.menuAction, pressed && styles.menuActionPressed]}><View style={[styles.rowIcon, { backgroundColor: `${color}24` }]}><Ionicons color={color} name={icon} size={18} /></View><Text style={[styles.menuActionText, destructive && styles.menuActionDestructive]}>{label}</Text><Ionicons color={colors.muted} name="chevron-forward" size={15} /></Pressable>;
}

const styles = StyleSheet.create({
  content: { ...sharedStyles.content, gap: 18, paddingBottom: 48 },
  menuButton: { alignItems: "center", backgroundColor: `${colors.accent}1F`, borderColor: `${colors.accent}45`, borderRadius: 6, borderWidth: 1, height: 42, justifyContent: "center", width: 42 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  headerPill: { alignItems: "center", borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 38, paddingHorizontal: 12 },
  headerPillText: { fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  card: { gap: 16, padding: 18 },
  omnibox: { alignItems: "center", backgroundColor: colors.input, borderColor: `${colors.accent}66`, borderRadius: 6, borderWidth: 1, boxShadow: "0 10px 26px rgba(77, 155, 255, 0.14)", flexDirection: "row", gap: 6, minHeight: 56, paddingLeft: 8, paddingRight: 6 },
  globeGlow: { alignItems: "center", backgroundColor: `${colors.accent}24`, borderRadius: 6, boxShadow: "0 0 16px rgba(77, 155, 255, 0.55)", height: 38, justifyContent: "center", width: 38 },
  omniboxInput: { color: colors.text, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 13, minHeight: 44, minWidth: 0 },
  omniIcon: { alignItems: "center", height: 40, justifyContent: "center", width: 34 },
  horizontalScroll: { flexGrow: 0 },
  fieldLabel: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionList: { gap: 0 },
  optionRow: { alignItems: "center", flexDirection: "row", gap: 10, minHeight: 44 },
  optionRowDivider: { borderTopColor: colors.border, borderTopWidth: 1 },
  optionRowPressed: { opacity: 0.65 },
  optionEmoji: { fontSize: 15 },
  optionLabel: { color: colors.textSecondary, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14 },
  optionLabelSelected: { color: colors.text },
  chipRow: { gap: 8 },
  depthHeading: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  depthBadge: { backgroundColor: `${colors.accent}24`, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  depthValue: { color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  depthControl: { backgroundColor: colors.input, borderRadius: 5, flexDirection: "row", gap: 3, padding: 4 },
  depthStop: { alignItems: "center", backgroundColor: "transparent", borderRadius: 5, flex: 1, height: 40, justifyContent: "center" },
  depthStopActive: { backgroundColor: `${colors.accent}33` },
  depthStopCurrent: { backgroundColor: colors.accent, boxShadow: "0 4px 12px rgba(77, 155, 255, 0.45)" },
  depthStopText: { color: colors.muted, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  depthStopTextActive: { color: "#FFFFFF" },
  divider: { backgroundColor: colors.border, height: 1 },
  advancedToggle: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 44 },
  advancedText: { color: colors.textSecondary, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  advanced: { gap: 12 },
  rowButton: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.04)", borderColor: colors.border, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 12, minHeight: 58, padding: 12 },
  rowIcon: { alignItems: "center", borderRadius: 5, height: 38, justifyContent: "center", width: 38 },
  rowCopy: { flex: 1, gap: 2, minWidth: 0 },
  rowTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14 },
  rowSub: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  actionRow: { flexDirection: "row", gap: 10 },
  bigButton: { alignItems: "center", borderRadius: 6, flex: 1, flexDirection: "row", gap: 10, justifyContent: "center", minHeight: 58 },
  bigButtonText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 17 },
  startButton: { backgroundColor: colors.accent, boxShadow: "0 10px 26px rgba(77, 155, 255, 0.45)" },
  pauseButton: { backgroundColor: colors.indigo },
  stopButton: { backgroundColor: colors.error, boxShadow: "0 10px 26px rgba(255, 92, 124, 0.42)" },
  forbiddenCard: { backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}40`, borderRadius: 6, borderWidth: 1, gap: 8, padding: 14 },
  forbiddenHeader: { alignItems: "center", flexDirection: "row", gap: 8 },
  forbiddenTitle: { color: colors.warning, flex: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  forbiddenButton: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 5, boxShadow: "0 6px 16px rgba(77, 155, 255, 0.35)", flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  statusLine: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "space-between" },
  statusPill: { alignItems: "center", borderRadius: 6, borderWidth: 1, flexDirection: "row", flexShrink: 1, gap: 7, paddingHorizontal: 13, paddingVertical: 8 },
  statusDot: { borderRadius: 99, height: 7, width: 7 },
  statusPillText: { flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  elapsed: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, fontVariant: ["tabular-nums"] },
  errorBanner: { alignItems: "center", backgroundColor: `${colors.error}1C`, borderColor: `${colors.error}66`, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 9, padding: 12 },
  errorBody: { flex: 1, gap: 8 },
  errorAction: { alignItems: "center", alignSelf: "flex-start", backgroundColor: colors.orange, borderRadius: 5, flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 12 },
  clearanceChip: { alignItems: "center", alignSelf: "flex-start", backgroundColor: `${colors.orange}22`, borderColor: `${colors.orange}66`, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 7, minHeight: 44, paddingHorizontal: 14 },
  clearanceChipActive: { backgroundColor: `${colors.success}1F`, borderColor: `${colors.success}80` },
  clearanceChipText: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  clearanceBadge: { backgroundColor: colors.success, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  clearanceBadgeText: { color: "#04130D", fontFamily: "SpaceGrotesk_700Bold", fontSize: 10 },
  errorText: { color: "#FFB3C1", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13, lineHeight: 18 },
  dismiss: { alignItems: "center", height: 36, justifyContent: "center", width: 36 },
  browserNotice: { alignItems: "flex-start", backgroundColor: `${colors.cyan}18`, borderColor: `${colors.cyan}50`, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 9, padding: 12 },
  browserNoticeText: { color: colors.textSecondary, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, lineHeight: 18 },
  restrictionNotice: { alignItems: "flex-start", backgroundColor: `${colors.warning}18`, borderColor: `${colors.warning}50`, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 9, padding: 12 },
  restrictionNoticeText: { color: "#FFD99A", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12, lineHeight: 18 },
  statGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { borderWidth: 1, borderRadius: 6, flexBasis: "47%", flexGrow: 1, gap: 4, padding: 16 },
  statIcon: { alignItems: "center", borderRadius: 5, height: 40, justifyContent: "center", marginBottom: 6, width: 40 },
  statValue: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 30, fontVariant: ["tabular-nums"] },
  statLabel: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  statDetail: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
  offlineReadyCard: { alignItems: "center", backgroundColor: `${colors.success}14`, borderColor: `${colors.success}50`, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 12, padding: 16 },
  offlineReadyLabel: { alignItems: "center", flexDirection: "row", gap: 5 },
  offlineReadyKicker: { color: colors.success, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  offlineReadyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  offlineReadyMeta: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  offlineReadyButton: { alignItems: "center", backgroundColor: colors.success, borderRadius: 5, boxShadow: "0 6px 16px rgba(32, 227, 162, 0.35)", flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 14 },
  offlineReadyButtonText: { color: "#04130D", fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  queueCard: { gap: 14, padding: 18 },
  queueHeader: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "space-between" },
  modeBadge: { alignItems: "center", backgroundColor: `${colors.indigo}24`, borderColor: `${colors.indigo}50`, borderRadius: 6, borderWidth: 1, flexDirection: "row", gap: 5, paddingHorizontal: 10, paddingVertical: 5 },
  modeBadgeText: { color: colors.indigo, fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  activeUrl: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 11 },
  queueMetrics: { backgroundColor: "rgba(255,255,255,0.035)", borderRadius: 6, flexDirection: "row", paddingVertical: 10 },
  queueMetric: { alignItems: "center", flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", paddingHorizontal: 6 },
  queueMetricLabel: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 10 },
  queueMetricValue: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16 },
  queueError: { color: colors.warning, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 17 },
  solveButton: { alignItems: "center", backgroundColor: colors.orange, borderRadius: 5, boxShadow: "0 8px 20px rgba(255, 139, 61, 0.35)", flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48, paddingHorizontal: 12 },
  solveButtonText: { color: "#FFFFFF", flex: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 13 },
  listHeader: { gap: 18 },
  linksHeaderCard: { ...sharedStyles.card, overflow: "hidden" },
  linksHeader: { alignItems: "center", flexDirection: "row", gap: 10, padding: 18 },
  liveLabel: { alignItems: "center", backgroundColor: colors.input, borderRadius: 6, flexDirection: "row", gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  liveLabelActive: { backgroundColor: `${colors.success}22` },
  liveDot: { backgroundColor: colors.muted, borderRadius: 99, height: 7, width: 7 },
  liveDotActive: { backgroundColor: colors.success, boxShadow: `0 0 8px ${colors.success}` },
  liveText: { color: colors.muted, fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  liveTextActive: { color: colors.success },
  searchWrap: { alignItems: "center", backgroundColor: colors.input, borderRadius: 6, flexDirection: "row", gap: 8, marginBottom: 12, marginHorizontal: 14, paddingHorizontal: 12 },
  searchInput: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_400Regular", fontSize: 14, minHeight: 46 },
  streaming: { alignItems: "center", flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  streamingText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  emptyLinks: { alignItems: "center", gap: 8, paddingHorizontal: 24, paddingVertical: 38 },
  emptyIcon: { alignItems: "center", backgroundColor: `${colors.accent}18`, borderRadius: 8, height: 56, justifyContent: "center", width: 56 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16, textAlign: "center" },
  emptyDescription: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 18, textAlign: "center" },
  menuRoot: { flex: 1 },
  menuBackdrop: { backgroundColor: "rgba(3, 6, 14, 0.66)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  menuPanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 8, borderWidth: 1, boxShadow: "0 18px 40px rgba(0, 0, 0, 0.45)", gap: 4, padding: 14, position: "absolute", right: 14, top: 66, width: 300 },
  menuHeader: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "space-between", paddingBottom: 8, paddingHorizontal: 4 },
  menuHeaderCopy: { alignItems: "center", flex: 1, flexDirection: "row", gap: 10, minWidth: 0 },
  menuIcon: { alignItems: "center", backgroundColor: `${colors.accent}24`, borderRadius: 5, height: 38, justifyContent: "center", width: 38 },
  menuTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18 },
  menuSubtitle: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
  menuClose: { alignItems: "center", backgroundColor: "rgba(255,255,255,0.06)", borderRadius: 5, height: 36, justifyContent: "center", width: 36 },
  menuSectionLabel: { color: colors.muted, fontFamily: "SpaceGrotesk_700Bold", fontSize: 10, letterSpacing: 1.4, paddingBottom: 2, paddingHorizontal: 10, paddingTop: 8, textTransform: "uppercase" },
  menuDivider: { backgroundColor: colors.border, height: 1, marginHorizontal: 4, marginVertical: 6 },
  menuAction: { alignItems: "center", borderRadius: 5, flexDirection: "row", gap: 12, minHeight: 48, paddingHorizontal: 8 },
  menuActionPressed: { backgroundColor: "rgba(255,255,255,0.06)" },
  menuActionText: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14 },
  menuActionDestructive: { color: colors.error },
});
