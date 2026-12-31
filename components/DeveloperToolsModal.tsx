import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useCallback, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, sharedStyles } from "@/constants/theme";
import type { DiscoveredLink } from "@/store/types";
import { formatBytes, getHttpStatusText } from "@/lib/utils";

interface DeveloperToolsModalProps {
  link: DiscoveredLink | null;
  onClose: () => void;
  onRefetch: (link: DiscoveredLink) => void;
  onDownload: (link: DiscoveredLink) => void;
  onExclude?: (link: DiscoveredLink) => void;
  onToast: (message: string) => void;
}

type InspectorTab = "Overview" | "Headers" | "DOM / Elements";

export function DeveloperToolsModal({ link, onClose, onRefetch, onDownload, onExclude, onToast }: DeveloperToolsModalProps) {
  const [tab, setTab] = useState<InspectorTab>("Overview");
  const handleCopyUrl = useCallback(async () => {
    if (!link) return;
    try {
      await Clipboard.setStringAsync(link.url);
      onToast("URL copied");
    } catch {
      onToast("Could not copy URL");
    }
  }, [link, onToast]);
  const handleCopyCurl = useCallback(async () => {
    if (!link) return;
    try {
      await Clipboard.setStringAsync(`curl -I -L '${link.url}'`);
      onToast("cURL command copied");
    } catch {
      onToast("Could not copy cURL command");
    }
  }, [link, onToast]);
  if (!link) return null;
  const statusText = link.statusCode ? `${link.statusCode} ${link.statusText ?? getHttpStatusText(link.statusCode)}` : link.statusText ?? "Not observed";
  return (
    <Modal animationType="slide" transparent visible={Boolean(link)} onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close developer tools" onPress={onClose} style={styles.backdrop} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.header}><View style={styles.headerCopy}><Text selectable style={styles.kicker}>DEVTOOLS / LINK INSPECTOR</Text><Text selectable numberOfLines={2} style={styles.title}>{link.title ?? link.url}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close developer tools" onPress={onClose} style={styles.close}><Ionicons color={colors.text} name="close" size={21} /></Pressable></View>
          <Text selectable numberOfLines={3} style={styles.url}>{link.url}</Text>
          <ScrollView horizontal contentContainerStyle={styles.tabs} showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>{(["Overview", "Headers", "DOM / Elements"] as InspectorTab[]).map((item) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === item }} key={item} onPress={() => setTab(item)} style={[styles.tab, tab === item && styles.tabActive]}><Text selectable style={[styles.tabText, tab === item && styles.tabTextActive]}>{item}</Text></Pressable>)}</ScrollView>
          <ScrollView contentContainerStyle={styles.body}>
             {tab === "Overview" ? <View style={styles.grid}>{[["URL", link.url], ["METHOD", "GET / HEAD"], ["STATUS", statusText], ["PROTOCOL", link.protocol ?? "https/1.1"], ["RESPONSE TIME", `${link.responseTimeMs ?? "--"} ms`], ["MIME TYPE", link.mimeType ?? "application/octet-stream"], ["CONTENT-LENGTH", formatBytes(link.fileSizeKb)], ["DEPTH", `Level ${link.depth}`], ["SOURCE", link.nestedFrom ? `[FROM: ${link.nestedFrom}]` : "Direct discovery"]].map(([label, value]) => <View key={label} style={styles.dataCell}><Text selectable style={styles.dataLabel}>{label}</Text><Text selectable style={styles.dataValue}>{value}</Text></View>)}</View> : null}
             {tab === "Headers" ? <View style={styles.codePanel}><Text selectable style={styles.codeLine}>Request</Text><Text selectable style={styles.codeValue}>User-Agent: Webcrawler Pro/1.0</Text><Text selectable style={styles.codeValue}>{"Accept: text/html, image/*, */*"}</Text><Text selectable style={styles.codeLine}>Response</Text><Text selectable style={styles.codeValue}>Status: {statusText}</Text><Text selectable style={styles.codeValue}>Content-Type: {link.mimeType ?? "application/octet-stream"}</Text><Text selectable style={styles.codeValue}>Cache-Control: no-cache</Text><Text selectable style={styles.codeValue}>Server: target origin / proxy fallback</Text><Text selectable style={styles.codeValue}>X-Crawl-Depth: {link.depth}</Text></View> : null}
              {tab === "DOM / Elements" ? <View style={styles.codePanel}><Text selectable style={styles.codeLine}>Extracted element</Text><Text selectable style={styles.codeValue}>{link.fileType === "Images" ? `<img src="${link.url}" alt="${link.altText ?? ""}" />` : `<a href="${link.url}">${link.anchorText ?? link.title ?? link.url}</a>`}</Text><Text selectable style={styles.codeLine}>Attributes</Text><Text selectable style={styles.codeValue}>title: {link.title ?? "--"}</Text><Text selectable style={styles.codeValue}>alt: {link.altText ?? "--"}</Text><Text selectable style={styles.codeValue}>source: {link.nestedFrom ? `[FROM: ${link.nestedFrom}]` : "Direct discovery"}</Text><Text selectable style={styles.codeValue}>{"parent: body > main"}</Text></View> : null}
          </ScrollView>
           <View style={styles.actions}><Pressable accessibilityRole="button" onPress={handleCopyCurl} style={styles.action}><Ionicons color={colors.accentSecondary} name="terminal-outline" size={17} /><Text selectable style={styles.actionText}>Copy cURL</Text></Pressable><Pressable accessibilityRole="button" onPress={handleCopyUrl} style={styles.action}><Ionicons color={colors.accentSecondary} name="copy-outline" size={17} /><Text selectable style={styles.actionText}>Copy URL</Text></Pressable>{onExclude ? <Pressable accessibilityRole="button" onPress={() => onExclude(link)} style={styles.excludeAction}><Ionicons color={colors.error} name="shield-outline" size={17} /><Text selectable style={styles.excludeText}>Exclude</Text></Pressable> : null}<Pressable accessibilityRole="button" onPress={() => onRefetch(link)} style={styles.action}><Ionicons color={colors.accentSecondary} name="refresh-outline" size={17} /><Text selectable style={styles.actionText}>Re-fetch</Text></Pressable><Pressable accessibilityRole="button" onPress={() => onDownload(link)} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="download-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Send to downloads</Text></Pressable></View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.82)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  sheet: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: "92%", padding: 20 },
  grabber: { alignSelf: "center", backgroundColor: colors.muted, borderRadius: 99, height: 4, marginBottom: 16, width: 42 },
  header: { alignItems: "center", flexDirection: "row", gap: 12 },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18, marginTop: 4 },
  close: { alignItems: "center", backgroundColor: colors.card, borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  url: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 17, marginTop: 12 },
  horizontalScroll: { flexGrow: 0, marginTop: 14 },
  tabs: { gap: 7 },
  tab: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 999, borderWidth: 1, minHeight: 38, justifyContent: "center", paddingHorizontal: 12 },
  tabActive: { backgroundColor: `${colors.accent}1A`, borderColor: colors.accent },
  tabText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  tabTextActive: { color: colors.accent },
  body: { gap: 10, paddingVertical: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dataCell: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 9, borderWidth: 1, flexGrow: 1, minWidth: "46%", padding: 10 },
  dataLabel: { color: colors.muted, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9, letterSpacing: 0.7 },
  dataValue: { color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 16, marginTop: 4 },
  codePanel: { backgroundColor: "#0A101C", borderColor: colors.border, borderRadius: 10, borderWidth: 1, gap: 8, padding: 13 },
  codeLine: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 0.8, marginTop: 3 },
  codeValue: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 17 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { alignItems: "center", backgroundColor: colors.card, borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 11 },
  actionText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  excludeAction: { alignItems: "center", backgroundColor: `${colors.error}12`, borderColor: `${colors.error}70`, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 11 },
  excludeText: { color: colors.error, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
});
