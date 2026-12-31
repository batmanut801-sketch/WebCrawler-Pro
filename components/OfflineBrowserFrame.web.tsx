import { useCallback, useEffect, useRef, type CSSProperties, type SyntheticEvent } from "react";
import { StyleSheet, View } from "react-native";
import { withOfflineBase } from "@/lib/offline";
import type { OfflineBrowserFrameProps } from "./OfflineBrowserFrame.types";

export function OfflineBrowserFrame({ html, pageUrl, reloadKey, onLoadStart, onLoadEnd, onError, onLinkPress, style }: OfflineBrowserFrameProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const frameKey = `${pageUrl}-${reloadKey}`;
  const handleLinkClick = useCallback((event: Event) => {
    const element = event.target as Element | null;
    const anchor = element?.closest("a");
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      onLinkPress(new URL(href, pageUrl).toString());
    } catch (error) {
      console.error("Could not resolve offline page link", error);
      onError("This saved page contains an invalid link.");
    }
  }, [onError, onLinkPress, pageUrl]);
  const handleLoad = useCallback((_event: SyntheticEvent<HTMLIFrameElement>) => {
    onLoadEnd();
    const document = frameRef.current?.contentDocument;
    if (!document) return;
    document.addEventListener("click", handleLinkClick, true);
  }, [handleLinkClick, onLoadEnd]);
  useEffect(() => {
    if (!frameKey) return;
    onLoadStart();
  }, [frameKey, onLoadStart]);

  return <View style={[styles.container, style]}><iframe ref={frameRef} key={frameKey} title="Offline saved page" srcDoc={withOfflineBase(html, pageUrl)} sandbox="allow-forms allow-modals allow-popups allow-same-origin allow-scripts" onLoad={handleLoad} onError={() => onError("The saved page could not be rendered.")} style={frameStyle} /></View>;
}

const frameStyle: CSSProperties = { border: "none", display: "block", height: "100%", width: "100%" };

const styles = StyleSheet.create({
  container: { backgroundColor: "#FFFFFF", overflow: "hidden" },
});
