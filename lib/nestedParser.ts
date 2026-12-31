import type { NestedFileKind } from "@/store/types";

export interface NestedReference {
  url: string;
  kind: NestedFileKind;
}

const mediaExtensions = "jpg|jpeg|png|gif|webp|avif|svg|bmp|ico|mp3|wav|aac|m4a|ogg|mp4|webm|mov|mkv|m4s|ts|pdf|json|jsonld|xml|rss|atom|js|mjs|css|m3u|m3u8";
const relativeMediaPattern = new RegExp(`(?:^|/)[^/?#]+\\.(?:${mediaExtensions})(?:[?#].*)?$`, "i");
const javascriptAssetPattern = /["'`]([^"'`\s<>]*\.(?:jpg|jpeg|png|gif|webp|avif|svg|bmp|ico|mp3|wav|aac|m4a|ogg|mp4|webm|mov|mkv|m4s|ts|pdf|json|jsonld|xml|rss|atom|js|mjs|css|m3u|m3u8)(?:[?#][^"'`\s<>]*)?)["'`]/gi;

const decodeEntities = (value: string): string => value
  .replace(/&amp;/gi, "&")
  .replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">");

const normalizeCandidate = (value: string): string => decodeEntities(value)
  .trim()
  .replace(/^['"`]+|['"`]+$/g, "")
  .replace(/\\\//g, "/")
  .replace(/[),.;!?\]}]+$/g, "");

const isRelativeMediaPath = (value: string): boolean => {
  const normalized = value.trim();
  return relativeMediaPattern.test(normalized) || /^\/(?:api|assets?|static|media|images?|videos?|audio|chunks?)\//i.test(normalized);
};

const resolveCandidate = (rawValue: string, baseUrl: string, allowRelativeMedia: boolean): string | undefined => {
  const value = normalizeCandidate(rawValue);
  if (!value || value.startsWith("#") || /^(?:data|blob|mailto|javascript|tel):/i.test(value)) return undefined;
  const absolute = /^(?:https?:)?\/\//i.test(value);
  if (!absolute && allowRelativeMedia && !isRelativeMediaPath(value)) return undefined;
  try {
    const resolved = new URL(value, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return undefined;
    return resolved.toString();
  } catch {
    return undefined;
  }
};

const createCollector = (baseUrl: string, kind: NestedFileKind) => {
  const references: NestedReference[] = [];
  const seen = new Set<string>();
  return {
    add: (value: string, allowRelativeMedia = false) => {
      const resolved = resolveCandidate(value, baseUrl, allowRelativeMedia);
      if (!resolved || seen.has(resolved)) return;
      seen.add(resolved);
      references.push({ url: resolved, kind });
    },
    values: () => references,
  };
};

const collectMatches = (content: string, pattern: RegExp, add: (value: string) => void): void => {
  let match = pattern.exec(content);
  while (match) {
    const value = match[1] ?? match[0];
    add(value);
    match = pattern.exec(content);
  }
};

const extractXml = (content: string, baseUrl: string, kind: NestedFileKind): NestedReference[] => {
  const collector = createCollector(baseUrl, kind);
  collectMatches(content, /<(?:loc|link)\b[^>]*>([\s\S]*?)<\/(?:loc|link)>/gi, (value) => collector.add(value.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ")));
  collectMatches(content, /\b(?:href|src|url)\s*=\s*["']([^"']+)["']/gi, (value) => collector.add(value));
  return collector.values();
};

const extractJson = (content: string, baseUrl: string): NestedReference[] => {
  const collector = createCollector(baseUrl, "JSON");
  const addString = (value: string) => collector.add(value, true);
  const visit = (value: unknown): void => {
    if (typeof value === "string") {
      addString(value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (typeof value === "object" && value !== null) {
      Object.values(value).forEach(visit);
    }
  };
  try {
    const normalized = content.trim().replace(/^\uFEFF/, "").replace(/^\)\]\}',?\s*/, "");
    visit(JSON.parse(normalized) as unknown);
  } catch {
    collectMatches(content, /["']([^"']+)["']/g, addString);
  }
  return collector.values();
};

const extractJavaScript = (content: string, baseUrl: string): NestedReference[] => {
  const collector = createCollector(baseUrl, "JS");
  collectMatches(content, /https?:\/\/[^\s"'<>]+/gi, (value) => collector.add(value));
  collectMatches(content, /\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}[^\s"'<>]*/gi, (value) => collector.add(value));
  collectMatches(content, /["'`]((?:\/api\/|\/(?:assets?|static|media|images?|videos?|audio|chunks?)\/)[^"'`\s<>]+)["'`]/gi, (value) => collector.add(value));
  collectMatches(content, /(?:^|["'`\s(])((?:\/api\/)[^\s"'`<>),;)]*)/gim, (value) => collector.add(value));
  collectMatches(content, javascriptAssetPattern, (value) => collector.add(value, true));
  return collector.values();
};

const extractPlaylist = (content: string, baseUrl: string): NestedReference[] => {
  const collector = createCollector(baseUrl, "M3U");
  const isPlaylistReference = (value: string): boolean => /^(?:https?:|\/\/|\.{0,2}\/)|\.(?:m3u8?|ts|aac|mp4|m4s)(?:[?#]|$)/i.test(value.trim());
  collectMatches(content, /\b(?:URI|url)\s*=\s*["']([^"']+)["']/gi, (value) => collector.add(value));
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("#")) {
      if (trimmed.startsWith("#EXTINF")) {
        const comma = trimmed.indexOf(",");
        const candidate = comma >= 0 ? trimmed.slice(comma + 1) : "";
        if (isPlaylistReference(candidate)) collector.add(candidate);
      }
      return;
    }
    collector.add(trimmed);
  });
  return collector.values();
};

export const classifyNestedFile = (url: string, mimeType = "", content = ""): NestedFileKind | undefined => {
  let extension = "";
  try {
    extension = new URL(url).pathname.toLowerCase().split(".").pop() ?? "";
  } catch {
    extension = "";
  }
  const mime = mimeType.toLowerCase();
  const sample = content.trim().slice(0, 500).toLowerCase();
  if (extension === "m3u" || extension === "m3u8" || mime.includes("mpegurl") || mime.includes("mpeg-url")) return "M3U";
  if (extension === "rss" || extension === "atom" || mime.includes("rss") || mime.includes("atom") || /<(?:rss|feed)\b/.test(sample)) return "RSS";
  if (extension === "xml" || mime.includes("xml") || /<(?:urlset|sitemapindex)\b/.test(sample)) return "XML";
  if (["json", "jsonld"].includes(extension) || mime.includes("json")) return "JSON";
  if (["js", "mjs"].includes(extension) || mime.includes("javascript") || mime.includes("ecmascript")) return "JS";
  return undefined;
};

export const extractNestedReferences = (content: string, baseUrl: string, kind: NestedFileKind): NestedReference[] => {
  if (!content.trim()) return [];
  switch (kind) {
    case "XML": return extractXml(content, baseUrl, kind);
    case "RSS": return extractXml(content, baseUrl, kind);
    case "JSON": return extractJson(content, baseUrl);
    case "JS": return extractJavaScript(content, baseUrl);
    case "M3U": return extractPlaylist(content, baseUrl);
  }
};
