import { create } from "zustand";
import { persist } from "zustand/middleware";
import { classifyRule, parseImportedRules, RECOMMENDED_CUSTOM_RULES, serializeRules } from "@/lib/filterEngine";
import { isUrlExcluded, normalizeExclusionRule } from "@/lib/exclusions";
import type { FilterCategory, FilterResult } from "@/lib/filterEngine";
import { appStorage, trackLoading, useStorageStatus } from "./storage";
import type { BlockPolicy, Bookmark, CrawlProgress, CrawlSession, CrawlerSettings, CustomFilterRule, CustomRatioProfile, DiscoveredLink, DownloadRecord, FileType, FilterStats, ManualExclusion, OfflinePage, OfflineWebsite, Preferences, SpeedPreset, UserAgentBackup, UserAgentCategory, UserAgentProfile } from "./types";
import { cloneProfiles, createId } from "@/lib/utils";
import { defaultBackups, defaultSessions, presetAgents } from "@/lib/presetData";
import { createOfflinePage, getOfflineDomain, normalizeOfflineUrl } from "@/lib/offline";

export interface ClearanceCookieEntry {
  id: string;
  domain: string;
  cookieString: string;
  userAgent?: string;
  createdAt: number;
  notes?: string;
}

export const normalizeClearanceDomain = (domainOrUrl: string): string => {
  const raw = domainOrUrl.trim().toLowerCase();
  if (!raw) return "";
  if (raw === "*") return "*";
  let host = raw;
  try {
    host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
  } catch {
    host = raw.split("/")[0] ?? raw;
  }
  return host.replace(/^\.+/, "").replace(/^www\./, "");
};

export const findClearanceCookie = (entries: ClearanceCookieEntry[], domainOrUrl: string): ClearanceCookieEntry | undefined => {
  const host = normalizeClearanceDomain(domainOrUrl);
  if (!host || host === "*") return entries.find((entry) => entry.domain === "*");
  const exact = entries.find((entry) => entry.domain === host);
  if (exact) return exact;
  const parent = entries
    .filter((entry) => entry.domain !== "*" && host.endsWith(`.${entry.domain}`))
    .sort((a, b) => b.domain.length - a.domain.length)[0];
  return parent ?? entries.find((entry) => entry.domain === "*");
};

interface AppStore {
  clearanceCookies: ClearanceCookieEntry[];
  setClearanceCookie: (entry: Omit<ClearanceCookieEntry, "id" | "createdAt">) => void;
  removeClearanceCookie: (id: string) => void;
  clearClearanceCookies: () => void;
  getClearanceCookieForDomain: (domainOrUrl: string) => ClearanceCookieEntry | undefined;
  preferences: Preferences;
  sessions: CrawlSession[];
  activeSessionId: string;
  settings: CrawlerSettings;
  userAgents: UserAgentProfile[];
  backups: UserAgentBackup[];
  downloads: DownloadRecord[];
  offlineWebsites: OfflineWebsite[];
  isShieldActive: boolean;
  blockAds: boolean;
  blockTrackers: boolean;
  blockPopups: boolean;
  customRules: CustomFilterRule[];
  blockPolicy: BlockPolicy;
  stats: FilterStats;
  bookmarks: Bookmark[];
  exclusions: ManualExclusion[];
  setActiveSession: (sessionId: string) => void;
  startSession: (input: { targetUrl: string; maxDepth: number; fileTypes: string[]; userAgent: string; crawlMode: CrawlerSettings["crawlMode"]; targetKeywords: string[]; matchKeywordsOnly: boolean }) => string;
  appendLink: (sessionId: string, link: DiscoveredLink) => void;
  appendLinks: (sessionId: string, links: DiscoveredLink[]) => void;
  recordFilterChecks: (results: FilterResult[]) => void;
  updateSession: (sessionId: string, update: Partial<Omit<CrawlSession, "progress">> & { progress?: Partial<CrawlProgress> }) => void;
  addManualLink: (input: { url: string; title?: string; fileType: FileType; statusCode: number; dimensions?: { width: number; height: number }; fileSizeKb?: number }, sessionId?: string) => string;
  deleteSession: (sessionId: string) => void;
  clearSessions: () => void;
  setSpeedPreset: (preset: SpeedPreset) => void;
  setConcurrency: (value: number) => void;
  setRequestDelayMs: (value: number) => void;
  updateSettings: (update: Partial<CrawlerSettings>) => void;
  saveCustomRatio: (ratio: CustomRatioProfile) => void;
  removeCustomRatio: (ratioId: string) => void;
  addUserAgent: (agent: UserAgentProfile) => void;
  updateUserAgent: (agentId: string, update: Pick<UserAgentProfile, "name" | "value">) => void;
  deleteUserAgent: (agentId: string) => void;
  setActiveUserAgent: (agentId: string) => void;
  setSessionCookies: (cookies: string) => void;
  clearSessionCookies: () => void;
  setCustomHeaders: (headers: Record<string, string>) => void;
  importUserAgents: (agents: UserAgentProfile[]) => void;
  restoreBackup: (backupId: string) => void;
  createBackup: (label: string) => void;
  deleteBackup: (backupId: string) => void;
  addDownload: (download: Omit<DownloadRecord, "id" | "downloadedAt">) => string;
  updateDownload: (downloadId: string, update: Partial<DownloadRecord>) => void;
  deleteDownload: (downloadId: string) => void;
  clearDownloads: () => void;
  saveWebsiteForOffline: (session: CrawlSession, pages: OfflinePage[]) => void;
  saveSinglePageOffline: (url: string, title: string, html: string, domain: string) => void;
  getOfflineWebsite: (domain: string) => OfflineWebsite | undefined;
  deleteOfflineWebsite: (id: string) => void;
  deleteOfflinePage: (websiteId: string, pageUrl: string) => void;
  toggleShield: () => void;
  setFilterCategory: (category: FilterCategory, active: boolean) => void;
  setBlockPolicy: (policy: BlockPolicy) => void;
  addCustomRule: (ruleText: string, notes?: string) => void;
  updateCustomRule: (id: string, ruleText: string, enabled: boolean) => void;
  deleteCustomRule: (id: string) => void;
  toggleCustomRule: (id: string) => void;
  clearCustomRules: () => void;
  importRules: (rawText: string) => void;
  exportRules: (format?: "text" | "json") => string;
  restoreRecommendedRules: () => void;
  recordFilterCheck: (result: FilterResult) => void;
  resetStats: () => void;
  resetSettings: () => void;
  addBookmark: (title: string, url: string, category?: string) => void;
  removeBookmark: (id: string) => void;
  updateBookmark: (id: string, updates: Partial<Pick<Bookmark, "title" | "url" | "category" | "notes">>) => void;
  importBookmarks: (bookmarks: Bookmark[], mergeMode: "merge" | "replace") => void;
  clearBookmarks: () => void;
  addExclusion: (ruleText: string) => boolean;
  removeExclusion: (id: string) => void;
  clearExclusions: () => void;
}

const defaultCustomRatio: CustomRatioProfile = {
  id: "ratio-default-ultrawide",
  label: "Custom 21:9",
  width: 21,
  height: 9,
  tolerancePct: 10,
};

const defaultSettings: CrawlerSettings = {
  maxDepth: 3,
  imageRatioFilter: "Any Ratio",
  customRatio: defaultCustomRatio,
  savedCustomRatios: [defaultCustomRatio],
  minImageWidth: 50,
  minImageHeight: 50,
  activeUserAgentId: "agent-chrome",
  requestDelayMs: 50,
  speedPreset: "balanced",
  concurrency: 3,
  crawlMode: "extractor",
  targetKeywords: [],
  matchKeywordsOnly: false,
  stayOnSeedDomain: false,
  outputFolder: "/Downloads/WebcrawlerPro/",
  sessionCookies: "",
  customHeaders: {},
  deepFileParserEnabled: true,
};

export const SPEED_PRESETS: Record<Exclude<SpeedPreset, "custom">, { concurrency: number; requestDelayMs: number }> = {
  gentle: { concurrency: 1, requestDelayMs: 250 },
  balanced: { concurrency: 3, requestDelayMs: 50 },
  turbo: { concurrency: 6, requestDelayMs: 0 },
};

const matchPreset = (concurrency: number, requestDelayMs: number): SpeedPreset =>
  (Object.entries(SPEED_PRESETS).find(([, value]) => value.concurrency === concurrency && value.requestDelayMs === requestDelayMs)?.[0] as SpeedPreset | undefined) ?? "custom";

const defaultCustomRules: CustomFilterRule[] = RECOMMENDED_CUSTOM_RULES.map((ruleText, index) => ({
  id: `recommended-filter-${index + 1}`,
  ruleText,
  enabled: true,
  hitsCount: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
}));

const defaultFilterStats: FilterStats = {
  totalChecked: 0,
  totalBlocked: 0,
  adsBlocked: 0,
  trackersBlocked: 0,
};

const userAgentCategoryValues: UserAgentCategory[] = ["desktop", "mobile", "search", "ai", "social", "dev", "custom"];

const isUserAgentCategory = (value: unknown): value is UserAgentCategory => typeof value === "string" && userAgentCategoryValues.includes(value as UserAgentCategory);

const normalizeUserAgent = (agent: UserAgentProfile): UserAgentProfile => {
  const matchingPreset = presetAgents.find((preset) => preset.id === agent.id || preset.value === agent.value);
  return {
    ...agent,
    category: isUserAgentCategory(agent.category) ? agent.category : matchingPreset?.category ?? (agent.isPreset ? "desktop" : "custom"),
  };
};

const mergePresetAgents = (agents: UserAgentProfile[]): UserAgentProfile[] => {
  const normalized = agents.map(normalizeUserAgent);
  const presetIds = new Set(presetAgents.map((agent) => agent.id));
  return [...presetAgents, ...normalized.filter((agent) => !agent.isPreset && !presetIds.has(agent.id))];
};

const emptyProgress: CrawlProgress = {
  queueSize: 0,
  processedLinks: 0,
  discoveredFiles: 0,
  currentDepth: 0,
  depthReached: 0,
};

const calculateStats = (links: DiscoveredLink[]) => ({
  totalLinks: links.length,
  imagesCount: links.filter((link) => link.fileType === "Images" && !link.isBlocked).length,
  docsCount: links.filter((link) => link.fileType === "Documents" && !link.isBlocked).length,
  errorCount: links.filter((link) => link.statusCode >= 400).length,
});

const recalculateOfflineWebsite = (website: OfflineWebsite): OfflineWebsite => {
  const pages = Object.fromEntries(Object.entries(website.pages).map(([url, page]) => [normalizeOfflineUrl(url), { ...page, url: normalizeOfflineUrl(page.url || url) }]));
  const pageValues = Object.values(pages);
  return {
    ...website,
    pages,
    totalPages: pageValues.length,
    totalSizeBytes: pageValues.reduce((total, page) => total + page.sizeBytes, 0),
  };
};

const mergeOfflinePages = (websites: OfflineWebsite[], input: { id?: string; domain: string; rootUrl: string; siteTitle?: string }, pages: OfflinePage[]): OfflineWebsite[] => {
  if (pages.length === 0) return websites;
  const domain = input.domain.trim().toLowerCase() || getOfflineDomain(input.rootUrl);
  const id = input.id ?? domain;
  const current = websites.find((website) => website.id === id || website.domain === domain);
  const nextPages: Record<string, OfflinePage> = { ...(current?.pages ?? {}) };
  pages.forEach((page) => {
    const url = normalizeOfflineUrl(page.url);
    nextPages[url] = { ...page, url, domain: page.domain || domain };
  });
  const pageValues = Object.values(nextPages);
  const rootPage = nextPages[normalizeOfflineUrl(input.rootUrl)] ?? pageValues.find((page) => page.isSeed);
  const nextWebsite: OfflineWebsite = {
    id: current?.id ?? id,
    domain,
    rootUrl: normalizeOfflineUrl(current?.rootUrl ?? input.rootUrl),
    siteTitle: rootPage?.title ?? current?.siteTitle ?? input.siteTitle ?? domain,
    savedAt: Date.now(),
    totalPages: pageValues.length,
    totalSizeBytes: pageValues.reduce((total, page) => total + page.sizeBytes, 0),
    pages: nextPages,
  };
  return [nextWebsite, ...websites.filter((website) => website.id !== nextWebsite.id && website.domain !== domain)];
};

const normalizeOfflineWebsites = (websites: OfflineWebsite[] | undefined): OfflineWebsite[] => (websites ?? []).map(recalculateOfflineWebsite).filter((website) => website.totalPages > 0);

const normalizeBookmarkUrl = (value: string): string | undefined => {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
};

const bookmarkTitle = (title: string, url: string): string => {
  const normalized = title.trim();
  if (normalized) return normalized;
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

const normalizeBookmark = (bookmark: Bookmark, index: number): Bookmark | null => {
  const url = normalizeBookmarkUrl(bookmark.url);
  if (!url) return null;
  return {
    id: bookmark.id?.trim() || `bookmark-import-${index + 1}`,
    title: bookmarkTitle(bookmark.title, url),
    url,
    category: bookmark.category?.trim() || undefined,
    createdAt: Number.isFinite(bookmark.createdAt) && bookmark.createdAt > 0 ? bookmark.createdAt : Date.now(),
    notes: bookmark.notes?.trim() || undefined,
  };
};

const normalizeExclusions = (value: unknown): ManualExclusion[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") {
      const normalized = normalizeExclusionRule(item);
      return normalized ? [{ id: createId("exclusion"), ...normalized, createdAt: Date.now() }] : [];
    }
    if (typeof item !== "object" || item === null) return [];
    const candidate = item as Partial<ManualExclusion>;
    const normalized = normalizeExclusionRule(typeof candidate.value === "string" ? candidate.value : "");
    return normalized ? [{ id: typeof candidate.id === "string" && candidate.id ? candidate.id : createId("exclusion"), ...normalized, createdAt: typeof candidate.createdAt === "number" ? candidate.createdAt : Date.now() }] : [];
  }).filter((rule, index, all) => all.findIndex((item) => item.value === rule.value && item.kind === rule.kind) === index);
};

const purgeExcludedData = (sessions: CrawlSession[], downloads: DownloadRecord[], exclusions: ManualExclusion[]) => {
  const nextSessions = sessions.map((session) => {
    const links = session.links.filter((link) => !isUrlExcluded(link.url, exclusions));
    const removedLinks = session.links.length - links.length;
    if (removedLinks === 0) return session;
    const progress = {
      ...session.progress,
      processedLinks: Math.max(0, session.progress.processedLinks - removedLinks),
      discoveredFiles: links.filter((link) => link.fileType !== "Link" && !link.isBlocked).length,
    };
    return { ...session, links, progress, stats: calculateStats(links) };
  });
  const nextDownloads = downloads.filter((download) => !isUrlExcluded(download.url, exclusions));
  return { sessions: nextSessions, downloads: nextDownloads };
};

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      clearanceCookies: [],
      setClearanceCookie: (entry) =>
        set((state) => {
          const domain = normalizeClearanceDomain(entry.domain);
          const next: ClearanceCookieEntry = { ...entry, domain, id: state.clearanceCookies.find((item) => item.domain === domain)?.id ?? createId("clearance"), createdAt: Date.now() };
          return { clearanceCookies: [next, ...state.clearanceCookies.filter((item) => item.domain !== domain)] };
        }),
      removeClearanceCookie: (id) => set((state) => ({ clearanceCookies: state.clearanceCookies.filter((item) => item.id !== id) })),
      clearClearanceCookies: () => set({ clearanceCookies: [] }),
      getClearanceCookieForDomain: (domainOrUrl) => findClearanceCookie(get().clearanceCookies, domainOrUrl),
      preferences: {},
      sessions: defaultSessions,
      activeSessionId: "",
      settings: defaultSettings,
      userAgents: presetAgents,
      backups: defaultBackups,
      downloads: [],
      offlineWebsites: [],
      isShieldActive: true,
      blockAds: true,
      blockTrackers: true,
      blockPopups: true,
      customRules: defaultCustomRules,
      blockPolicy: "tag_and_block",
      stats: defaultFilterStats,
      bookmarks: [],
      exclusions: [],
      setActiveSession: (sessionId) => set({ activeSessionId: sessionId }),
      startSession: ({ targetUrl, maxDepth, fileTypes, userAgent, crawlMode, targetKeywords, matchKeywordsOnly }) => {
        const id = createId("crawl");
        const boundedDepth = Number.isFinite(maxDepth) ? Math.min(10, Math.max(1, Math.round(maxDepth))) : 1;
        const session: CrawlSession = {
          id,
          targetUrl,
          startTime: Date.now(),
          maxDepth: boundedDepth,
          fileTypes,
          userAgent,
          crawlMode,
          targetKeywords,
          matchKeywordsOnly,
          status: "Crawling",
          progress: { ...emptyProgress, queueSize: 1, currentDepth: 1 },
          links: [],
          stats: calculateStats([]),
        };
        set((state) => ({ sessions: [session, ...state.sessions], activeSessionId: id }));
        return id;
      },
      appendLink: (sessionId, link) => get().appendLinks(sessionId, [link]),
      appendLinks: (sessionId, incoming) =>
        set((state) => {
          const index = state.sessions.findIndex((session) => session.id === sessionId);
          if (index < 0 || incoming.length === 0) return state;
          const session = state.sessions[index];
          const links = [...session.links];
          const positions = new Map(links.map((item, position) => [item.url, position]));
          for (const link of incoming) {
            if (isUrlExcluded(link.url, state.exclusions)) continue;
            const position = positions.get(link.url);
            if (position === undefined) {
              positions.set(link.url, links.length);
              links.push(link);
              continue;
            }
            const item = links[position];
            const shouldKeepExistingStatus = item.statusCode >= 400 && link.statusCode < 400;
            links[position] = {
              ...item,
              ...link,
              id: item.id,
              depth: item.depth,
              discoveredAt: item.discoveredAt,
              statusCode: shouldKeepExistingStatus ? item.statusCode : link.statusCode,
              statusText: shouldKeepExistingStatus ? item.statusText : link.statusText,
              title: link.title ?? item.title,
              anchorText: link.anchorText ?? item.anchorText,
              altText: link.altText ?? item.altText,
              keywordMatch: link.keywordMatch ?? item.keywordMatch,
            };
          }
          const sessions = [...state.sessions];
          sessions[index] = { ...session, links, stats: calculateStats(links) };
          return { sessions };
        }),
      updateSession: (sessionId, update) =>
        set((state) => ({
          sessions: state.sessions.map((session) => {
            if (session.id !== sessionId) return session;
            const next = { ...session, ...update, progress: update.progress ? { ...session.progress, ...update.progress } : session.progress };
            return { ...next, stats: calculateStats(next.links) };
          }),
        })),
      addManualLink: (input, sessionId) => {
        const state = get();
        const targetSession = state.sessions.find((session) => session.id === sessionId) ?? state.sessions.find((session) => session.id === state.activeSessionId && session.status !== "Crawling" && session.status !== "Paused");
        const id = targetSession?.id ?? createId("manual");
        const link: DiscoveredLink = {
          id: createId("link"),
          url: input.url,
          title: input.title,
          depth: 1,
          fileType: input.fileType,
          extension: input.url.split("?")[0]?.split(".").pop()?.toLowerCase() ?? "html",
          statusCode: input.statusCode,
          dimensions: input.dimensions,
          fileSizeKb: input.fileSizeKb,
          discoveredAt: Date.now(),
        };
        if (targetSession) {
          get().appendLink(targetSession.id, link);
          set({ activeSessionId: targetSession.id });
          return targetSession.id;
        }
        const manualSession: CrawlSession = {
          id,
          targetUrl: "manual://index",
          startTime: Date.now(),
          endTime: Date.now(),
          maxDepth: 1,
          fileTypes: [input.fileType],
          userAgent: "Manual entry",
          crawlMode: "extractor",
          targetKeywords: [],
          matchKeywordsOnly: false,
          status: "Completed",
          progress: { ...emptyProgress, processedLinks: 1, discoveredFiles: input.fileType === "Link" ? 0 : 1, depthReached: 1 },
          links: [link],
          stats: calculateStats([link]),
        };
        set((current) => ({ sessions: [manualSession, ...current.sessions], activeSessionId: id }));
        return id;
      },
      deleteSession: (sessionId) =>
        set((state) => {
          const sessions = state.sessions.filter((session) => session.id !== sessionId);
          return { sessions, activeSessionId: state.activeSessionId === sessionId ? (sessions[0]?.id ?? "") : state.activeSessionId };
        }),
      clearSessions: () => set({ sessions: [], activeSessionId: "" }),
      setSpeedPreset: (preset) => set((state) => ({ settings: preset === "custom" ? { ...state.settings, speedPreset: "custom" } : { ...state.settings, speedPreset: preset, ...SPEED_PRESETS[preset] } })),
      setConcurrency: (value) => set((state) => {
        const concurrency = Number.isFinite(value) ? Math.min(8, Math.max(1, Math.round(value))) : state.settings.concurrency;
        return { settings: { ...state.settings, concurrency, speedPreset: matchPreset(concurrency, state.settings.requestDelayMs) } };
      }),
      setRequestDelayMs: (value) => set((state) => {
        const requestDelayMs = Number.isFinite(value) ? Math.min(5000, Math.max(0, Math.round(value))) : state.settings.requestDelayMs;
        return { settings: { ...state.settings, requestDelayMs, speedPreset: matchPreset(state.settings.concurrency, requestDelayMs) } };
      }),
      updateSettings: (update) => set((state) => ({ settings: { ...state.settings, ...update } })),
      saveCustomRatio: (ratio) =>
        set((state) => {
          const savedCustomRatios = [ratio, ...state.settings.savedCustomRatios.filter((item) => item.id !== ratio.id)];
          return { settings: { ...state.settings, customRatio: ratio, imageRatioFilter: "Custom", savedCustomRatios } };
        }),
      removeCustomRatio: (ratioId) =>
        set((state) => ({
          settings: {
            ...state.settings,
            savedCustomRatios: state.settings.savedCustomRatios.filter((ratio) => ratio.id !== ratioId),
          },
        })),
      addUserAgent: (agent) => set((state) => ({ userAgents: [...state.userAgents, normalizeUserAgent(agent)] })),
      updateUserAgent: (agentId, update) =>
        set((state) => ({
          userAgents: state.userAgents.map((agent) => agent.id === agentId && !agent.isPreset ? { ...agent, name: update.name, value: update.value } : agent),
        })),
      deleteUserAgent: (agentId) =>
        set((state) => {
          const agent = state.userAgents.find((item) => item.id === agentId);
          if (!agent || agent.isPreset) return state;
          const userAgents = state.userAgents.filter((item) => item.id !== agentId);
          const activeUserAgentId = state.settings.activeUserAgentId === agentId ? userAgents[0]?.id ?? "" : state.settings.activeUserAgentId;
          return { userAgents, settings: { ...state.settings, activeUserAgentId } };
        }),
      setActiveUserAgent: (agentId) => set((state) => ({ settings: { ...state.settings, activeUserAgentId: agentId } })),
      setSessionCookies: (cookies) => set((state) => ({ settings: { ...state.settings, sessionCookies: cookies } })),
      clearSessionCookies: () => set((state) => ({ settings: { ...state.settings, sessionCookies: "" } })),
      setCustomHeaders: (headers) => set((state) => ({ settings: { ...state.settings, customHeaders: headers } })),
      importUserAgents: (agents) =>
        set((state) => ({
          userAgents: [...state.userAgents, ...agents.map(normalizeUserAgent).filter((agent) => !state.userAgents.some((item) => item.value === agent.value))],
        })),
      restoreBackup: (backupId) => {
        const backup = get().backups.find((item) => item.id === backupId);
        if (!backup) return;
        set({ userAgents: mergePresetAgents(backup.profiles.map(normalizeUserAgent)) });
      },
      createBackup: (label) =>
        set((state) => ({
          backups: [{ id: createId("backup"), timestamp: Date.now(), label, outputPath: `${state.settings.outputFolder}${label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`, profiles: cloneProfiles(state.userAgents) }, ...state.backups],
        })),
      deleteBackup: (backupId) => set((state) => ({ backups: state.backups.filter((backup) => backup.id !== backupId) })),
      addDownload: (download) => {
        const id = createId("download");
        set((state) => ({ downloads: [{ ...download, id, downloadedAt: Date.now() }, ...state.downloads.filter((item) => item.url !== download.url)] }));
        return id;
      },
      updateDownload: (downloadId, update) => set((state) => ({ downloads: state.downloads.map((download) => download.id === downloadId ? { ...download, ...update } : download) })),
      deleteDownload: (downloadId) => set((state) => ({ downloads: state.downloads.filter((download) => download.id !== downloadId) })),
      clearDownloads: () => set({ downloads: [] }),
      saveWebsiteForOffline: (session, pages) => set((state) => ({ offlineWebsites: mergeOfflinePages(state.offlineWebsites, { domain: getOfflineDomain(session.targetUrl), rootUrl: session.targetUrl }, pages) })),
      saveSinglePageOffline: (url, title, html, domain) => {
        const normalizedDomain = domain.trim().toLowerCase() || getOfflineDomain(url);
        const page = createOfflinePage({ url, title, html, domain: normalizedDomain });
        set((state) => ({ offlineWebsites: mergeOfflinePages(state.offlineWebsites, { domain: normalizedDomain, rootUrl: url, siteTitle: page.title }, [page]) }));
      },
      getOfflineWebsite: (domain) => {
        const normalized = domain.trim().toLowerCase();
        return get().offlineWebsites.find((website) => website.id === normalized || website.domain === normalized);
      },
      deleteOfflineWebsite: (id) => set((state) => ({ offlineWebsites: state.offlineWebsites.filter((website) => website.id !== id) })),
      deleteOfflinePage: (websiteId, pageUrl) => set((state) => {
        const website = state.offlineWebsites.find((item) => item.id === websiteId);
        if (!website) return state;
        const normalizedUrl = normalizeOfflineUrl(pageUrl);
        const pages = Object.fromEntries(Object.entries(website.pages).filter(([url]) => normalizeOfflineUrl(url) !== normalizedUrl));
        if (Object.keys(pages).length === 0) return { offlineWebsites: state.offlineWebsites.filter((item) => item.id !== websiteId) };
        const nextWebsite = recalculateOfflineWebsite({ ...website, pages, savedAt: Date.now() });
        return { offlineWebsites: state.offlineWebsites.map((item) => item.id === websiteId ? nextWebsite : item) };
      }),
      toggleShield: () => set((state) => ({ isShieldActive: !state.isShieldActive })),
      setFilterCategory: (category, active) => set(category === "ads" ? { blockAds: active } : category === "trackers" ? { blockTrackers: active } : { blockPopups: active }),
      setBlockPolicy: (policy) => set({ blockPolicy: policy }),
      addCustomRule: (ruleText, notes) => {
        const normalized = ruleText.trim();
        if (!normalized) return;
        set((state) => {
          if (state.customRules.some((item) => item.ruleText.trim().toLowerCase() === normalized.toLowerCase())) return state;
          const newRule: CustomFilterRule = { id: createId("filter"), ruleText: normalized, enabled: true, hitsCount: 0, createdAt: new Date().toISOString(), notes: notes?.trim() || undefined };
          return { customRules: [newRule, ...state.customRules] };
        });
      },
      updateCustomRule: (id, ruleText, enabled) => {
        const normalized = ruleText.trim();
        if (!normalized) return;
        set((state) => ({ customRules: state.customRules.map((item) => item.id === id ? { ...item, ruleText: normalized, enabled } : item) }));
      },
      deleteCustomRule: (id) => set((state) => ({ customRules: state.customRules.filter((item) => item.id !== id) })),
      toggleCustomRule: (id) => set((state) => ({ customRules: state.customRules.map((item) => item.id === id ? { ...item, enabled: !item.enabled } : item) })),
      clearCustomRules: () => set({ customRules: [] }),
      importRules: (rawText) => set((state) => {
        const imported = parseImportedRules(rawText);
        const additions = imported.filter((ruleText, index, all) => ruleText && all.findIndex((item) => item.toLowerCase() === ruleText.toLowerCase()) === index && !state.customRules.some((item) => item.ruleText.toLowerCase() === ruleText.toLowerCase())).map((ruleText) => ({ id: createId("filter"), ruleText, enabled: true, hitsCount: 0, createdAt: new Date().toISOString() }));
        return additions.length > 0 ? { customRules: [...additions, ...state.customRules] } : state;
      }),
      exportRules: (format = "text") => serializeRules(get().customRules, format),
      restoreRecommendedRules: () => set((state) => {
        const existing = new Map(state.customRules.map((item) => [item.ruleText.toLowerCase(), item]));
        const restored = RECOMMENDED_CUSTOM_RULES.map((ruleText, index) => existing.get(ruleText.toLowerCase()) ?? { id: `recommended-filter-${index + 1}`, ruleText, enabled: true, hitsCount: 0, createdAt: "2026-01-01T00:00:00.000Z" });
        const custom = state.customRules.filter((item) => !RECOMMENDED_CUSTOM_RULES.some((ruleText) => ruleText.toLowerCase() === item.ruleText.toLowerCase()));
        return { customRules: [...restored, ...custom] };
      }),
      recordFilterCheck: (result) => set((state) => {
        const category = result.category ?? classifyRule(result.matchedRule ?? "");
        const customRules = result.isBlocked && result.matchedRule ? state.customRules.map((item) => item.ruleText.trim().toLowerCase() === result.matchedRule?.trim().toLowerCase() ? { ...item, hitsCount: item.hitsCount + 1 } : item) : state.customRules;
        const stats = {
          ...state.stats,
          totalChecked: state.stats.totalChecked + 1,
          totalBlocked: state.stats.totalBlocked + (result.isBlocked ? 1 : 0),
          adsBlocked: state.stats.adsBlocked + (result.isBlocked && category === "ads" ? 1 : 0),
          trackersBlocked: state.stats.trackersBlocked + (result.isBlocked && category === "trackers" ? 1 : 0),
        };
        return { stats, customRules };
      }),
      recordFilterChecks: (results) => set((state) => {
        if (results.length === 0) return state;
        let customRules = state.customRules;
        const stats = { ...state.stats };
        for (const result of results) {
          const category = result.category ?? classifyRule(result.matchedRule ?? "");
          stats.totalChecked += 1;
          if (!result.isBlocked) continue;
          stats.totalBlocked += 1;
          if (category === "ads") stats.adsBlocked += 1;
          if (category === "trackers") stats.trackersBlocked += 1;
          const matched = result.matchedRule?.trim().toLowerCase();
          if (matched) customRules = customRules.map((item) => item.ruleText.trim().toLowerCase() === matched ? { ...item, hitsCount: item.hitsCount + 1 } : item);
        }
        return { stats, customRules };
      }),
      resetStats: () => set({ stats: defaultFilterStats, customRules: get().customRules.map((item) => ({ ...item, hitsCount: 0 })) }),
      resetSettings: () => set({ settings: { ...defaultSettings, savedCustomRatios: [defaultCustomRatio] } }),
      addBookmark: (title, url, category) => {
        const normalizedUrl = normalizeBookmarkUrl(url);
        if (!normalizedUrl) return;
        set((state) => {
          const existing = state.bookmarks.find((bookmark) => bookmark.url === normalizedUrl);
          const nextTitle = bookmarkTitle(title, normalizedUrl);
          const nextCategory = category?.trim() || undefined;
          if (existing) {
            return { bookmarks: state.bookmarks.map((bookmark) => bookmark.id === existing.id ? { ...bookmark, title: nextTitle, category: nextCategory ?? bookmark.category } : bookmark) };
          }
          return { bookmarks: [{ id: createId("bookmark"), title: nextTitle, url: normalizedUrl, category: nextCategory, createdAt: Date.now() }, ...state.bookmarks] };
        });
      },
      removeBookmark: (id) => set((state) => ({ bookmarks: state.bookmarks.filter((bookmark) => bookmark.id !== id) })),
      updateBookmark: (id, updates) => {
        set((state) => {
          const current = state.bookmarks.find((bookmark) => bookmark.id === id);
          if (!current) return state;
          const nextUrl = updates.url === undefined ? current.url : normalizeBookmarkUrl(updates.url);
          if (!nextUrl || state.bookmarks.some((bookmark) => bookmark.id !== id && bookmark.url === nextUrl)) return state;
          const nextTitle = updates.title === undefined ? current.title : bookmarkTitle(updates.title, nextUrl);
          const nextCategory = updates.category === undefined ? current.category : updates.category.trim() || undefined;
          const nextNotes = updates.notes === undefined ? current.notes : updates.notes.trim() || undefined;
          return { bookmarks: state.bookmarks.map((bookmark) => bookmark.id === id ? { ...bookmark, title: nextTitle, url: nextUrl, category: nextCategory, notes: nextNotes } : bookmark) };
        });
      },
      importBookmarks: (bookmarks, mergeMode) => {
        const normalized = bookmarks.flatMap((bookmark, index) => {
          const item = normalizeBookmark(bookmark, index);
          return item ? [item] : [];
        });
        const deduplicated = Array.from(new Map(normalized.map((bookmark) => [bookmark.url, bookmark])).values());
        set((state) => {
          if (mergeMode === "replace") return { bookmarks: deduplicated };
          const byUrl = new Map(state.bookmarks.map((bookmark) => [bookmark.url, bookmark]));
          for (const bookmark of deduplicated) {
            const existing = byUrl.get(bookmark.url);
            byUrl.set(bookmark.url, existing ? { ...existing, title: bookmark.title, category: bookmark.category ?? existing.category, notes: bookmark.notes ?? existing.notes } : bookmark);
          }
          return { bookmarks: Array.from(byUrl.values()).sort((left, right) => right.createdAt - left.createdAt) };
        });
      },
      clearBookmarks: () => set({ bookmarks: [] }),
      addExclusion: (ruleText) => {
        const normalized = normalizeExclusionRule(ruleText);
        if (!normalized) return false;
        set((state) => {
          if (state.exclusions.some((rule) => rule.value === normalized.value && rule.kind === normalized.kind)) return state;
          const exclusions = [{ id: createId("exclusion"), ...normalized, createdAt: Date.now() }, ...state.exclusions];
          const purged = purgeExcludedData(state.sessions, state.downloads, exclusions);
          return { exclusions, ...purged };
        });
        return true;
      },
      removeExclusion: (id) => set((state) => ({ exclusions: state.exclusions.filter((rule) => rule.id !== id) })),
      clearExclusions: () => set({ exclusions: [] }),
    }),
    {
      name: "webcrawler-pro-storage",
      storage: appStorage(),
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<AppStore> | undefined;
        const sessions = (persisted?.sessions ?? currentState.sessions).filter((session) => !session.id.startsWith("sample-"));
        const normalizedSessions = sessions.map((session) => ({
          ...session,
          crawlMode: session.crawlMode ?? "extractor",
          targetKeywords: session.targetKeywords ?? [],
          matchKeywordsOnly: session.matchKeywordsOnly ?? false,
          progress: session.progress ?? { ...emptyProgress, processedLinks: session.links.length, discoveredFiles: session.links.filter((link) => link.fileType !== "Link").length, depthReached: session.links.reduce((depth, link) => Math.max(depth, link.depth), 0) },
        }));
        const exclusions = normalizeExclusions(persisted?.exclusions ?? currentState.exclusions);
        const purged = purgeExcludedData(normalizedSessions, persisted?.downloads ?? currentState.downloads, exclusions);
        const activeSessionId = purged.sessions.some((session) => session.id === persisted?.activeSessionId) ? persisted?.activeSessionId ?? "" : purged.sessions[0]?.id ?? "";
        return {
          ...currentState,
          ...persisted,
          clearanceCookies: Array.isArray(persisted?.clearanceCookies) ? persisted.clearanceCookies : [],
          sessions: purged.sessions,
          activeSessionId,
            settings: { ...defaultSettings, ...persisted?.settings, concurrency: persisted?.settings?.concurrency ?? 3, speedPreset: persisted?.settings?.speedPreset ?? matchPreset(3, persisted?.settings?.requestDelayMs ?? defaultSettings.requestDelayMs), savedCustomRatios: persisted?.settings?.savedCustomRatios ?? [defaultCustomRatio], sessionCookies: persisted?.settings?.sessionCookies ?? "", customHeaders: persisted?.settings?.customHeaders ?? {}, deepFileParserEnabled: persisted?.settings?.deepFileParserEnabled ?? true, stayOnSeedDomain: persisted?.settings?.stayOnSeedDomain ?? false },
           userAgents: mergePresetAgents(persisted?.userAgents ?? currentState.userAgents),
          backups: (persisted?.backups ?? currentState.backups).map((backup) => ({ ...backup, profiles: backup.profiles.map(normalizeUserAgent) })),
          downloads: purged.downloads,
          offlineWebsites: normalizeOfflineWebsites(persisted?.offlineWebsites ?? currentState.offlineWebsites),
           isShieldActive: persisted?.isShieldActive ?? currentState.isShieldActive,
           blockAds: persisted?.blockAds ?? currentState.blockAds,
           blockTrackers: persisted?.blockTrackers ?? currentState.blockTrackers,
           blockPopups: persisted?.blockPopups ?? currentState.blockPopups,
           customRules: persisted?.customRules ?? currentState.customRules,
           blockPolicy: persisted?.blockPolicy ?? currentState.blockPolicy,
           stats: { ...defaultFilterStats, ...persisted?.stats },
            bookmarks: (persisted?.bookmarks ?? currentState.bookmarks).flatMap((bookmark, index) => {
             const normalized = normalizeBookmark(bookmark, index);
              return normalized ? [normalized] : [];
            }),
            exclusions,
         };
      },
      partialize: (state) => ({
        clearanceCookies: state.clearanceCookies,
        preferences: state.preferences,
        // In-flight crawls keep their growing link arrays in memory only; they are saved once finished.
        sessions: state.sessions.filter((session) => session.status !== "Crawling" && session.status !== "Paused"),
        activeSessionId: state.activeSessionId,
        settings: state.settings,
         userAgents: state.userAgents,
          backups: state.backups,
          downloads: state.downloads,
          offlineWebsites: state.offlineWebsites,
         isShieldActive: state.isShieldActive,
         blockAds: state.blockAds,
         blockTrackers: state.blockTrackers,
         blockPopups: state.blockPopups,
         customRules: state.customRules,
         blockPolicy: state.blockPolicy,
         stats: state.stats,
           bookmarks: state.bookmarks,
           exclusions: state.exclusions,
       }),
      onRehydrateStorage: trackLoading,
    },
  ),
);

export const retryLoading = () => {
  if (useStorageStatus.getState().phase === "error") void useAppStore.persist.rehydrate();
};

export const retrySaving = () => useAppStore.setState({});

export const getStats = (sessions: CrawlSession[]) => sessions.reduce((total, session) => ({
  links: total.links + session.stats.totalLinks,
  media: total.media + session.stats.imagesCount,
}), { links: 0, media: 0 });
