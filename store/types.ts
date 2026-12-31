export type CrawlStatus = "Idle" | "Crawling" | "Paused" | "Completed" | "Stopped";
export type FileType = "Images" | "Documents" | "Audio" | "Video" | "Code" | "Link";
export type AddedVia = "preset" | "manual" | "import";
export type CrawlMode = "extractor" | "mirror";
export type DownloadStatus = "Completed" | "Downloading" | "Failed";
export type UserAgentCategory = "desktop" | "mobile" | "search" | "ai" | "social" | "dev" | "custom";
export type BlockPolicy = "silent_drop" | "tag_and_block";
export type NestedFileKind = "XML" | "RSS" | "JSON" | "JS" | "M3U";
export type ExclusionKind = "url" | "domain" | "wildcard";

export interface ManualExclusion {
  id: string;
  value: string;
  kind: ExclusionKind;
  createdAt: number;
}

export interface Bookmark {
  id: string;
  title: string;
  url: string;
  category?: string;
  createdAt: number;
  notes?: string;
}

export interface CustomFilterRule {
  id: string;
  ruleText: string;
  enabled: boolean;
  hitsCount: number;
  createdAt: string;
  notes?: string;
}

export interface FilterStats {
  totalChecked: number;
  totalBlocked: number;
  adsBlocked: number;
  trackersBlocked: number;
}

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface DiscoveredLink {
  id: string;
  url: string;
  depth: number;
  fileType: FileType;
  extension: string;
  statusCode: number;
  statusText?: string;
  aspectRatio?: string;
  ratioNumeric?: number;
  dimensions?: ImageDimensions;
  fileSizeKb?: number;
  title?: string;
  anchorText?: string;
  altText?: string;
  keywordMatch?: boolean;
  responseTimeMs?: number;
  mimeType?: string;
  protocol?: string;
  discoveredAt: number;
  isBlocked?: boolean;
  blockedByRule?: string;
  nestedFrom?: NestedFileKind;
}

export interface CrawlStats {
  totalLinks: number;
  imagesCount: number;
  docsCount: number;
  errorCount: number;
}

export interface CrawlSession {
  id: string;
  targetUrl: string;
  startTime: number;
  endTime?: number;
  maxDepth: number;
  fileTypes: string[];
  userAgent: string;
  crawlMode: CrawlMode;
  targetKeywords: string[];
  matchKeywordsOnly: boolean;
  status: CrawlStatus;
  statusMessage?: string;
  browserFallbackUsed?: boolean;
  progress: CrawlProgress;
  links: DiscoveredLink[];
  stats: CrawlStats;
}

export interface OfflinePage {
  id: string;
  url: string;
  title: string;
  html: string;
  plainText?: string;
  crawledAt: number;
  sizeBytes: number;
  domain: string;
  depth: number;
  isSeed?: boolean;
}

export interface OfflineWebsite {
  id: string;
  domain: string;
  rootUrl: string;
  siteTitle: string;
  savedAt: number;
  totalPages: number;
  totalSizeBytes: number;
  pages: Record<string, OfflinePage>;
}

export interface CrawlProgress {
  activeUrl?: string;
  queueSize: number;
  processedLinks: number;
  discoveredFiles: number;
  currentDepth: number;
  depthReached: number;
  lastError?: string;
}

export interface CustomRatioProfile {
  id: string;
  label: string;
  width: number;
  height: number;
  tolerancePct: number;
}

export interface UserAgentProfile {
  id: string;
  name: string;
  value: string;
  category: UserAgentCategory;
  isPreset: boolean;
  addedVia: AddedVia;
}

export interface UserAgentBackup {
  id: string;
  timestamp: number;
  label: string;
  profiles: UserAgentProfile[];
  outputPath?: string;
}

export type SpeedPreset = "gentle" | "balanced" | "turbo" | "custom";

export interface CrawlerSettings {
  maxDepth: number;
  imageRatioFilter: string;
  customRatio: CustomRatioProfile;
  savedCustomRatios: CustomRatioProfile[];
  minImageWidth: number;
  minImageHeight: number;
  activeUserAgentId: string;
  requestDelayMs: number;
  speedPreset: SpeedPreset;
  concurrency: number;
  crawlMode: CrawlMode;
  targetKeywords: string[];
  matchKeywordsOnly: boolean;
  stayOnSeedDomain: boolean;
  outputFolder: string;
  sessionCookies?: string;
  customHeaders?: Record<string, string>;
  deepFileParserEnabled: boolean;
}

export interface DownloadRecord {
  id: string;
  linkId: string;
  url: string;
  fileName: string;
  fileType: FileType;
  fileSizeKb?: number;
  downloadedAt: number;
  outputPath: string;
  status: DownloadStatus;
  localUri?: string;
  error?: string;
}

export interface Preferences {
  [key: string]: unknown;
}
