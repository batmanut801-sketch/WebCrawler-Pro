import { useCallback, useEffect, useRef, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import { BROWSER_USER_AGENTS, type BrowserFrameProps } from "./BrowserFrame.types";

type WebViewErrorEvent = Parameters<NonNullable<ComponentProps<typeof WebView>["onError"]>>[0];

const INJECTED_BEFORE = `
(function () {
  function post(payload) { try { window.ReactNativeWebView.postMessage(JSON.stringify(payload)); } catch (e) {} }
  window.addEventListener("error", function (event) { post({ type: "js_error", message: String(event && event.message || "Script error") }); });
  window.addEventListener("unhandledrejection", function (event) {
    var reason = event && event.reason;
    post({ type: "js_error", message: "Unhandled rejection: " + String(reason && reason.message || reason) });
  });
  window.open = function (url) { if (url) { window.location.href = String(url); } return window; };
})();
true;
`;
const INJECTED_AFTER = 'try{window.ReactNativeWebView.postMessage(JSON.stringify({type:"js_active"}));}catch(e){}true;';

export function BrowserFrame({ url, profile = "mobile", onJsEvent, reloadKey, extractCookieRequest, onLoadStart, onLoadEnd, onError, onCookiesExtracted, onUrlChange, style }: BrowserFrameProps) {
  const webViewRef = useRef<WebView>(null);
  const handleLoadStart = useCallback(() => onLoadStart(), [onLoadStart]);
  const handleLoadEnd = useCallback(() => onLoadEnd(), [onLoadEnd]);
  const handleError = useCallback((event: WebViewErrorEvent) => onError(event.nativeEvent.description || "The target could not be loaded in the in-app browser."), [onError]);
  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const payload: unknown = JSON.parse(event.nativeEvent.data);
      if (typeof payload !== "object" || payload === null) return;
      const message = payload as { type?: unknown; value?: unknown; message?: unknown };
      if (message.type === "js_error") {
        onJsEvent?.({ kind: "error", message: typeof message.message === "string" ? message.message.slice(0, 160) : "Unknown script error" });
        return;
      }
      if (message.type === "js_active") {
        onJsEvent?.({ kind: "active", message: "JS Active" });
        return;
      }
      if (message.type === "cookies" && typeof message.value === "string") onCookiesExtracted(message.value);
    } catch (error) {
      console.error("Could not read browser cookie message", error);
      onError("The browser returned an unreadable cookie response.");
    }
  }, [onCookiesExtracted, onError, onJsEvent]);
  const handleProcessTerminated = useCallback(() => {
    console.error("Browser content process terminated");
    onJsEvent?.({ kind: "error", message: "Page process was terminated; reloading" });
    webViewRef.current?.reload();
  }, [onJsEvent]);
  const handleNavigation = useCallback((state: WebViewNavigation) => onUrlChange(state.url), [onUrlChange]);

  useEffect(() => {
    if (extractCookieRequest === 0 || !webViewRef.current) return;
    webViewRef.current.injectJavaScript('(function(){try{window.ReactNativeWebView.postMessage(JSON.stringify({type:"cookies",value:document.cookie||""}));}catch(error){window.ReactNativeWebView.postMessage(JSON.stringify({type:"cookies",value:""}));}})();true;');
  }, [extractCookieRequest]);

  return (
    <View style={[styles.container, style]}>
      <WebView
        key={`${url}-${reloadKey}-${profile}`}
        ref={webViewRef}
        source={{ uri: url }}
        originWhitelist={["*"]}
        userAgent={BROWSER_USER_AGENTS[profile]}
        applicationNameForUserAgent=""
        javaScriptEnabled
        domStorageEnabled
        javaScriptCanOpenWindowsAutomatically
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsBackForwardNavigationGestures
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        mixedContentMode="always"
        setSupportMultipleWindows={false}
        injectedJavaScriptBeforeContentLoaded={INJECTED_BEFORE}
        injectedJavaScript={INJECTED_AFTER}
        onContentProcessDidTerminate={handleProcessTerminated}
        onLoadStart={handleLoadStart}
        onLoadEnd={handleLoadEnd}
        onError={handleError}
        onMessage={handleMessage}
        onNavigationStateChange={handleNavigation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: "#FFFFFF", overflow: "hidden" },
});
