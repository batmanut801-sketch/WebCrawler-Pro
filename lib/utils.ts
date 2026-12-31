import type { CrawlStatus, CustomRatioProfile, DiscoveredLink, FileType, ImageDimensions, UserAgentProfile } from "@/store/types";

export const createId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const getExtension = (url: string): string => {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const match = /\.([a-z0-9]{1,8})$/.exec(pathname);
    return match?.[1] ?? "html";
  } catch {
    return "html";
  }
};

const extensionGroups: Array<{ type: FileType; extensions: string[] }> = [
  { type: "Images", extensions: ["jpg", "jpeg", "png", "webp", "svg", "gif", "avif"] },
  { type: "Documents", extensions: ["pdf", "doc", "docx", "xls", "xlsx", "txt", "md"] },
  { type: "Audio", extensions: ["mp3", "wav", "aac", "m4a", "ogg"] },
  { type: "Video", extensions: ["mp4", "webm", "mov", "mkv"] },
  { type: "Code", extensions: ["json", "jsonld", "xml", "rss", "atom", "m3u", "m3u8", "csv", "html", "htm", "css", "js", "mjs", "jsx", "ts", "tsx"] },
];

export const getFileType = (url: string): FileType => {
  const extension = getExtension(url);
  const group = extensionGroups.find((item) => item.extensions.includes(extension));
  return group?.type ?? "Link";
};

export const formatRatio = (width: number, height: number): string => {
  const value = width / height;
  if (!Number.isFinite(value)) return "--";
  return `${value.toFixed(value >= 10 ? 1 : 2)}:1`;
};

export const formatBytes = (kilobytes?: number): string => {
  if (!kilobytes) return "size n/a";
  if (kilobytes >= 1024) return `${(kilobytes / 1024).toFixed(1)} MB`;
  return `${Math.round(kilobytes)} KB`;
};

export const formatDate = (timestamp?: number): string => {
  if (!timestamp) return "Not finished";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(timestamp);
};

export const formatDuration = (start?: number, end = Date.now()): string => {
  if (!start) return "00:00";
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
};

const httpStatusNames: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  301: "Moved Permanently",
  302: "Found",
  304: "Not Modified",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  408: "Request Timeout",
  429: "Too Many Requests",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
  504: "Gateway Timeout",
};

export const getHttpStatusText = (status: number): string => status > 0 ? httpStatusNames[status] ?? (status >= 400 ? "Request Failed" : status >= 300 ? "Redirect" : "OK") : "Unavailable";

export const isRestrictedStatus = (statusCode: number, statusText?: string): boolean => {
  if (statusCode === 401 || statusCode === 403) return true;
  const normalized = statusText?.toLowerCase() ?? "";
  if (/\b401\b|\b403\b/.test(normalized)) return true;
  return ["captcha", "challenge", "cloudflare", "forbidden", "restricted", "turnstile"].some((term) => normalized.includes(term));
};

export const crawlStatusLabel = (status: CrawlStatus, browserFallbackUsed = false, statusMessage?: string): string => statusMessage ?? (status === "Completed" && browserFallbackUsed ? "Completed (Browser Mode)" : status);

export const cloneProfiles = (profiles: UserAgentProfile[]): UserAgentProfile[] => profiles.map((profile) => ({ ...profile }));

export const ratioFromLink = (link: DiscoveredLink): number | undefined => {
  if (link.ratioNumeric) return link.ratioNumeric;
  const dimensions = link.dimensions;
  return dimensions ? dimensions.width / dimensions.height : undefined;
};

export const matchesRatio = (link: DiscoveredLink, filter: string, custom: CustomRatioProfile): boolean => {
  if (filter === "Any Ratio") return true;
  const ratio = ratioFromLink(link);
  if (!ratio) return false;
  const target = filter === "Custom" ? custom.width / custom.height : ratioValue(filter);
  if (!target) return false;
  return Math.abs(ratio - target) / target <= (filter === "Custom" ? custom.tolerancePct : 7) / 100;
};

export const ratioValue = (value: string): number | undefined => {
  const [width, height] = value.split(":").map(Number);
  return width && height ? width / height : undefined;
};

export const dimensionsFor = (width: number, height: number): ImageDimensions => ({ width, height });
