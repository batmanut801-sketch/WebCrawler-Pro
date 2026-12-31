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
}

type WebViewFetcher = (request: WebViewFetchRequest) => Promise<WebViewFetchResult>;

let fetcher: WebViewFetcher | null = null;

export const registerWebViewFetcher = (next: WebViewFetcher | null): void => {
  fetcher = next;
};

export const isWebViewFetchAvailable = (): boolean => fetcher !== null;

export const webViewFetch = (request: WebViewFetchRequest): Promise<WebViewFetchResult> =>
  fetcher ? fetcher(request) : Promise.reject(new Error("The browser fetcher is not available."));
