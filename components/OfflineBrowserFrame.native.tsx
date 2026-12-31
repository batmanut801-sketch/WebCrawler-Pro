import { useCallback, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import { withOfflineBase } from "@/lib/offline";
import type { OfflineBrowserFrameProps } from "./OfflineBrowserFrame.types";

type WebViewErrorEvent = Parameters<NonNullable<ComponentProps<typeof WebView>["onError"]>>[0];

const linkInterceptor = `
(function () {
  document.addEventListener("click", function (event) {
    let node = event.target;
    while (node && node.tagName !== "A") node = node.parentElement;
    if (!node || !node.href || !window.ReactNativeWebView) return;
    event.preventDefault();
    event.stopPropagation();
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: "link", url: node.href }));
  }, true);
})();
true;
`;

export function OfflineBrowserFrame({ html, pageUrl, reloadKey, localFileUri, localRootUri, onLoadStart, onLoadEnd, onError, onLinkPress, style }: OfflineBrowserFrameProps) {
  const handleError = useCallback((event: WebViewErrorEvent) => {
    console.error("Offline page frame failed to load", event.nativeEvent.description);
    onError(event.nativeEvent.description || "The saved page could not be rendered.");
  }, [onError]);
  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const payload: unknown = JSON.parse(event.nativeEvent.data);
      if (typeof payload !== "object" || payload === null) return;
      const message = payload as { type?: unknown; url?: unknown };
      if (message.type === "link" && typeof message.url === "string") onLinkPress(message.url);
    } catch (error) {
      console.error("Could not read offline page link message", error);
      onError("The saved page returned an unreadable navigation event.");
    }
  }, [onError, onLinkPress]);
  const handleNavigation = useCallback((navigation: WebViewNavigation) => {
    if (navigation.url !== pageUrl && navigation.url !== localFileUri) onLinkPress(navigation.url);
  }, [localFileUri, onLinkPress, pageUrl]);
  const handleShouldStart = useCallback((request: WebViewNavigation) => {
    if (request.url === pageUrl || request.url === localFileUri || request.url === "about:blank") return true;
    if (localFileUri && request.url.startsWith(`${localFileUri}#`)) return true;
    onLinkPress(request.url);
    return false;
  }, [localFileUri, onLinkPress, pageUrl]);

  return <View style={[styles.container, style]}><WebView key={`${localFileUri ?? pageUrl}-${reloadKey}`} originWhitelist={["*"]} javaScriptEnabled domStorageEnabled onError={handleError} onLoadEnd={onLoadEnd} onLoadStart={onLoadStart} onMessage={handleMessage} onNavigationStateChange={handleNavigation} onShouldStartLoadWithRequest={handleShouldStart} injectedJavaScriptBeforeContentLoaded={linkInterceptor} allowFileAccess allowingReadAccessToURL={localRootUri} allowFileAccessFromFileURLs allowUniversalAccessFromFileURLs source={localFileUri ? { uri: localFileUri } : { html: withOfflineBase(html, pageUrl), baseUrl: pageUrl }} /></View>;
}

const styles = StyleSheet.create({
  container: { backgroundColor: "#FFFFFF", overflow: "hidden" },
});
