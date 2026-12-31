import type { ManualExclusion } from "@/store/types";

export type ExclusionKind = "url" | "domain" | "wildcard";

interface NormalizedExclusion {
  value: string;
  kind: ExclusionKind;
}

const domainPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

const normalizeUrl = (value: string): string | undefined => {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    parsed.hash = "";
    if (parsed.pathname === "/" && !parsed.search) parsed.pathname = "";
    return parsed.toString();
  } catch {
    // Plain domains and wildcards are not URLs; the caller handles them next.
    return undefined;
  }
};

export const normalizeExclusionRule = (rawValue: string): NormalizedExclusion | undefined => {
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  if (trimmed.includes("*")) return { value: trimmed.toLowerCase(), kind: "wildcard" };

  const url = normalizeUrl(trimmed);
  if (url) return { value: url, kind: "url" };

  const hostCandidate = trimmed.replace(/^\/\//, "").replace(/^\.+|\.+$/g, "").toLowerCase();
  if (!domainPattern.test(hostCandidate)) return undefined;
  return { value: hostCandidate, kind: "domain" };
};

const normalizeCandidateUrl = (rawUrl: string): string | undefined => normalizeUrl(rawUrl) ?? rawUrl.trim();

const wildcardMatches = (url: string, pattern: string): boolean => {
  const escaped = pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  try {
    return new RegExp(escaped, "i").test(url);
  } catch (error) {
    console.error("Could not compile exclusion wildcard", error);
    return false;
  }
};

export const isUrlExcluded = (rawUrl: string, rules: ManualExclusion[]): boolean => {
  const candidate = normalizeCandidateUrl(rawUrl);
  if (!candidate) return false;
  const candidateLower = candidate.toLowerCase();
  let parsedHostname: string | null = null;
  const hostname = (): string => {
    if (parsedHostname === null) {
      try {
        parsedHostname = new URL(candidate).hostname.toLowerCase();
      } catch {
        parsedHostname = "";
      }
    }
    return parsedHostname;
  };

  return rules.some((rule) => {
    if (!rule.value.trim()) return false;
    if (rule.kind === "wildcard") return wildcardMatches(candidateLower, rule.value);
    if (rule.kind === "url") return candidate === rule.value;
    const host = hostname();
    return Boolean(host) && (host === rule.value || host.endsWith(`.${rule.value}`));
  });
};

export const getExclusionDomain = (rawUrl: string): string | undefined => {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.toLowerCase();
  } catch (error) {
    console.error("Could not read exclusion domain", error);
    return undefined;
  }
};
