import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ToastBanner } from "@/components/ToastBanner";
import { colors } from "@/constants/theme";
import { normalizeClearanceDomain, useAppStore } from "@/store/useAppStore";

interface ClearanceCookiesModalProps {
  visible: boolean;
  onClose: () => void;
  /** Target URL or domain used to pre-fill the domain field. */
  initialDomain?: string;
}

type TestState = { phase: "idle" } | { phase: "testing" } | { phase: "done"; ok: boolean; message: string };

const guideSteps = [
  "Open the protected site in Safari or Chrome and pass the verification check.",
  "Chrome/Edge (desktop): DevTools > Application > Cookies > select the site. Safari: Develop > Show Web Inspector > Storage > Cookies.",
  "Copy the values of cf_clearance and __cf_bm (and any session cookies) into the field as name=value pairs separated by semicolons.",
  "Also paste the exact User-Agent of that browser (DevTools > Network > any request > Request Headers). Cloudflare rejects cf_clearance sent with a different User-Agent.",
];

const formatTime = (timestamp: number): string => {
  try {
    return new Date(timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
};

const hostOf = (value: string): string => normalizeClearanceDomain(value);

export function ClearanceCookiesModal({ visible, onClose, initialDomain = "" }: ClearanceCookiesModalProps) {
  const insets = useSafeAreaInsets();
  const entries = useAppStore((state) => state.clearanceCookies);
  const setClearanceCookie = useAppStore((state) => state.setClearanceCookie);
  const removeClearanceCookie = useAppStore((state) => state.removeClearanceCookie);
  const clearClearanceCookies = useAppStore((state) => state.clearClearanceCookies);
  // The parent keys this modal by visible + domain, so saved values load once on mount.
  const [domain, setDomain] = useState(() => hostOf(initialDomain));
  const [cookieString, setCookieString] = useState(() => useAppStore.getState().clearanceCookies.find((entry) => entry.domain === hostOf(initialDomain))?.cookieString ?? "");
  const [userAgent, setUserAgent] = useState(() => useAppStore.getState().clearanceCookies.find((entry) => entry.domain === hostOf(initialDomain))?.userAgent ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [test, setTest] = useState<TestState>({ phase: "idle" });
  const [guideOpen, setGuideOpen] = useState(false);

  const loadDomain = useCallback((value: string) => {
    const normalized = hostOf(value);
    const existing = useAppStore.getState().clearanceCookies.find((entry) => entry.domain === normalized);
    setDomain(normalized);
    setCookieString(existing?.cookieString ?? "");
    setUserAgent(existing?.userAgent ?? "");
    setFormError(null);
    setTest({ phase: "idle" });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const sortedEntries = useMemo(() => [...entries].sort((a, b) => b.createdAt - a.createdAt), [entries]);

  const appendCookieName = useCallback((name: string) => {
    setCookieString((value) => {
      if (new RegExp(`(^|;\\s*)${name}=`).test(value)) return value;
      const trimmed = value.trim().replace(/;$/, "");
      return `${trimmed}${trimmed ? "; " : ""}${name}=`;
    });
  }, []);

  const handlePasteCookies = useCallback(async () => {
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (!text) {
        setFormError("The clipboard is empty.");
        return;
      }
      setCookieString(text.replace(/^cookie:\s*/i, ""));
      setFormError(null);
    } catch (error) {
      console.error("Could not read clipboard", error);
      setFormError("Clipboard access is unavailable. Paste into the field manually.");
    }
  }, []);

  const handlePasteUserAgent = useCallback(async () => {
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (!text) {
        setFormError("The clipboard is empty.");
        return;
      }
      setUserAgent(text.replace(/^user-agent:\s*/i, ""));
      setFormError(null);
    } catch (error) {
      console.error("Could not read clipboard", error);
      setFormError("Clipboard access is unavailable. Paste into the field manually.");
    }
  }, []);

  const validate = useCallback((): { domain: string; cookies: string } | null => {
    const normalized = hostOf(domain);
    const cookies = cookieString.trim().replace(/^cookie:\s*/i, "");
    if (!normalized) {
      setFormError("Enter a domain such as animekhor.org, or * for every site.");
      return null;
    }
    if (!cookies || !/[^=;\s]+=[^;]*/.test(cookies)) {
      setFormError("Enter cookies as name=value pairs, e.g. cf_clearance=abc; __cf_bm=xyz.");
      return null;
    }
    if (/[\r\n]/.test(cookies) || /[\r\n]/.test(userAgent)) {
      setFormError("Cookies and User-Agent must be a single line.");
      return null;
    }
    return { domain: normalized, cookies };
  }, [cookieString, domain, userAgent]);

  const handleSave = useCallback(() => {
    const valid = validate();
    if (!valid) return;
    try {
      setClearanceCookie({ domain: valid.domain, cookieString: valid.cookies, userAgent: userAgent.trim() || undefined });
      setFormError(null);
      setToast(`Clearance cookies saved for ${valid.domain}`);
    } catch (error) {
      console.error("Could not save clearance cookies", error);
      setFormError("Clearance cookies could not be saved. Try again.");
    }
  }, [setClearanceCookie, userAgent, validate]);

  const handleTest = useCallback(async () => {
    const valid = validate();
    if (!valid) return;
    const host = valid.domain === "*" ? hostOf(initialDomain) : valid.domain;
    if (!host) {
      setFormError("Enter a specific domain to test the connection.");
      return;
    }
    setTest({ phase: "testing" });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const headers: Record<string, string> = { Accept: "text/html,application/xhtml+xml,*/*;q=0.8", Cookie: valid.cookies };
      if (userAgent.trim()) headers["User-Agent"] = userAgent.trim();
      const response = await fetch(`https://${host}/`, { headers, signal: controller.signal });
      const body = await response.text();
      const challenged = /just a moment|cf-browser-verification|challenge-platform/i.test(body);
      if (response.ok && !challenged) setTest({ phase: "done", ok: true, message: `200 OK - ${host} accepted the cookies.` });
      else if (response.status === 403 || challenged) setTest({ phase: "done", ok: false, message: `403 Forbidden - ${host} rejected the cookies or still shows a challenge. Check the User-Agent matches.` });
      else setTest({ phase: "done", ok: false, message: `${host} responded ${response.status} ${response.statusText}`.trim() });
    } catch (error) {
      console.error("Clearance cookie test failed", error);
      const aborted = controller.signal.aborted;
      const webNote = Platform.OS === "web" ? " Browsers block cookie headers and cross-site requests; test in the installed app." : "";
      setTest({ phase: "done", ok: false, message: `${aborted ? "Request timed out." : "Could not reach the site."}${webNote}` });
    } finally {
      clearTimeout(timer);
    }
  }, [initialDomain, userAgent, validate]);

  const handleDelete = useCallback((id: string) => {
    try {
      removeClearanceCookie(id);
      setToast("Clearance cookies removed");
    } catch (error) {
      console.error("Could not remove clearance cookies", error);
      setFormError("Could not remove the entry.");
    }
  }, [removeClearanceCookie]);

  const [confirmClear, setConfirmClear] = useState(false);
  const activeDomain = hostOf(domain);

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
        <View style={styles.header}>
          <View style={styles.headerIcon}><Ionicons color={colors.orange} name="shield-checkmark" size={22} /></View>
          <View style={styles.flex}>
            <Text style={styles.title}>Clearance Cookies & Bot Bypass</Text>
          </View>
          <Pressable accessibilityLabel="Close clearance cookies" accessibilityRole="button" hitSlop={8} onPress={onClose} style={styles.close}><Ionicons color={colors.textSecondary} name="close" size={22} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.intro}>Bypass Cloudflare, DDoS-Guard, and anti-bot barriers by supplying valid clearance cookies (cf_clearance, __cf_bm) or session cookies.</Text>

          <View style={styles.card}>
            <Text style={styles.label}>Domain</Text>
            <TextInput accessibilityLabel="Cookie domain" autoCapitalize="none" autoCorrect={false} keyboardType="url" onChangeText={setDomain} placeholder="animekhor.org or *" placeholderTextColor={colors.muted} style={styles.input} value={domain} />
            <View style={styles.labelRow}>
              <Text style={styles.label}>Cookie string</Text>
              <Pressable accessibilityLabel="Paste cookies from clipboard" accessibilityRole="button" onPress={() => void handlePasteCookies()} style={styles.smallButton}><Ionicons color={colors.accent} name="clipboard" size={14} /><Text style={styles.smallButtonText}>Paste from Clipboard</Text></Pressable>
            </View>
            <TextInput accessibilityLabel="Cookie string" autoCapitalize="none" autoCorrect={false} multiline onChangeText={setCookieString} placeholder="cf_clearance=...; __cf_bm=..." placeholderTextColor={colors.muted} style={[styles.input, styles.multiline]} textAlignVertical="top" value={cookieString} />
            <View style={styles.chips}>
              <Pressable accessibilityRole="button" onPress={() => appendCookieName("cf_clearance")} style={styles.chip}><Text style={styles.chipText}>+ cf_clearance</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => appendCookieName("__cf_bm")} style={styles.chip}><Text style={styles.chipText}>+ __cf_bm</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => void handlePasteUserAgent()} style={styles.chip}><Text style={styles.chipText}>+ User-Agent</Text></Pressable>
            </View>
            <Text style={styles.label}>User-Agent (optional, must match the browser that solved the challenge)</Text>
            <TextInput accessibilityLabel="Matching user agent" autoCapitalize="none" autoCorrect={false} onChangeText={setUserAgent} placeholder="Mozilla/5.0 ..." placeholderTextColor={colors.muted} style={styles.input} value={userAgent} />

            {formError ? <View style={styles.errorRow}><Ionicons color={colors.error} name="warning" size={16} /><Text selectable style={styles.errorText}>{formError}</Text></View> : null}
            {test.phase === "testing" ? <View style={styles.badge}><ActivityIndicator color={colors.accent} size="small" /><Text style={styles.badgeText}>Testing connection...</Text></View> : null}
            {test.phase === "done" ? <View style={[styles.badge, { backgroundColor: `${test.ok ? colors.success : colors.error}22`, borderColor: `${test.ok ? colors.success : colors.error}66` }]}><Ionicons color={test.ok ? colors.success : colors.error} name={test.ok ? "checkmark-circle" : "close-circle"} size={18} /><Text selectable style={[styles.badgeText, { color: test.ok ? colors.success : "#FDA4AF" }]}>{test.message}</Text></View> : null}

            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={test.phase === "testing"} onPress={() => void handleTest()} style={[styles.secondaryButton, test.phase === "testing" && styles.disabled]}><Ionicons color={colors.cyan} name="pulse" size={17} /><Text style={styles.secondaryText}>Test Connection</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={handleSave} style={styles.primaryButton}><Ionicons color="#FFFFFF" name="save" size={17} /><Text style={styles.primaryText}>Save</Text></Pressable>
            </View>
          </View>

          <Pressable accessibilityRole="button" accessibilityState={{ expanded: guideOpen }} onPress={() => setGuideOpen((value) => !value)} style={styles.guideHeader}>
            <Ionicons color={colors.warning} name="help-circle" size={20} />
            <Text style={styles.guideTitle}>How to find cf_clearance</Text>
            <Ionicons color={colors.muted} name={guideOpen ? "chevron-up" : "chevron-down"} size={18} />
          </Pressable>
          {guideOpen ? (
            <View style={styles.card}>
              {guideSteps.map((step, index) => <View key={step} style={styles.step}><View style={styles.stepNum}><Text style={styles.stepNumText}>{index + 1}</Text></View><Text style={styles.stepText}>{step}</Text></View>)}
              <Text style={styles.stepText}>Tip: the Browser Solver on the Crawler tab can also capture session cookies after you pass the check.</Text>
            </View>
          ) : null}

          <View style={styles.labelRow}>
            <Text style={styles.sectionTitle}>Saved cookies ({entries.length})</Text>
            {entries.length > 0 ? <Pressable accessibilityRole="button" onPress={() => setConfirmClear(true)} style={styles.smallButton}><Ionicons color={colors.error} name="trash" size={14} /><Text style={[styles.smallButtonText, { color: colors.error }]}>Clear all</Text></Pressable> : null}
          </View>
          {confirmClear ? (
            <View style={styles.confirm}>
              <Text style={styles.stepText}>Remove all saved clearance cookies?</Text>
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" onPress={() => setConfirmClear(false)} style={styles.secondaryButton}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => { clearClearanceCookies(); setConfirmClear(false); setToast("All clearance cookies removed"); }} style={[styles.primaryButton, { backgroundColor: colors.error }]}><Text style={styles.primaryText}>Remove all</Text></Pressable>
              </View>
            </View>
          ) : null}
          {sortedEntries.length === 0 ? (
            <View style={styles.empty}><Ionicons color={colors.muted} name="lock-open-outline" size={26} /><Text style={styles.stepText}>No clearance cookies yet. Add one above to bypass a bot barrier.</Text></View>
          ) : sortedEntries.map((entry) => {
            const isActive = entry.domain === activeDomain;
            return (
              <View key={entry.id} style={styles.entry}>
                <Pressable accessibilityLabel={`Edit cookies for ${entry.domain}`} accessibilityRole="button" onPress={() => loadDomain(entry.domain)} style={styles.entryMain}>
                  <View style={styles.entryTop}>
                    <Text numberOfLines={1} style={styles.entryDomain}>{entry.domain === "*" ? "All sites (*)" : entry.domain}</Text>
                    <View style={styles.activeBadge}><View style={styles.activeDot} /><Text style={styles.activeText}>{isActive ? "Editing" : "Active"}</Text></View>
                  </View>
                  <Text numberOfLines={1} style={styles.entryCookie}>{entry.cookieString}</Text>
                  <Text style={styles.entryMeta}>Updated {formatTime(entry.createdAt)}{entry.userAgent ? " · custom User-Agent" : ""}</Text>
                </Pressable>
                <Pressable accessibilityLabel={`Delete cookies for ${entry.domain}`} accessibilityRole="button" onPress={() => handleDelete(entry.id)} style={styles.delete}><Ionicons color={colors.error} name="trash" size={18} /></Pressable>
              </View>
            );
          })}
        </ScrollView>
        <ToastBanner message={toast} />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
  flex: { flex: 1 },
  header: { alignItems: "center", borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: "row", gap: 12, padding: 16 },
  headerIcon: { alignItems: "center", backgroundColor: `${colors.orange}22`, borderRadius: 12, height: 40, justifyContent: "center", width: 40 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18 },
  close: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  content: { gap: 14, padding: 16 },
  intro: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 14, lineHeight: 21 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 16, borderWidth: 1, gap: 10, padding: 14 },
  label: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  labelRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between" },
  input: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 12, borderWidth: 1, color: colors.text, fontFamily: "SpaceGrotesk_400Regular", fontSize: 14, minHeight: 46, paddingHorizontal: 12, paddingVertical: 10 },
  multiline: { minHeight: 96 },
  smallButton: { alignItems: "center", flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 6 },
  smallButtonText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { alignItems: "center", backgroundColor: `${colors.indigo}22`, borderColor: `${colors.indigo}66`, borderRadius: 999, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  chipText: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  errorRow: { alignItems: "flex-start", flexDirection: "row", gap: 8 },
  errorText: { color: "#FDA4AF", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13, lineHeight: 18 },
  badge: { alignItems: "center", backgroundColor: `${colors.accent}1F`, borderColor: `${colors.accent}55`, borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  badgeText: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: "row", gap: 10 },
  primaryButton: { alignItems: "center", backgroundColor: colors.accent, borderRadius: 12, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  primaryText: { color: "#FFFFFF", fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  secondaryButton: { alignItems: "center", backgroundColor: colors.darkAccent, borderColor: colors.borderBright, borderRadius: 12, borderWidth: 1, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 48 },
  secondaryText: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  disabled: { opacity: 0.5 },
  guideHeader: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 14, borderWidth: 1, flexDirection: "row", gap: 10, minHeight: 52, paddingHorizontal: 14 },
  guideTitle: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  step: { flexDirection: "row", gap: 10 },
  stepNum: { alignItems: "center", backgroundColor: `${colors.warning}22`, borderRadius: 12, height: 24, justifyContent: "center", width: 24 },
  stepNumText: { color: colors.warning, fontFamily: "SpaceGrotesk_700Bold", fontSize: 12 },
  stepText: { color: colors.textSecondary, flex: 1, fontFamily: "SpaceGrotesk_400Regular", fontSize: 13, lineHeight: 19 },
  sectionTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16 },
  confirm: { backgroundColor: colors.surface, borderColor: `${colors.error}55`, borderRadius: 14, borderWidth: 1, gap: 10, padding: 14 },
  empty: { alignItems: "center", gap: 8, padding: 20 },
  entry: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 14, borderWidth: 1, flexDirection: "row" },
  entryMain: { flex: 1, gap: 4, padding: 14 },
  entryTop: { alignItems: "center", flexDirection: "row", gap: 8 },
  entryDomain: { color: colors.text, flexShrink: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 15 },
  activeBadge: { alignItems: "center", backgroundColor: `${colors.success}1F`, borderRadius: 999, flexDirection: "row", gap: 5, paddingHorizontal: 8, paddingVertical: 3 },
  activeDot: { backgroundColor: colors.success, borderRadius: 3, height: 6, width: 6 },
  activeText: { color: colors.success, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  entryCookie: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12 },
  entryMeta: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
  delete: { alignItems: "center", height: 48, justifyContent: "center", width: 48 },
});
