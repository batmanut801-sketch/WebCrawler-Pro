import type { StyleProp, ViewStyle } from "react-native";

export type BrowserProfile = "desktop" | "mobile";

export const BROWSER_USER_AGENTS: Record<BrowserProfile, string> = {
  desktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  mobile: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
};

export interface BrowserJsEvent {
  kind: "error" | "active";
  message: string;
}

export interface BrowserFrameProps {
  url: string;
  profile?: BrowserProfile;
  onJsEvent?: (event: BrowserJsEvent) => void;
  onOpenExternal?: () => void;
  reloadKey: number;
  extractCookieRequest: number;
  style?: StyleProp<ViewStyle>;
  onLoadStart: () => void;
  onLoadEnd: () => void;
  onError: (message: string) => void;
  onCookiesExtracted: (cookies: string) => void;
  onUrlChange: (url: string) => void;
}
