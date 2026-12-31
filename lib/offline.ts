import type { OfflinePage } from "@/store/types";
import { createId } from "@/lib/utils";

export const getOfflineDomain = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "offline-site";
  }
};

export const normalizeOfflineUrl = (url: string, baseUrl?: string): string => {
  try {
    const resolved = new URL(url, baseUrl);
    resolved.hash = "";
    return resolved.toString();
  } catch {
    return url.trim();
  }
};

export const getOfflinePath = (url: string): string => {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname || "/"}${parsed.search}`;
  } catch {
    return url;
  }
};

export const getUtf8ByteLength = (value: string): number => {
  try {
    return new TextEncoder().encode(value).byteLength;
  } catch {
    return encodeURIComponent(value).replace(/%[A-F\d]{2}|./gi, "x").length;
  }
};

const decodeEntities = (value: string): string => value
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/&lt;/gi, "<")
  .replace(/&gt;/gi, ">")
  .replace(/&quot;/gi, '"')
  .replace(/&#39;/gi, "'");

export const htmlToPlainText = (html: string): string => decodeEntities(
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<br\s*\/?>(?=.)/gi, "\n")
    .replace(/<\/p\s*>/gi, "\n\n")
    .replace(/<\/h[1-6]\s*>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim(),
);

export const getOfflineTitle = (html: string, url: string, fallback?: string): string => {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const normalized = title ? decodeEntities(title.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) : "";
  if (normalized) return normalized;
  if (fallback?.trim()) return fallback.trim();
  return getOfflineDomain(url);
};

export const createOfflinePage = (input: {
  url: string;
  title?: string;
  html: string;
  domain: string;
  depth?: number;
  isSeed?: boolean;
}): OfflinePage => {
  const url = normalizeOfflineUrl(input.url);
  return {
    id: createId("offline-page"),
    url,
    title: getOfflineTitle(input.html, url, input.title),
    html: input.html,
    plainText: htmlToPlainText(input.html),
    crawledAt: Date.now(),
    sizeBytes: getUtf8ByteLength(input.html),
    domain: input.domain.toLowerCase(),
    depth: input.depth ?? 1,
    isSeed: input.isSeed,
  };
};

export const pageIsReadableOffline = (url: string, mimeType?: string): boolean => {
  const normalizedMime = mimeType?.toLowerCase() ?? "";
  if (normalizedMime.includes("html") || normalizedMime.includes("xhtml")) return true;
  try {
    return ["html", "htm"].includes(new URL(url).pathname.split(".").pop()?.toLowerCase() ?? "");
  } catch {
    return false;
  }
};

export const withOfflineBase = (html: string, url: string): string => {
  if (/<base\b/i.test(html)) return html;
  const headMatch = /<head\b[^>]*>/i.exec(html);
  const baseTag = `<base href="${url.replace(/"/g, "&quot;")}">`;
  return headMatch ? html.replace(headMatch[0], `${headMatch[0]}${baseTag}`) : `${baseTag}${html}`;
};
