/**
 * Bridge to the device WebView cookie store. On native, the hidden browser registers a reader
 * here that also sees HttpOnly cookies (for example cf_clearance), which document.cookie cannot read.
 */
export type NativeCookieReader = (url: string) => Promise<string>;

let reader: NativeCookieReader | null = null;

export const registerNativeCookieReader = (next: NativeCookieReader | null): void => {
  reader = next;
};

export const readNativeCookieHeader = async (url: string): Promise<string> => {
  if (!reader) return "";
  try {
    const header = await reader(url);
    return typeof header === "string" ? header.trim() : "";
  } catch (error) {
    console.error("Could not read cookies from the browser cookie store", error);
    return "";
  }
};
