import { Platform } from "react-native";
import { DEFAULT_BROWSER_USER_AGENT, isWebViewFetchAvailable, webViewFetch } from "@/lib/webviewFetch";
import { isUrlExcluded } from "@/lib/exclusions";
import type { BlockPolicy, CrawlMode, DiscoveredLink, FileType, ManualExclusion, NestedFileKind } from "@/store/types";
import { checkUrlAgainstFilters } from "@/lib/filterEngine";
import type { FilterResult, FilterRule } from "@/lib/filterEngine";
import { classifyNestedFile, extractNestedReferences } from "@/lib/nestedParser";
import { useAppStore } from "@/store/useAppStore";
import { readNativeCookieHeader } from "@/lib/nativeCookies";
import { createId, getExtension, getFileType, getHttpStatusText } from "@/lib/utils";

export interface CrawlOptions {
  targetUrl: string;
  maxDepth: number;
  fileTypes: string[];
  requestDelayMs: number;
  /** Parallel workers, 1-8 (default 3). */
  concurrency?: number;
  userAgent: string;
  sessionCookies?: string;
  customHeaders?: Record<string, string>;
  crawlMode: CrawlMode;
  targetKeywords: string[];
  matchKeywordsOnly: boolean;
  signal: AbortSignal;
  shouldPause: () => boolean;
  onProgress: (link: DiscoveredLink) => void;
  /** Receives buffered links in controlled batches; when set it replaces per-link onProgress calls. */
  onLinksBatch?: (links: DiscoveredLink[]) => void;
  onQueueProgress: (progress: { activeUrl?: string; queueSize: number; processedLinks: number; discoveredFiles: number; currentDepth: number; depthReached: number; lastError?: string }) => void;
  filterRules?: FilterRule[];
  isShieldActive?: boolean;
  blockPolicy?: BlockPolicy;
  onFilterCheck?: (event: { url: string; result: FilterResult }) => void;
  deepFileParserEnabled?: boolean;
  exclusionRules?: ManualExclusion[];
  getExclusionRules?: () => ManualExclusion[];
  stayOnSeedDomain?: boolean;
  getStayOnSeedDomain?: () => boolean;
  onPage?: (page: { url: string; html: string; depth: number; status: number; mimeType: string }) => void;
}

interface PageReference {
  url: string;
  fileType: FileType;
  title?: string;
  anchorText?: string;
  altText?: string;
  keywordMatch: boolean;
  nestedFrom?: NestedFileKind;
}

interface PageResponse {
  ok: boolean;
  html: string;
  status: number;
  statusText: string;
  usedBrowserFallback: boolean;
  responseTimeMs: number;
  mimeType: string;
  /** URL after redirects, when it came from a direct request. */
  finalUrl?: string;
  error?: string;
}

export interface CrawlResult {
  usedBrowserFallback: boolean;
  processedLinks: number;
  discoveredFiles: number;
  statusMessage?: string;
}

export interface LinkTestResult {
  ok: boolean;
  status: number;
  statusText: string;
  responseTimeMs: number;
  mimeType: string;
  usedBrowserFallback: boolean;
  error?: string;
}

const requestTimeoutMs = 6500;
// Phrases that only appear on real bot barriers, not on normal pages that embed a captcha widget.
const challengeMarkers = [
  "cf-chl-",
  "cf-browser-verification",
  "checking your browser",
  "verify you are human",
  "just a moment",
  "enable javascript and cookies to continue",
  "attention required",
  "ddos-guard",
];
const widgetMarkers = ["challenge-platform", "turnstile", "captcha"];

// Sleep that ends the moment the crawl is aborted, so Stop never waits on a timer.
const abortableSleep = (milliseconds: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener("abort", finish, { once: true });
  });

const FLUSH_INTERVAL_MS = 250;
const YIELD_DELAY_MS = 20;
const REFERENCES_PER_YIELD = 25;

// Gives touches (Stop), renders and garbage collection a turn on the JS thread.
const yieldToEventLoop = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, YIELD_DELAY_MS));

const waitUntilResumed = async (options: CrawlOptions): Promise<void> => {
  while (options.shouldPause() && !options.signal.aborted) await abortableSleep(160, options.signal);
};

const isAbortError = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { name?: unknown; message?: unknown };
  const message = typeof candidate.message === "string" ? candidate.message.toLowerCase() : "";
  return candidate.name === "AbortError" || message.includes("aborted");
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (typeof error === "object" && error !== null) {
    const candidate = error as { message?: unknown };
    if (typeof candidate.message === "string" && candidate.message.trim()) return candidate.message;
  }
  return fallback;
};

const visiblePageText = (html: string): string => {
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html;
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
};

const looksLikeBrowserChallenge = (html: string): boolean => {
  const normalized = html.toLowerCase();
  if (challengeMarkers.some((marker) => normalized.includes(marker))) return true;
  if (!widgetMarkers.some((marker) => normalized.includes(marker))) return false;
  // A normal content page can load a captcha script. Count it as a barrier only when it has almost no readable text.
  const text = visiblePageText(html);
  return text.length < 300 && /captcha|turnstile|challenge/.test(text);
};

const fetchWithTimeout = async (url: string, init: RequestInit, signal: AbortSignal): Promise<Response> => {
  const controller = new AbortController();
  const abortRequest = () => controller.abort();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  if (signal.aborted) controller.abort();
  signal.addEventListener("abort", abortRequest, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abortRequest);
  }
};

const desktopFallbackAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
const mobileFallbackAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const isMobileAgent = (agent: string): boolean => /iPhone|iPad|Android|Mobile/i.test(agent);
const alternateAgentFor = (agent: string): string => (isMobileAgent(agent) ? desktopFallbackAgent : mobileFallbackAgent);

const safeUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const buildRequestHeaders = (url: string, userAgent: string, referer: string | undefined, sessionCookies: string | undefined, customHeaders: Record<string, string> | undefined): Record<string, string> => {
  const target = safeUrl(url);
  const origin = target ? `${target.origin}/` : undefined;
  const refererUrl = safeUrl(referer ?? "");
  const sameOrigin = Boolean(target && refererUrl && refererUrl.origin === target.origin);
  const extension = getExtension(url);
  const isImage = ["jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "ico", "bmp"].includes(extension);
  const isData = ["js", "mjs", "json", "css", "xml", "txt", "m3u8"].includes(extension);
  const headers: Record<string, string> = {
    Accept: isImage
      ? "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
      : isData
        ? "application/json,text/javascript,text/css,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.7"
        : "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Cache-Control": "no-cache",
    "Sec-Fetch-Dest": isImage ? "image" : isData ? "empty" : "document",
    "Sec-Fetch-Mode": isImage ? "no-cors" : isData ? "cors" : "navigate",
    "Sec-Fetch-Site": referer && !sameOrigin ? "cross-site" : "same-origin",
    "Upgrade-Insecure-Requests": "1",
  };
  if (referer && refererUrl) headers.Referer = refererUrl.toString();
  else if (origin) headers.Referer = origin;
  Object.assign(headers, customHeaders ?? {});
  const clearance = useAppStore.getState().getClearanceCookieForDomain(url);
  const cookieParts = [sessionCookies?.trim(), clearance?.cookieString.trim()].filter((part): part is string => Boolean(part));
  if (cookieParts.length > 0) headers.Cookie = cookieParts.join("; ");
  // Browsers own these restricted headers; the installed app sends the configured identity.
  // Cloudflare ties cf_clearance to the User-Agent that solved the challenge.
  const clearanceAgent = clearance?.userAgent?.trim();
  if (Platform.OS !== "web") headers["User-Agent"] = clearanceAgent || userAgent?.trim() || desktopFallbackAgent;
  return headers;
};

const isAssetUrl = (url: string): boolean => ["jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "ico", "bmp", "mp4", "mp3", "pdf", "zip", "woff", "woff2"].includes(getExtension(url));

// Hosts that already needed the hidden browser. Later requests skip the direct attempt that failed.
const browserModeHosts = new Set<string>();
const AUTO_CAPTURE_NOTE = "Captured automatically by browser mode";

const hostKeyFor = (url: string): string | undefined => {
  const parsed = safeUrl(url);
  return parsed ? parsed.hostname.toLowerCase().replace(/^www\./, "") : undefined;
};

const cookiePairs = (value: string): Map<string, string> => {
  const pairs = new Map<string, string>();
  for (const part of value.split(";")) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    pairs.set(trimmed.slice(0, separator).trim(), trimmed.slice(separator + 1).trim());
  }
  return pairs;
};

/** Saves cookies from the hidden browser session (including HttpOnly cookies from the native cookie store) so later direct requests and downloads reuse the cleared session. */
const captureBrowserCookies = (url: string, cookies: string | undefined, userAgent: string | undefined): void => {
  const cookieString = cookies?.trim() ?? "";
  if (!cookieString || !/[^=;\s]+=[^;]*/.test(cookieString)) return;
  const store = useAppStore.getState();
  const existing = store.getClearanceCookieForDomain(url);
  // Never replace cookies the user saved by hand.
  if (existing && existing.notes !== AUTO_CAPTURE_NOTE) return;
  const domain = existing?.notes === AUTO_CAPTURE_NOTE ? existing.domain : hostKeyFor(url);
  if (!domain) return;
  const merged = cookiePairs(existing?.notes === AUTO_CAPTURE_NOTE ? existing.cookieString : "");
  cookiePairs(cookieString).forEach((value, name) => merged.set(name, value));
  if (merged.size === 0) return;
  const mergedCookie = Array.from(merged.entries()).map(([name, value]) => `${name}=${value}`).join("; ");
  store.setClearanceCookie({ domain, cookieString: mergedCookie, userAgent: userAgent?.trim() || existing?.userAgent, notes: AUTO_CAPTURE_NOTE });
};

const browserUserAgentFor = (url: string, userAgent: string | undefined): string =>
  useAppStore.getState().getClearanceCookieForDomain(url)?.userAgent?.trim() || userAgent?.trim() || DEFAULT_BROWSER_USER_AGENT;

/** Loads a page in the hidden real browser so JavaScript challenges can pass without user input. */
const fetchInHiddenBrowser = async (url: string, userAgent: string | undefined, signal: AbortSignal, startedAt: number): Promise<PageResponse | null> => {
  if (Platform.OS === "web" || signal.aborted || !isWebViewFetchAvailable() || isAssetUrl(url)) return null;
  const agent = browserUserAgentFor(url, userAgent);
  try {
    const rendered = await webViewFetch({
      url,
      userAgent: agent,
      signal,
      isReady: (html) => html.trim().length > 0 && !looksLikeBrowserChallenge(html),
    });
    // document.cookie cannot see HttpOnly cookies such as cf_clearance, so also read the native cookie store.
    const nativeCookies = await readNativeCookieHeader(url);
    const browserCookies = [nativeCookies, rendered.cookies?.trim() ?? ""].filter(Boolean).join("; ");
    captureBrowserCookies(url, browserCookies, agent);
    const hostKey = hostKeyFor(url);
    if (rendered.ready) {
      if (hostKey) browserModeHosts.add(hostKey);
      return { ok: true, html: rendered.html, status: 200, statusText: "OK", usedBrowserFallback: true, responseTimeMs: Date.now() - startedAt, mimeType: "text/html" };
    }
    return null;
  } catch (error) {
    console.error("Browser-mode fetch failed", error);
    return null;
  }
};

const fetchPage = async (url: string, userAgent: string, sessionCookies: string | undefined, customHeaders: Record<string, string> | undefined, signal: AbortSignal, referer?: string): Promise<PageResponse> => {
  const startedAt = Date.now();
  const originReferer = safeUrl(url)?.origin;
  const headersByAttempt = [
    buildRequestHeaders(url, userAgent, referer, sessionCookies, customHeaders),
    // 403 retry: alternate realistic agent plus the exact root origin as Referer.
    buildRequestHeaders(url, useAppStore.getState().getClearanceCookieForDomain(url)?.userAgent ? userAgent : alternateAgentFor(userAgent), originReferer ? `${originReferer}/` : undefined, sessionCookies, customHeaders),
  ];
  const isWeb = Platform.OS === "web";
  const proxyUrls = isWeb ? [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?${encodeURIComponent(url)}`,
  ] : [];
  let lastError = "The target did not return a readable page.";
  let lastResponse: { status: number; statusText: string; mimeType: string } | undefined;
  let lastHttpFailure: { status: number; statusText: string; mimeType: string } | undefined;
  // Native has no CORS limits: one direct attempt plus one retry with an alternate identity, never public proxies.
  const requests = isWeb ? [url, ...proxyUrls] : [url, url];
  const hostKey = hostKeyFor(url);
  // Once a domain needed the hidden browser, later pages go straight there instead of repeating blocked fetch attempts.
  if (!isWeb && hostKey && browserModeHosts.has(hostKey) && !signal.aborted) {
    const browserPage = await fetchInHiddenBrowser(url, userAgent, signal, startedAt);
    if (browserPage) return browserPage;
  }
  for (let index = 0; index < requests.length; index += 1) {
    const requestUrl = requests[index];
    const isProxyRequest = isWeb && index > 0;
    // Public CORS proxies are third parties: never give them cookies, tokens or custom headers.
    const headers: Record<string, string> = isProxyRequest
      ? { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9" }
      : !isWeb && index === 1 ? headersByAttempt[1] : headersByAttempt[0];
    try {
      // iOS NSURLSession replaces a manual Cookie header with its own cookie jar unless credentials are omitted.
      const init: RequestInit = !isWeb && headers.Cookie ? { headers, credentials: "omit" } : { headers };
      let response = await fetchWithTimeout(requestUrl, init, signal);
      if (isWeb && response.status === 403 && index === 0) {
        try {
          const retry = await fetchWithTimeout(requestUrl, { headers: headersByAttempt[1] }, signal);
          if (retry.ok || retry.status !== 403) response = retry;
        } catch (retryError) {
          if (signal.aborted) throw retryError;
          console.error("403 retry with an alternate user agent failed", retryError);
        }
      }
      const mimeType = response.headers.get("content-type") ?? "text/html";
      const statusText = response.statusText?.trim() || getHttpStatusText(response.status);
      lastResponse = { status: response.status, statusText, mimeType };
      const html = await response.text();
      if (!response.ok) {
        const challenge = mimeType.includes("html") && looksLikeBrowserChallenge(html);
        if (challenge) {
          // Bot walls can answer with 403, 429 or 503. Treat them all as a browser challenge.
          lastHttpFailure = { status: 403, statusText: "Browser Challenge", mimeType };
          lastError = `The target requires an interactive browser challenge for ${url}.`;
          if (!isWeb) break;
          continue;
        }
        lastHttpFailure = lastResponse;
        lastError = `Site returned ${response.status} ${statusText}.`;
        // Only a block (403) is worth retrying with another identity on native.
        if (!isWeb && response.status !== 403) break;
        continue;
      }
      if (!html.trim()) {
        lastError = `The response from ${url} was empty.`;
        continue;
      }
      if (mimeType.includes("html") && looksLikeBrowserChallenge(html)) {
        lastHttpFailure = { status: 403, statusText: "Browser Challenge", mimeType };
        lastError = `The target requires an interactive browser challenge for ${url}.`;
        continue;
      }
      // Proxy responses carry the proxy URL, so only a direct response reports the final URL.
      const responseUrl = !isProxyRequest && typeof response.url === "string" && response.url ? safeUrl(response.url) : null;
      const finalUrl = responseUrl && (responseUrl.protocol === "http:" || responseUrl.protocol === "https:") ? responseUrl.toString() : undefined;
      return {
        ok: true,
        html,
        status: response.status || 200,
        statusText,
        usedBrowserFallback: isWeb && index > 0,
        responseTimeMs: Date.now() - startedAt,
        mimeType,
        finalUrl,
      };
    } catch (error) {
      if (signal.aborted) {
        lastError = "Request canceled.";
        break;
      }
      lastError = isAbortError(error) ? "Request timed out." : getErrorMessage(error, lastError);
    }
  }
  if (!isWeb && lastHttpFailure?.status === 403 && !signal.aborted) {
    // fetch() is blocked or challenged: load the page in the hidden real browser, which shares cookies and passes challenges.
    const browserPage = await fetchInHiddenBrowser(url, userAgent, signal, startedAt);
    if (browserPage) return browserPage;
    if (isWebViewFetchAvailable() && !isAssetUrl(url)) {
      lastError = "The browser also hit a challenge. Solve it in Browser Solver, then retry.";
    } else if (signal.aborted) {
      lastError = "Request canceled.";
    }
  }
  const failure = lastHttpFailure ?? lastResponse;
  return {
    ok: false,
    html: "",
    status: failure?.status ?? 0,
    statusText: failure?.statusText ?? "Unavailable",
    usedBrowserFallback: false,
    responseTimeMs: Date.now() - startedAt,
    mimeType: failure?.mimeType ?? "text/html",
    error: lastHttpFailure ? `Site returned ${lastHttpFailure.status} ${lastHttpFailure.statusText}.` : lastError,
  };
};

const getAttribute = (tag: string, name: string): string | undefined => {
  // The name needs a boundary, so "src" does not match "data-src" or "xlink:href".
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(tag);
  const value = match?.[1] ?? match?.[2] ?? match?.[3];
  return value?.trim() || undefined;
};

const decodeHtmlEntities = (value: string): string =>
  value
    .replace(/&(amp|quot|apos|lt|gt|nbsp);/gi, (entity, name: string) => {
      const replacements: Record<string, string> = { amp: "&", apos: "'", gt: ">", lt: "<", nbsp: " ", quot: '"' };
      return replacements[name.toLowerCase()] ?? entity;
    })
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (entity, code: string) => {
      const parsed = code.toLowerCase().startsWith("x") ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
      return Number.isFinite(parsed) && parsed > 0 && parsed <= 0x10ffff ? String.fromCodePoint(parsed) : entity;
    });

const keywordMatchFor = (url: string, values: string[], keywords: string[]): boolean => {
  if (keywords.length === 0) return false;
  const searchable = `${url} ${values.join(" ")}`.toLowerCase();
  return keywords.some((keyword) => searchable.includes(keyword));
};

/** The first <base href> changes how every relative link on the page resolves. */
const resolveBaseUrl = (html: string, pageUrl: string): string => {
  const baseTag = /<base\b[^>]*>/i.exec(html)?.[0];
  const baseHref = baseTag ? getAttribute(baseTag, "href") : undefined;
  if (!baseHref) return pageUrl;
  try {
    const resolved = new URL(decodeHtmlEntities(baseHref), pageUrl);
    return resolved.protocol === "http:" || resolved.protocol === "https:" ? resolved.toString() : pageUrl;
  } catch {
    return pageUrl;
  }
};

const extractSrcsetUrls = (value: string): string[] => value.split(",").map((candidate) => candidate.trim().split(/\s+/)[0] ?? "").filter((candidate) => candidate.length > 0);

const extractReferences = (html: string, pageUrl: string, keywords: string[]): PageReference[] => {
  const baseUrl = resolveBaseUrl(html, pageUrl);
  const selfUrl = pageUrl.split("#")[0];
  const references: PageReference[] = [];
  const unique = new Set<string>();
  const addReference = (rawValue: string, details: { title?: string; anchorText?: string; altText?: string }) => {
    const decoded = decodeHtmlEntities(rawValue).trim();
    if (!decoded) return;
    try {
      const url = new URL(decoded, baseUrl).toString().split("#")[0];
      const parsed = new URL(url);
      if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || url === selfUrl || unique.has(url)) return;
      unique.add(url);
      references.push({ url, fileType: getFileType(url), ...details, keywordMatch: keywordMatchFor(url, [details.title ?? "", details.anchorText ?? "", details.altText ?? ""], keywords) });
    } catch {
      // One malformed attribute must not stop extraction from the rest of the page.
    }
  };
  const tagPattern = /<(a|area|img|source|script|link)\b[^>]*>/gi;
  let tagMatch = tagPattern.exec(html);
  while (tagMatch) {
    const tag = tagMatch[0];
    const tagName = tagMatch[1].toLowerCase();
    const title = getAttribute(tag, "title");
    const anchorText = tagName === "a" ? title : undefined;
    const altText = getAttribute(tag, "alt");
    const details = { title, anchorText, altText };
    const rawValues: string[] = [];
    const href = getAttribute(tag, "href");
    if (href) rawValues.push(href);
    const lazySource = tagName === "img" || tagName === "source" ? getAttribute(tag, "data-src") : undefined;
    const src = getAttribute(tag, "src") ?? lazySource;
    if (src) rawValues.push(src);
    if (tagName === "img" || tagName === "source" || tagName === "link") {
      const srcset = getAttribute(tag, "srcset") ?? getAttribute(tag, "data-srcset");
      if (srcset) rawValues.push(...extractSrcsetUrls(srcset));
    }
    rawValues.forEach((rawValue) => addReference(rawValue, details));
    tagMatch = tagPattern.exec(html);
  }
  const anchorPattern = /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>([\s\S]*?)<\/a>/gi;
  let anchorMatch = anchorPattern.exec(html);
  while (anchorMatch) {
    try {
      const rawHref = anchorMatch[1] ?? anchorMatch[2] ?? "";
      const url = new URL(decodeHtmlEntities(rawHref), baseUrl).toString().split("#")[0];
      const text = decodeHtmlEntities(anchorMatch[3].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      const reference = references.find((item) => item.url === url);
      if (reference && text) {
        reference.anchorText = text;
        reference.keywordMatch = keywordMatchFor(reference.url, [reference.title ?? "", reference.anchorText ?? "", reference.altText ?? ""], keywords);
      }
    } catch {
      // Ignore malformed anchors while keeping the remaining page graph usable.
    }
    anchorMatch = anchorPattern.exec(html);
  }
  return references;
};

const isWithinSeedDomain = (candidate: string, seedHost: string): boolean => {
  try {
    const host = new URL(candidate).hostname.toLowerCase();
    return host === seedHost || host.endsWith(`.${seedHost}`);
  } catch {
    return false;
  }
};

const isInternal = (candidate: string, origin: string, seedHost: string, stayOnSeedDomain: boolean): boolean => {
  if (stayOnSeedDomain) return isWithinSeedDomain(candidate, seedHost);
  try {
    return new URL(candidate).origin === origin;
  } catch {
    return false;
  }
};

const isPageReference = (reference: PageReference): boolean => reference.fileType === "Link" || ["html", "htm"].includes(getExtension(reference.url));

export const refetchLink = async (url: string, userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36", sessionCookies = "", customHeaders: Record<string, string> = {}): Promise<LinkTestResult> => {
  try {
    const response = await fetchPage(url, userAgent, sessionCookies, customHeaders, new AbortController().signal);
    return { ok: response.ok, status: response.status, statusText: response.statusText, responseTimeMs: response.responseTimeMs, mimeType: response.mimeType, usedBrowserFallback: response.usedBrowserFallback, error: response.error };
  } catch {
    return { ok: false, status: 0, statusText: "Unavailable", responseTimeMs: 0, mimeType: "text/html", usedBrowserFallback: false, error: "The link could not be re-fetched." };
  }
};

export const crawlTarget = async (options: CrawlOptions): Promise<CrawlResult> => {
  const maxDepth = Number.isFinite(options.maxDepth) ? Math.min(10, Math.max(1, Math.round(options.maxDepth))) : 1;
  const blockPolicy = options.blockPolicy ?? "tag_and_block";
  const deepFileParserEnabled = options.deepFileParserEnabled ?? true;
  const maxQueueSize = 500;
  const queue: { url: string; depth: number; referer?: string }[] = [];
  const queued = new Set<string>();
  const visited = new Set<string>();
  let usedBrowserFallback = false;
  let processedLinks = 0;
  let discoveredFiles = 0;
  let depthReached = 0;
  let lastError: string | undefined;
  let statusMessage: string | undefined;
  let targetOrigin = "";
  let targetHost = "";
  try {
    const target = new URL(options.targetUrl);
    targetOrigin = target.origin;
    targetHost = target.hostname.toLowerCase();
    if (useAppStore.getState().getClearanceCookieForDomain(options.targetUrl)) lastError = `Active clearance cookies attached for ${target.hostname}`;
  } catch {
    return { usedBrowserFallback, processedLinks, discoveredFiles, statusMessage: "The target URL is not valid." };
  }
  const getRules = () => options.getExclusionRules?.() ?? options.exclusionRules ?? [];
  const shouldStayOnSeedDomain = () => options.getStayOnSeedDomain?.() ?? options.stayOnSeedDomain ?? false;
  const isAllowedCandidate = (url: string): boolean => !isUrlExcluded(url, getRules()) && (!shouldStayOnSeedDomain() || isWithinSeedDomain(url, targetHost));
  if (isAllowedCandidate(options.targetUrl)) {
    queue.push({ url: options.targetUrl, depth: 1 });
    queued.add(options.targetUrl);
  }
  const pruneQueue = () => {
    for (let index = queue.length - 1; index >= 0; index -= 1) {
      if (!isAllowedCandidate(queue[index].url)) queue.splice(index, 1);
    }
  };
  let pendingLinks: DiscoveredLink[] = [];
  let pendingProgress: Parameters<CrawlOptions["onQueueProgress"]>[0] | undefined;
  let lastFlushAt = 0;
  const flush = (force = false) => {
    const now = Date.now();
    if (!force && now - lastFlushAt < FLUSH_INTERVAL_MS) return;
    lastFlushAt = now;
    const links = pendingLinks;
    pendingLinks = [];
    const progress = pendingProgress;
    pendingProgress = undefined;
    try {
      if (links.length > 0) {
        if (options.onLinksBatch) options.onLinksBatch(links);
        else for (const link of links) options.onProgress(link);
      }
      if (progress) options.onQueueProgress(progress);
    } catch (error) {
      console.error("Could not flush crawl updates", error);
      lastError = getErrorMessage(error, "Could not update crawl progress.");
    }
  };
  const report = (activeUrl: string | undefined, currentDepth: number) => {
    if (options.signal.aborted) return;
    pendingProgress = { activeUrl, queueSize: queue.length, processedLinks, discoveredFiles, currentDepth, depthReached, lastError };
    flush();
  };
  const recordLink = (link: DiscoveredLink) => {
    if (options.signal.aborted) return;
    pendingLinks.push(link);
    flush();
  };
  const checkCandidate = (url: string): FilterResult => {
    const result = checkUrlAgainstFilters(url, options.filterRules ?? [], options.isShieldActive ?? true);
    try {
      options.onFilterCheck?.({ url, result });
    } catch (error) {
      console.error("Could not record filter statistics", error);
      lastError = getErrorMessage(error, "Could not record filter statistics.");
    }
    return result;
  };

  const processPage = async (current: { url: string; depth: number; referer?: string }): Promise<void> => {
      if (!isAllowedCandidate(current.url) || visited.has(current.url) || current.depth > maxDepth) return;
      visited.add(current.url);
      report(current.url, current.depth);
      const page = await fetchPage(current.url, options.userAgent, options.sessionCookies, options.customHeaders, options.signal, current.referer);
      if (options.signal.aborted) return;
      processedLinks += 1;
      if (page.error) {
        lastError = page.error;
        depthReached = Math.max(depthReached, current.depth);
        // Failed pages add no links. Only a blocked entry page ends the crawl; failures deeper in the site are skipped.
        if ((page.status === 401 || page.status === 403) && current.depth === 1) {
          const host = safeUrl(current.url)?.hostname ?? current.url;
          statusMessage = useAppStore.getState().getClearanceCookieForDomain(current.url)
            ? `Protected domain (${page.status}): Clearance cookie expired or rejected by ${host}. Update cf_clearance in Clearance Cookies.`
            : `Protected domain (${page.status}): bot barrier detected. Tap 'Clearance Cookies' to add cf_clearance.`;
          queue.length = 0;
        } else if (current.depth === 1 && processedLinks === 1) {
          statusMessage = page.error;
        }
        report(undefined, current.depth);
        return;
      }
      if (page.usedBrowserFallback) usedBrowserFallback = true;
      // A redirect can change host or protocol (example.com -> https://www.example.com).
      // Follow the final URL so relative links and the seed domain stay correct.
      const pageUrl = page.finalUrl && page.finalUrl !== current.url ? page.finalUrl.split("#")[0] : current.url;
      if (pageUrl !== current.url) {
        visited.add(pageUrl);
        queued.add(pageUrl);
      }
      if (current.depth === 1) {
        const finalSeed = safeUrl(pageUrl);
        if (finalSeed) {
          targetOrigin = finalSeed.origin;
          targetHost = finalSeed.hostname.toLowerCase();
        }
      }
      try {
        options.onPage?.({ url: pageUrl, html: page.html, depth: current.depth, status: page.status, mimeType: page.mimeType });
      } catch (error) {
        console.error("Could not save crawled page for offline reading", error);
        lastError = getErrorMessage(error, "Could not save crawled page for offline reading.");
      }
      const nestedKind = deepFileParserEnabled ? classifyNestedFile(pageUrl, page.mimeType, page.html) : undefined;
      const references: PageReference[] = [];
      const referenceUrls = new Set<string>();
      if (nestedKind) {
        extractNestedReferences(page.html, pageUrl, nestedKind).forEach((nestedReference) => {
          if (referenceUrls.has(nestedReference.url)) return;
          referenceUrls.add(nestedReference.url);
          references.push({ url: nestedReference.url, fileType: getFileType(nestedReference.url), keywordMatch: keywordMatchFor(nestedReference.url, [], options.targetKeywords), nestedFrom: nestedReference.kind });
        });
      }
      extractReferences(page.html, pageUrl, options.targetKeywords).forEach((reference) => {
        if (referenceUrls.has(reference.url)) return;
        referenceUrls.add(reference.url);
        references.push(reference);
      });
      // Raw markup is no longer needed once links are extracted; drop it so it is not retained.
      page.html = "";
      references.sort((left, right) => Number(right.keywordMatch) - Number(left.keywordMatch));
      let referenceCount = 0;
      for (const reference of references) {
        if (options.signal.aborted) break;
        referenceCount += 1;
        if (referenceCount % REFERENCES_PER_YIELD === 0) await yieldToEventLoop();
        await waitUntilResumed(options);
        if (options.signal.aborted) break;
        if (!isAllowedCandidate(reference.url)) continue;
        const filterResult = checkCandidate(reference.url);
        if (filterResult.isBlocked) {
          if (blockPolicy === "tag_and_block") {
            recordLink({
              id: createId("blocked-link"),
              url: reference.url,
              depth: current.depth,
              fileType: reference.fileType,
              extension: getExtension(reference.url),
              statusCode: 0,
              statusText: "[BLOCKED BY RULE]",
              title: reference.title,
              anchorText: reference.anchorText,
              altText: reference.altText,
              keywordMatch: reference.keywordMatch,
              responseTimeMs: page.responseTimeMs,
              mimeType: page.mimeType,
              protocol: "https/1.1",
              discoveredAt: Date.now(),
              isBlocked: true,
              blockedByRule: filterResult.matchedRule,
              nestedFrom: reference.nestedFrom,
            });
          }
          continue;
        }
        const acceptedByType = options.crawlMode === "mirror" || reference.fileType === "Link" || options.fileTypes.includes(reference.fileType);
        const acceptedByKeyword = !options.matchKeywordsOnly || reference.keywordMatch;
        if (acceptedByType && acceptedByKeyword) {
          const isFile = reference.fileType !== "Link";
          if (isFile) discoveredFiles += 1;
          recordLink({
            id: createId("link"),
            url: reference.url,
            depth: current.depth,
            fileType: reference.fileType,
            extension: getExtension(reference.url),
            statusCode: page.status,
            statusText: page.statusText,
            title: reference.title,
            anchorText: reference.anchorText,
            altText: reference.altText,
            keywordMatch: reference.keywordMatch,
            responseTimeMs: page.responseTimeMs,
            mimeType: page.mimeType,
            protocol: "https/1.1",
            discoveredAt: Date.now(),
            nestedFrom: reference.nestedFrom,
          });
         }
        const nestedChild = deepFileParserEnabled ? classifyNestedFile(reference.url) : undefined;
         const shouldQueuePage = isPageReference(reference) && isInternal(reference.url, targetOrigin, targetHost, shouldStayOnSeedDomain());
         const shouldQueueNestedFile = Boolean(nestedChild);
         if (current.depth < maxDepth && isAllowedCandidate(reference.url) && (shouldQueuePage || shouldQueueNestedFile) && queue.length < maxQueueSize && !visited.has(reference.url) && !queued.has(reference.url)) {
          queued.add(reference.url);
          if (reference.keywordMatch) queue.unshift({ url: reference.url, depth: current.depth + 1, referer: pageUrl });
          else queue.push({ url: reference.url, depth: current.depth + 1, referer: pageUrl });
        }
      }
      depthReached = Math.max(depthReached, current.depth);
      report(undefined, current.depth);
  };
  let activeWorkers = 0;
  const worker = async (): Promise<void> => {
    while (!options.signal.aborted) {
      await waitUntilResumed(options);
      if (options.signal.aborted) return;
      const current = queue.shift();
      if (!current) {
        // Other workers may still add links; only finish when nothing is in flight.
        if (activeWorkers === 0) return;
        await abortableSleep(30, options.signal);
        continue;
      }
      activeWorkers += 1;
      try {
        if (options.requestDelayMs > 0) await abortableSleep(options.requestDelayMs, options.signal);
        if (!options.signal.aborted) await processPage(current);
      } catch (error) {
        if (!options.signal.aborted) {
          console.error("Crawl worker failed on a page", error);
          lastError = isAbortError(error) ? "Request canceled." : getErrorMessage(error, "A page could not be processed.");
        }
      } finally {
        activeWorkers -= 1;
      }
      await yieldToEventLoop();
    }
  };
  const workerCount = Number.isFinite(options.concurrency) ? Math.min(8, Math.max(1, Math.round(options.concurrency ?? 3))) : 3;
  try {
    pruneQueue();
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  } catch (error) {
    if (!options.signal.aborted) lastError = isAbortError(error) ? "Request canceled." : getErrorMessage(error, "The crawl could not be completed.");
  }
  if (options.signal.aborted) queue.length = 0;
  if (!options.signal.aborted) pendingProgress = { activeUrl: undefined, queueSize: queue.length, processedLinks, discoveredFiles, currentDepth: depthReached, depthReached, lastError };
  flush(true);
  return { usedBrowserFallback, processedLinks, discoveredFiles, statusMessage };
};
