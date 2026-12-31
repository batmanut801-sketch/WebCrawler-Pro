/** Bridge between the crawler and a mounted hidden WebView (genuine WebKit TLS fingerprint, shared cookies). */
export interface WebViewFetchRequest {
  url: string;
  userAgent?: string;
  signal: AbortSignal;
  /** True when the HTML is a real page rather than a bot challenge. */
  isReady: (html: string) => boolean;
}

export interface WebViewFetchResult {
  html: string;
  ready: boolean;
  /** Cookies readable by page JavaScript (document.cookie) after the page loaded. */
  cookies?: string;
}

/** User agent of the hidden browser when the caller does not choose one. */
export const DEFAULT_BROWSER_USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

type WebViewFetcher = (request: WebViewFetchRequest) => Promise<WebViewFetchResult>;

let fetcher: WebViewFetcher | null = null;

export const registerWebViewFetcher = (next: WebViewFetcher | null): void => {
  fetcher = next;
};

export const isWebViewFetchAvailable = (): boolean => fetcher !== null;

export const webViewFetch = (request: WebViewFetchRequest): Promise<WebViewFetchResult> =>
  fetcher ? fetcher(request) : Promise.reject(new Error("The browser fetcher is not available."));
