import { useEffect, useState, type CSSProperties } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { BrowserFrameProps } from "./BrowserFrame.types";

export function BrowserFrame({ url, reloadKey, onLoadStart, onLoadEnd, onOpenExternal, style }: BrowserFrameProps) {
  const frameKey = `${url}-${reloadKey}`;
  // The note is tied to one frame, so a new URL or reload hides it without an effect.
  const [noteFrameKey, setNoteFrameKey] = useState<string | null>(null);
  const showNote = noteFrameKey === frameKey;
  useEffect(() => {
    if (!frameKey) return;
    onLoadStart();
  }, [frameKey, onLoadStart]);

  return (
    <View style={[styles.container, style]}>
      <iframe
        key={frameKey}
        title="Interactive restricted target"
        src={url}
        sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-downloads"
        onLoad={onLoadEnd}
        style={frameStyle}
      />
      <View style={styles.noteBar}>
        {showNote ? (
          <Text selectable style={styles.noteText}>Blank frame? The site may block embedding (X-Frame-Options or CSP frame-ancestors).</Text>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setNoteFrameKey(frameKey)} style={styles.noteLink}><Text style={styles.noteText}>Page blank?</Text></Pressable>
        )}
        {onOpenExternal ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open externally" onPress={onOpenExternal} style={styles.externalButton}><Text style={styles.externalText}>Open Externally</Text></Pressable>
        ) : null}
      </View>
    </View>
  );
}

const frameStyle: CSSProperties = { border: "none", display: "block", flex: 1, width: "100%" };

const styles = StyleSheet.create({
  container: { backgroundColor: "#FFFFFF", overflow: "hidden" },
  noteBar: { alignItems: "center", backgroundColor: "#202124", flexDirection: "row", gap: 8, justifyContent: "space-between", paddingHorizontal: 10, paddingVertical: 4 },
  noteLink: { minHeight: 36, justifyContent: "center" },
  noteText: { color: "#C9D1D9", flex: 1, fontSize: 11 },
  externalButton: { borderColor: "#58A6FF", borderRadius: 8, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  externalText: { color: "#58A6FF", fontSize: 12, fontWeight: "700" },
});
