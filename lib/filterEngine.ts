export type FilterCategory = "ads" | "trackers" | "popups";

export interface FilterRule {
  ruleText: string;
  category?: FilterCategory;
  enabled?: boolean;
  id?: string;
  source?: "standard" | "custom";
}

export interface FilterResult {
  isBlocked: boolean;
  matchedRule?: string;
  reason?: string;
  category?: FilterCategory;
}

export interface CustomRuleInput {
  id: string;
  ruleText: string;
  enabled: boolean;
  hitsCount: number;
  createdAt: string;
  notes?: string;
}

export interface FilterSettingsInput {
  isShieldActive: boolean;
  blockAds: boolean;
  blockTrackers: boolean;
  blockPopups: boolean;
  customRules: CustomRuleInput[];
}

const categoryLabels: Record<FilterCategory, string> = {
  ads: "Advertising",
  trackers: "Analytics and tracking",
  popups: "Popunders and interstitials",
};

const rule = (ruleText: string, category: FilterCategory): FilterRule => ({
  ruleText,
  category,
  source: "standard",
});

// A compact, high-impact shield that is useful without downloading a remote list.
export const STANDARD_SHIELD_BLOCKLIST: FilterRule[] = [
  rule("doubleclick.net", "ads"),
  rule("googlesyndication.com", "ads"),
  rule("googleadservices.com", "ads"),
  rule("adservice.google.com", "ads"),
  rule("criteo.com", "ads"),
  rule("taboola.com", "ads"),
  rule("outbrain.com", "ads"),
  rule("adnxs.com", "ads"),
  rule("rubiconproject.com", "ads"),
  rule("adroll.com", "ads"),
  rule("amazon-adsystem.com", "ads"),
  rule("moatads.com", "ads"),
  rule("openx.net", "ads"),
  rule("pubmatic.com", "ads"),
  rule("casalemedia.com", "ads"),
  rule("advertising.com", "ads"),
  rule("adform.net", "ads"),
  rule("smartadserver.com", "ads"),
  rule("bidvertiser.com", "ads"),
  rule("buysellads.com", "ads"),
  rule("contextweb.com", "ads"),
  rule("indexexchange.com", "ads"),
  rule("sovrn.com", "ads"),
  rule("33across.com", "ads"),
  rule("lijit.com", "ads"),
  rule("sharethrough.com", "ads"),
  rule("yieldmo.com", "ads"),
  rule("media.net", "ads"),
  rule("zedo.com", "ads"),
  rule("adcolony.com", "ads"),
  rule("unityads.unity3d.com", "ads"),
  rule("applovin.com", "ads"),
  rule("ironsource.com", "ads"),
  rule("inmobi.com", "ads"),
  rule("chartboost.com", "ads"),
  rule("revcontent.com", "ads"),
  rule("mgid.com", "ads"),
  rule("adsrvr.org", "ads"),
  rule("stackadapt.com", "ads"),
  rule("popads.net", "popups"),
  rule("popcash.net", "popups"),
  rule("popunder.net", "popups"),
  rule("interstitial", "popups"),
  rule("popunder", "popups"),
  rule("google-analytics.com", "trackers"),
  rule("googletagmanager.com", "trackers"),
  rule("scorecardresearch.com", "trackers"),
  rule("hotjar.com", "trackers"),
  rule("clarity.ms", "trackers"),
  rule("facebook.com/tr/", "trackers"),
  rule("connect.facebook.net", "trackers"),
  rule("mixpanel.com", "trackers"),
  rule("segment.io", "trackers"),
  rule("segment.com", "trackers"),
  rule("amplitude.com", "trackers"),
  rule("heap.io", "trackers"),
  rule("fullstory.com", "trackers"),
  rule("mouseflow.com", "trackers"),
  rule("matomo.cloud", "trackers"),
  rule("quantserve.com", "trackers"),
  rule("analytics.twitter.com", "trackers"),
  rule("ads-twitter.com", "trackers"),
  rule("linkedin.com/insight", "trackers"),
  rule("bat.bing.com", "trackers"),
  rule("pixel.facebook.com", "trackers"),
  rule("snap.licdn.com", "trackers"),
  rule("ct.pinterest.com", "trackers"),
  rule("tiktok.com/i18n/pixel", "trackers"),
  rule("reddit.com/api/pixel", "trackers"),
  rule("branch.io", "trackers"),
  rule("appsflyer.com", "trackers"),
  rule("adjust.com", "trackers"),
  rule("doubleverify.com", "trackers"),
  rule("newrelic.com", "trackers"),
  rule("sentry.io", "trackers"),
];

export const RECOMMENDED_CUSTOM_RULES = [
  "||doubleclick.net^",
  "*/ads/*",
  "*banner*",
  "*sponsor*",
  "||criteo.com^",
] as const;

const isFilterCategory = (value: unknown): value is FilterCategory => value === "ads" || value === "trackers" || value === "popups";

export const classifyRule = (ruleText: string): FilterCategory => {
  const normalized = ruleText.toLowerCase();
  if (/(popunder|popup|interstitial|popads|popcash)/.test(normalized)) return "popups";
  if (/(analytics|telemetry|tracker|tracking|pixel|beacon|collect|fingerprint|hotjar|clarity|mixpanel|segment|amplitude|sentry)/.test(normalized)) return "trackers";
  return "ads";
};

const stripOptions = (value: string): string => {
  if (value.startsWith("/")) return value;
  return value.split("$")[0] ?? value;
};

const escapeRegExp = (value: string): string => value.replace(/[\\^$+.?()[\]{}|]/g, "\\$&");

const matchesRegexRule = (pattern: string, searchable: string): boolean => {
  if (!pattern.startsWith("/") || pattern.length < 2) return false;
  const closingSlash = pattern.lastIndexOf("/");
  if (closingSlash <= 0) return false;
  const body = pattern.slice(1, closingSlash);
  const flags = pattern.slice(closingSlash + 1).replace(/[^dgimsuvy]/g, "");
  try {
    return new RegExp(body, flags.includes("i") ? flags : `${flags}i`).test(searchable);
  } catch (error) {
    console.error("Invalid filter regex", error);
    return false;
  }
};

const matchesWildcard = (pattern: string, searchable: string): boolean => {
  // escapeRegExp turns ^ into \^, so the separator swap must match the escaped caret.
  const expression = pattern.split("*").map((part) => escapeRegExp(part).replace(/\\\^/g, "[^a-z0-9_.%-]")).join(".*");
  try {
    return new RegExp(expression, "i").test(searchable);
  } catch (error) {
    console.error("Invalid wildcard filter", error);
    return false;
  }
};

const matchesDomainRule = (pattern: string, url: string, searchable: string): boolean => {
  const domainPattern = pattern.slice(2).replace(/\^.*$/, "");
  if (!domainPattern) return false;
  const [hostPattern, ...pathParts] = domainPattern.split("/");
  const pathPattern = pathParts.length > 0 ? `/${pathParts.join("/")}` : "";
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    const normalizedHost = hostPattern.replace(/^\*\./, "").toLowerCase();
    const hostMatches = hostname === normalizedHost || hostname.endsWith(`.${normalizedHost}`);
    return hostMatches && (!pathPattern || `${parsed.pathname}${parsed.search}`.toLowerCase().includes(pathPattern.toLowerCase()));
  } catch (error) {
    console.error("Could not parse URL while matching filter", error);
    return searchable.includes(domainPattern.toLowerCase());
  }
};

const matchesRule = (url: string, ruleText: string): boolean => {
  const normalizedUrl = url.trim().toLowerCase();
  const rawPattern = stripOptions(ruleText.trim().toLowerCase());
  if (!rawPattern) return false;
  if (matchesRegexRule(rawPattern, normalizedUrl)) return true;
  if (rawPattern.startsWith("||")) return matchesDomainRule(rawPattern, url, normalizedUrl);
  if (rawPattern.includes("*")) return matchesWildcard(rawPattern, normalizedUrl);
  const plainPattern = rawPattern.replace(/^\|/, "").replace(/\|$/, "").replace(/\^/g, "");
  return normalizedUrl.includes(plainPattern);
};

const ruleMatchesUrl = (url: string, filterRule: FilterRule): boolean => matchesRule(url, filterRule.ruleText);

export const checkUrlAgainstFilters = (url: string, rules: FilterRule[], isShieldActive: boolean): FilterResult => {
  if (!isShieldActive || !url.trim()) return { isBlocked: false };
  const enabledRules = rules.filter((item) => item.enabled !== false && item.ruleText.trim());
  const exception = enabledRules.find((item) => item.ruleText.trim().startsWith("@@") && ruleMatchesUrl(url, { ...item, ruleText: item.ruleText.trim().slice(2) }));
  if (exception) return { isBlocked: false };
  const matched = enabledRules.find((item) => !item.ruleText.trim().startsWith("@@") && ruleMatchesUrl(url, item));
  if (!matched) return { isBlocked: false };
  const category = isFilterCategory(matched.category) ? matched.category : classifyRule(matched.ruleText);
  return {
    isBlocked: true,
    matchedRule: matched.ruleText,
    reason: `${categoryLabels[category]} rule matched`,
    category,
  };
};

export const buildFilterRules = (settings: FilterSettingsInput): FilterRule[] => {
  const enabledCategories = new Set<FilterCategory>();
  if (settings.blockAds) enabledCategories.add("ads");
  if (settings.blockTrackers) enabledCategories.add("trackers");
  if (settings.blockPopups) enabledCategories.add("popups");
  const standardRules = STANDARD_SHIELD_BLOCKLIST.filter((item) => item.category !== undefined && enabledCategories.has(item.category));
  const customRules = settings.customRules
    .filter((item) => item.enabled && (item.ruleText.trim().startsWith("@@") || enabledCategories.has(classifyRule(item.ruleText))))
    .map((item) => ({ id: item.id, ruleText: item.ruleText, category: classifyRule(item.ruleText), enabled: item.enabled, source: "custom" as const }));
  return [...customRules, ...standardRules];
};

export const parseImportedRules = (rawText: string): string[] => {
  const source = rawText.trim();
  if (!source) return [];
  try {
    const parsed: unknown = JSON.parse(source);
    const values = Array.isArray(parsed) ? parsed : typeof parsed === "object" && parsed !== null && "rules" in parsed && Array.isArray(parsed.rules) ? parsed.rules : [parsed];
    return values.flatMap((value) => {
      if (typeof value === "string") return [value.trim()];
      if (typeof value === "object" && value !== null && "ruleText" in value && typeof value.ruleText === "string") return [value.ruleText.trim()];
      return [];
    }).filter(Boolean);
  } catch {
    // Plain text lists are the normal case, not an error.
  }
  return source.split(/\r?\n/).flatMap((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("!") || trimmed.startsWith("[") || trimmed.startsWith("#")) return [];
    const hostsEntry = /^(?:0\.0\.0\.0|127\.0\.0\.1|::1)\s+([^\s#]+)/.exec(trimmed);
    return [hostsEntry ? `||${hostsEntry[1]}^` : trimmed];
  });
};

export const serializeRules = (rules: CustomRuleInput[], format: "text" | "json" = "text"): string => {
  if (format === "json") return JSON.stringify(rules, null, 2);
  return rules.map((item) => item.ruleText).join("\n");
};
