import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { registerWebViewFetcher, type WebViewFetchRequest, type WebViewFetchResult } from "@/lib/webviewFetch";

interface PendingJob {
  id: number;
  request: WebViewFetchRequest;
  resolve: (result: WebViewFetchResult) => void;
  reject: (error: Error) => void;
}

const JOB_TIMEOUT_MS = 25000;
const POLL_SCRIPT = `
(function () {
  if (window.__fsPoll) return;
  window.__fsPoll = setInterval(function () {
    try { window.ReactNativeWebView.postMessage(JSON.stringify({ html: document.documentElement ? document.documentElement.outerHTML : "" })); } catch (e) {}
  }, 1000);
})();
true;
`;
const DEFAULT_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

/** Hidden WebView that loads one URL at a time and returns its rendered HTML. */
export function WebViewFetcher() {
  const [job, setJob] = useState<PendingJob | null>(null);
  const queueRef = useRef<PendingJob[]>([]);
  const currentRef = useRef<PendingJob | null>(null);
  const lastHtmlRef = useRef("");
  const idRef = useRef(0);

  const startNext = useCallback(() => {
    const next = queueRef.current.shift() ?? null;
    currentRef.current = next;
    lastHtmlRef.current = "";
    setJob(next);
  }, []);

  const finish = useCallback((result: WebViewFetchResult | Error) => {
    const active = currentRef.current;
    if (!active) return;
    currentRef.current = null;
    if (result instanceof Error) active.reject(result);
    else active.resolve(result);
    startNext();
  }, [startNext]);

  useEffect(() => {
    registerWebViewFetcher((request) => new Promise<WebViewFetchResult>((resolve, reject) => {
      if (request.signal.aborted) {
        reject(new Error("Request canceled."));
        return;
      }
      idRef.current += 1;
      queueRef.current.push({ id: idRef.current, request, resolve, reject });
      if (!currentRef.current) startNext();
    }));
    return () => registerWebViewFetcher(null);
  }, [startNext]);

  const jobId = job?.id;
  useEffect(() => {
    if (jobId === undefined) return undefined;
    const timer = setTimeout(() => {
      const html = lastHtmlRef.current;
      if (currentRef.current?.id === jobId) finish({ html, ready: false });
    }, JOB_TIMEOUT_MS);
    const abortHandler = () => {
      if (currentRef.current?.id === jobId) finish(new Error("Request canceled."));
    };
    currentRef.current?.request.signal.addEventListener("abort", abortHandler, { once: true });
    return () => {
      clearTimeout(timer);
      currentRef.current?.request.signal.removeEventListener("abort", abortHandler);
    };
  }, [jobId, finish]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    const active = currentRef.current;
    if (!active) return;
    try {
      const payload: unknown = JSON.parse(event.nativeEvent.data);
      const html = typeof payload === "object" && payload !== null && typeof (payload as { html?: unknown }).html === "string" ? (payload as { html: string }).html : "";
      if (!html) return;
      lastHtmlRef.current = html;
      if (active.request.isReady(html)) finish({ html, ready: true });
    } catch (error) {
      console.error("Could not read browser fetch message", error);
    }
  }, [finish]);

  const handleError = useCallback(() => finish({ html: lastHtmlRef.current, ready: false }), [finish]);

  if (!job) return null;
  return (
    <View pointerEvents="none" style={styles.host}>
      <WebView
        key={job.id}
        source={{ uri: job.request.url }}
        originWhitelist={["*"]}
        userAgent={job.request.userAgent || DEFAULT_AGENT}
        applicationNameForUserAgent=""
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        injectedJavaScript={POLL_SCRIPT}
        onMessage={handleMessage}
        onError={handleError}
        onHttpError={handleError}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { height: 360, left: 0, opacity: 0.01, position: "absolute", top: 0, width: 360, zIndex: -1 },
});
