import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import type { ComponentProps } from "react";
import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { DiscoveredLink } from "@/store/types";
import { colors, fileTypeMeta } from "@/constants/theme";
import { formatBytes, getHttpStatusText, isRestrictedStatus } from "@/lib/utils";

type IconName = ComponentProps<typeof Ionicons>["name"];

interface LinkRowProps {
  link: DiscoveredLink;
  onInspect: (link: DiscoveredLink) => void;
  onPreview: (link: DiscoveredLink) => void;
  onSolve?: (link: DiscoveredLink) => void;
  onBookmark?: (link: DiscoveredLink) => void;
  onExclude?: (link: DiscoveredLink) => void;
  bookmarked?: boolean;
  onToast: (message: string) => void;
}

const nestedExtensions = ["m3u", "m3u8", "xml", "rss", "atom", "json"];

const badgeFor = (link: DiscoveredLink): { label: string; color: string; icon: IconName } => {
  const extension = (link.extension ?? "").toLowerCase();
  if (nestedExtensions.includes(extension) && extension.startsWith("m3u")) return { label: "M3U", color: colors.orange, icon: "list" };
  if (extension === "xml" || extension === "rss" || extension === "atom") return { label: "XML", color: colors.cyan, icon: "code-slash" };
  switch (link.fileType) {
    case "Images": return { label: "IMG", color: fileTypeMeta.Images.color, icon: "image" };
    case "Documents": return { label: "DOC", color: fileTypeMeta.Documents.color, icon: "document-text" };
    case "Audio": return { label: "AUD", color: fileTypeMeta.Audio.color, icon: "musical-notes" };
    case "Video": return { label: "VID", color: fileTypeMeta.Video.color, icon: "videocam" };
    case "Code": return { label: "CODE", color: fileTypeMeta.Code.color, icon: "code-slash" };
    default: return { label: "LINK", color: colors.accent, icon: "link" };
  }
};

export function LinkRow({ link, onInspect, onPreview, onSolve, onBookmark, onExclude, bookmarked = false, onToast }: LinkRowProps) {
  const handleCopy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(link.url);
      onToast("Link copied");
    } catch (error) {
      console.error("Could not copy link", error);
      onToast("Could not copy link");
    }
  }, [link.url, onToast]);
  const handleInspect = useCallback(() => onInspect(link), [link, onInspect]);
  const handlePreview = useCallback(() => onPreview(link), [link, onPreview]);
  const handleSolve = useCallback(() => onSolve?.(link), [link, onSolve]);
  const handleBookmark = useCallback(() => onBookmark?.(link), [link, onBookmark]);
  const handleExclude = useCallback(() => onExclude?.(link), [link, onExclude]);
  const restricted = isRestrictedStatus(link.statusCode, link.statusText);
  const statusColor = link.isBlocked ? colors.error : link.statusCode === 0 ? colors.warning : link.statusCode >= 400 ? colors.error : link.statusCode >= 300 ? colors.warning : colors.success;
  const statusLabel = link.statusCode ? `${link.statusCode} ${link.statusText ?? getHttpStatusText(link.statusCode)}` : link.statusText ?? "Found";
  const badge = badgeFor(link);
  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <View style={[styles.typeBadge, { backgroundColor: `${badge.color}26` }]}>
          <Ionicons color={badge.color} name={badge.icon} size={13} />
          <Text style={[styles.typeText, { color: badge.color }]}>{badge.label}</Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: `${statusColor}1F` }]}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text numberOfLines={1} style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
        <Text style={styles.depth}>Level {link.depth}</Text>
      </View>
      <Pressable accessibilityRole="link" onPress={handleInspect}>
        <Text ellipsizeMode="middle" numberOfLines={2} selectable style={styles.url}>{link.url}</Text>
      </Pressable>
      <View style={styles.metaRow}>
        {link.isBlocked && link.blockedByRule ? <Text ellipsizeMode="tail" numberOfLines={1} style={styles.blockedBadge}>Blocked: {link.blockedByRule}</Text> : null}
        {link.nestedFrom ? <Text numberOfLines={1} style={styles.nestedBadge}>From {link.nestedFrom}</Text> : null}
        {link.keywordMatch ? <Text style={styles.keywordBadge}>Keyword match</Text> : null}
        {link.dimensions ? <Text style={styles.meta}>{link.dimensions.width}×{link.dimensions.height}</Text> : null}
        {link.fileSizeKb ? <Text style={styles.meta}>{formatBytes(link.fileSizeKb)}</Text> : null}
      </View>
      <View style={styles.actions}>
        {link.fileType === "Images" ? <ActionButton color={colors.violet} icon="eye-outline" label="Preview" onPress={handlePreview} /> : <ActionButton color={colors.accent} icon="open-outline" label="Open" onPress={handleInspect} />}
        <ActionButton color={colors.cyan} icon="copy-outline" label="Copy" onPress={handleCopy} />
        {onBookmark ? <ActionButton color={colors.warning} icon={bookmarked ? "bookmark" : "bookmark-outline"} label={bookmarked ? "Saved" : "Save"} onPress={handleBookmark} /> : null}
        {restricted && onSolve ? <ActionButton color={colors.orange} icon="shield-checkmark-outline" label="Solve" onPress={handleSolve} /> : null}
        {onExclude ? <ActionButton color={colors.error} icon="shield-outline" label="Exclude" onPress={handleExclude} /> : null}
      </View>
    </View>
  );
}

function ActionButton({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={onPress} style={[styles.action, { backgroundColor: `${color}1A` }]}>
      <Ionicons color={color} name={icon} size={16} />
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { borderTopColor: colors.border, borderTopWidth: 1, gap: 10, padding: 14 },
  top: { alignItems: "center", flexDirection: "row", gap: 8 },
  typeBadge: { alignItems: "center", borderRadius: 8, flexDirection: "row", gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  typeText: { fontFamily: "SpaceGrotesk_700Bold", fontSize: 11, letterSpacing: 0.3 },
  statusPill: { alignItems: "center", borderRadius: 999, flexDirection: "row", flexShrink: 1, gap: 5, paddingHorizontal: 9, paddingVertical: 4 },
  statusDot: { borderRadius: 99, height: 6, width: 6 },
  statusText: { flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  depth: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, marginLeft: "auto" },
  url: { color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, lineHeight: 18 },
  metaRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 7 },
  meta: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  keywordBadge: { backgroundColor: `${colors.accent}1F`, borderRadius: 6, color: colors.accent, fontFamily: "SpaceGrotesk_700Bold", fontSize: 10, paddingHorizontal: 6, paddingVertical: 3 },
  blockedBadge: { backgroundColor: `${colors.error}1F`, borderRadius: 6, color: colors.error, flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 10, paddingHorizontal: 6, paddingVertical: 3 },
  nestedBadge: { backgroundColor: `${colors.orange}1F`, borderRadius: 6, color: colors.orange, flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 10, paddingHorizontal: 6, paddingVertical: 3 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: { alignItems: "center", borderRadius: 11, flexDirection: "row", gap: 5, minHeight: 40, paddingHorizontal: 12 },
  actionText: { fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
});
