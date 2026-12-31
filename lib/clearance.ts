import { useAppStore } from "@/store/useAppStore";

/** Cookie + User-Agent headers for a URL when clearance cookies are saved for its domain. */
export const getClearanceHeaders = (url: string): Record<string, string> => {
  const entry = useAppStore.getState().getClearanceCookieForDomain(url);
  if (!entry) return {};
  const headers: Record<string, string> = { Cookie: entry.cookieString };
  if (entry.userAgent?.trim()) headers["User-Agent"] = entry.userAgent.trim();
  return headers;
};
