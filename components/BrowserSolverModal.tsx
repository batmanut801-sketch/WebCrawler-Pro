import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { useCallback, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, sharedStyles } from "@/constants/theme";
import { formatCustomHeaders, parseCustomHeaders } from "@/lib/session";
import { BrowserFrame } from "./BrowserFrame";
import type { BrowserJsEvent, BrowserProfile } from "./BrowserFrame.types";

interface BrowserSolverModalProps {
  visible: boolean;
  targetUrl: string;
  sessionCookies?: string;
  customHeaders?: Record<string, string>;
  onClose: () => void;
  onApply: (cookies: string, headers: Record<string, string>) => void | Promise<void>;
}

const getErrorMessage = (error: unknown): string => {
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return "The session could not be applied.";
};

export function BrowserSolverModal({ visible, targetUrl, sessionCookies = "", customHeaders = {}, onClose, onApply }: BrowserSolverModalProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [currentUrl, setCurrentUrl] = useState(targetUrl);
  const [cookies, setCookies] = useState(sessionCookies);
  const [headerText, setHeaderText] = useState(() => formatCustomHeaders(customHeaders));
  const [reloadKey, setReloadKey] = useState(0);
  const [extractCookieRequest, setExtractCookieRequest] = useState(0);
  const [frameLoading, setFrameLoading] = useState(true);
  const [frameError, setFrameError] = useState<string | null>(null);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [profile, setProfile] = useState<BrowserProfile>("mobile");
  const [jsStatus, setJsStatus] = useState<BrowserJsEvent | null>(null);

  const handleFrameError = useCallback((message: string) => {
    setFrameLoading(false);
    setFrameError(message);
  }, []);
  const handleFrameLoadEnd = useCallback(() => {
    setFrameLoading(false);
    setFrameError(null);
  }, []);
  const handleFrameLoadStart = useCallback(() => setFrameLoading(true), []);
  const handleFrameUrlChange = useCallback((url: string) => {
    if (/^https?:\/\//i.test(url)) setCurrentUrl(url);
  }, []);
  const handleJsEvent = useCallback((event: BrowserJsEvent) => setJsStatus(event), []);
  const handleToggleProfile = useCallback(() => {
    setProfile((value) => (value === "mobile" ? "desktop" : "mobile"));
    setJsStatus(null);
    setFrameError(null);
    setFrameLoading(true);
  }, []);
  const handleReload = useCallback(() => {
    setJsStatus(null);
    setFrameError(null);
    setFrameLoading(true);
    setReloadKey((value) => value + 1);
  }, []);
  const handleOpenExternal = useCallback(async () => {
    try {
      await Linking.openURL(currentUrl);
    } catch (error) {
      console.error("Could not open restricted target externally", error);
      setFormMessage("The external browser could not be opened. Copy the target URL and open it in Chrome or Safari.");
    }
  }, [currentUrl]);
  const handlePasteCookies = useCallback(async () => {
    try {
      const clipboardValue = await Clipboard.getStringAsync();
      if (!clipboardValue.trim()) {
        setFormMessage("Clipboard does not contain a cookie or session header.");
        return;
      }
      setCookies(clipboardValue);
      setFormMessage("Cookie string pasted into the session field.");
    } catch (error) {
      console.error("Could not read cookies from clipboard", error);
      setFormMessage("Clipboard access was unavailable. Paste the cookie string manually.");
    }
  }, []);
  const handleExtractCookies = useCallback(() => {
    setFormMessage(null);
    if (Platform.OS === "web") {
      setFormMessage("Web preview cannot read cross-origin cookies from its sandboxed frame. Complete the challenge, then paste the Cookie string from browser developer tools.");
      return;
    }
    setExtractCookieRequest((value) => value + 1);
  }, []);
  const handleCookiesExtracted = useCallback((value: string) => {
    if (!value.trim()) {
      setFormMessage("No readable cookies were exposed. HttpOnly clearance cookies must be copied from the browser's cookie tools.");
      return;
    }
    setCookies(value);
    setFormMessage("Visible browser cookies extracted. Check the field before applying.");
  }, []);
  const handleApply = useCallback(async () => {
    setFormMessage(null);
    const parsed = parseCustomHeaders(headerText);
    if (parsed.invalidLines.length > 0) {
      setFormMessage(`Fix invalid header line${parsed.invalidLines.length === 1 ? "" : "s"}: ${parsed.invalidLines.join(", ")}`);
      return;
    }
    if (!cookies.trim() && Object.keys(parsed.headers).length === 0) {
      setFormMessage("Add a clearance Cookie or at least one custom session header before applying.");
      return;
    }
    setApplying(true);
    try {
      await onApply(cookies, parsed.headers);
    } catch (error) {
      console.error("Could not apply browser session", error);
      setFormMessage(getErrorMessage(error));
    } finally {
      setApplying(false);
    }
  }, [cookies, headerText, onApply]);

  const hasValidUrl = /^https?:\/\//i.test(currentUrl);
  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={[styles.root, { paddingBottom: insets.bottom, paddingTop: insets.top }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close browser solver" onPress={onClose} style={styles.backdrop} />
        <View style={styles.panel}>
          <View style={styles.browserBar}>
            <View style={styles.browserTitleBlock}>
              <View style={styles.browserTitleLine}><View style={styles.secureDot} /><Text selectable style={styles.browserKicker}>BROWSER SOLVER</Text></View>
              <Text selectable ellipsizeMode="middle" numberOfLines={1} style={styles.browserUrl}>{currentUrl || "No restricted target selected"}</Text>
            </View>
            <View style={styles.browserActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Switch user-agent, currently ${profile === "mobile" ? "Mobile Safari" : "Desktop Chrome"}`} disabled={!hasValidUrl} onPress={handleToggleProfile} style={styles.browserIconButton}><Ionicons color={colors.accentSecondary} name={profile === "mobile" ? "phone-portrait-outline" : "desktop-outline"} size={19} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Reload restricted target" disabled={!hasValidUrl} onPress={handleReload} style={styles.browserIconButton}><Ionicons color={colors.accentSecondary} name="refresh-outline" size={19} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Open in Safari" disabled={!hasValidUrl} onPress={() => void handleOpenExternal()} style={styles.browserIconButton}><Ionicons color={colors.accentSecondary} name="compass-outline" size={19} /></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Close browser solver" onPress={onClose} style={styles.browserIconButton}><Ionicons color={colors.text} name="close" size={21} /></Pressable>
            </View>
          </View>
          <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={[styles.frameShell, { height: Math.max(270, Math.min(470, height * 0.43)) }]}>
              {hasValidUrl ? <BrowserFrame onJsEvent={handleJsEvent} onOpenExternal={() => void handleOpenExternal()} profile={profile} extractCookieRequest={extractCookieRequest} onCookiesExtracted={handleCookiesExtracted} onError={handleFrameError} onLoadEnd={handleFrameLoadEnd} onLoadStart={handleFrameLoadStart} onUrlChange={handleFrameUrlChange} reloadKey={reloadKey} style={styles.frame} url={currentUrl} /> : <View style={styles.invalidFrame}><Ionicons color={colors.warning} name="link-outline" size={28} /><Text selectable style={styles.invalidTitle}>Enter a target URL first</Text><Text selectable style={styles.invalidText}>Return to the crawler, add an http:// or https:// target, and open Browser Solver again.</Text></View>}
              {frameLoading && hasValidUrl ? <View pointerEvents="none" style={styles.loadingOverlay}><ActivityIndicator color={colors.accent} size="large" /><Text selectable style={styles.loadingText}>Loading interactive browser frame...</Text></View> : null}
              {frameError ? <View style={styles.frameError}><Ionicons color={colors.warning} name="warning-outline" size={19} /><Text selectable style={styles.frameErrorText}>{frameError}</Text><Pressable accessibilityRole="button" onPress={handleReload} style={styles.retryButton}><Text selectable style={styles.retryText}>Retry</Text></Pressable></View> : null}
            </View>
            <View style={styles.statusRow}>
              <View style={[styles.statusPill, jsStatus?.kind === "error" && styles.statusPillError]}><Ionicons color={jsStatus?.kind === "error" ? colors.warning : colors.success} name={jsStatus?.kind === "error" ? "bug-outline" : "flash-outline"} size={13} /><Text numberOfLines={1} selectable style={styles.statusText}>{jsStatus?.kind === "error" ? `JS error caught: ${jsStatus.message}` : jsStatus ? "JS Active" : "Waiting for page scripts"}</Text></View>
              <Pressable accessibilityRole="button" onPress={handleToggleProfile} style={styles.profileButton}><Text selectable style={styles.smallButtonText}>{profile === "mobile" ? "Mobile Safari" : "Desktop Chrome"}</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => void handleOpenExternal()} style={styles.profileButton}><Ionicons color={colors.accentSecondary} name="compass-outline" size={15} /><Text selectable style={styles.smallButtonText}>Open in Safari</Text></Pressable>
            </View>
            <View style={styles.instructionCard}><View style={styles.instructionHeader}><Ionicons color={colors.accent} name="shield-checkmark-outline" size={20} /><Text selectable style={styles.instructionTitle}>Clear the restriction in the frame</Text></View><Text selectable style={styles.instructionText}>Complete the Turnstile or Cloudflare challenge as a real browser user. If the site refuses to render in an iframe, use Open externally, solve it in Chrome or Safari, then paste the resulting Cookie string here.</Text></View>
            <View style={styles.sessionCard}>
              <View style={styles.sectionHeader}><View style={styles.sectionCopy}><Text selectable style={styles.kicker}>SESSION / COOKIES</Text><Text selectable style={styles.sectionTitle}>Clearance and session headers</Text></View><Ionicons color={colors.accent} name="key-outline" size={21} /></View>
              <Text selectable style={styles.fieldLabel}>COOKIE HEADER</Text>
              <TextInput accessibilityLabel="Session cookies" autoCapitalize="none" autoCorrect={false} multiline onChangeText={setCookies} placeholder="cf_clearance=...; csrftoken=..." placeholderTextColor={colors.muted} style={styles.cookieInput} textAlignVertical="top" value={cookies} />
              <View style={styles.sessionActions}><Pressable accessibilityRole="button" onPress={handleExtractCookies} style={styles.smallButton}><Ionicons color={colors.accentSecondary} name="scan-outline" size={16} /><Text selectable style={styles.smallButtonText}>Extract visible</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void handlePasteCookies()} style={styles.smallButton}><Ionicons color={colors.accentSecondary} name="clipboard-outline" size={16} /><Text selectable style={styles.smallButtonText}>Paste</Text></Pressable></View>
              <Text selectable style={styles.fieldLabel}>CUSTOM SESSION TOKENS</Text>
              <TextInput accessibilityLabel="Custom session headers" autoCapitalize="none" autoCorrect={false} multiline onChangeText={setHeaderText} placeholder={'Authorization: Bearer ...\nX-CSRF-Token: ...'} placeholderTextColor={colors.muted} style={styles.headerInput} textAlignVertical="top" value={headerText} />
              <Text selectable style={styles.helper}>One header per line. The selected user-agent is added by the installed crawler alongside these values.</Text>
              {formMessage ? <View style={styles.formMessage}><Ionicons color={colors.warning} name="information-circle-outline" size={17} /><Text selectable style={styles.formMessageText}>{formMessage}</Text></View> : null}
              <Pressable accessibilityRole="button" disabled={applying} onPress={() => void handleApply()} style={[sharedStyles.primaryButton, applying && styles.disabledButton]}>{applying ? <ActivityIndicator color="#03111D" size="small" /> : <Ionicons color="#03111D" name="play-forward" size={17} />}<Text selectable style={sharedStyles.primaryButtonText}>{applying ? "Applying session..." : "Apply & Resume Crawl"}</Text></Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.84)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  panel: { alignSelf: "center", backgroundColor: colors.background, flex: 1, maxWidth: 1040, overflow: "hidden", width: "100%" },
  browserBar: { alignItems: "center", backgroundColor: colors.surface, borderBottomColor: colors.borderBright, borderBottomWidth: 1, flexDirection: "row", gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  browserTitleBlock: { flex: 1, minWidth: 0 },
  browserTitleLine: { alignItems: "center", flexDirection: "row", gap: 7 },
  secureDot: { backgroundColor: colors.success, borderRadius: 99, height: 8, width: 8 },
  browserKicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  browserUrl: { color: colors.textSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, marginTop: 4 },
  browserActions: { alignItems: "center", flexDirection: "row", gap: 3 },
  browserIconButton: { alignItems: "center", borderRadius: 22, height: 44, justifyContent: "center", width: 44 },
  content: { gap: 13, padding: 14, paddingBottom: 28 },
  frameShell: { backgroundColor: "#FFFFFF", borderColor: colors.borderBright, borderRadius: 14, borderWidth: 1, overflow: "hidden", position: "relative" },
  frame: { flex: 1 },
  loadingOverlay: { alignItems: "center", backgroundColor: "rgba(32, 33, 36, 0.72)", bottom: 0, justifyContent: "center", left: 0, position: "absolute", right: 0, top: 0, gap: 10 },
  loadingText: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  invalidFrame: { alignItems: "center", backgroundColor: colors.surface, flex: 1, gap: 8, justifyContent: "center", padding: 24 },
  invalidTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16 },
  invalidText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18, maxWidth: 380, textAlign: "center" },
  frameError: { alignItems: "center", backgroundColor: "rgba(58, 45, 24, 0.96)", bottom: 0, flexDirection: "row", gap: 8, left: 0, padding: 10, position: "absolute", right: 0 },
  frameErrorText: { color: "#FCD98B", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, lineHeight: 16 },
  retryButton: { borderColor: colors.warning, borderRadius: 8, borderWidth: 1, minHeight: 36, justifyContent: "center", paddingHorizontal: 10 },
  retryText: { color: "#FCD98B", fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  instructionCard: { backgroundColor: colors.darkAccent, borderColor: colors.borderBright, borderRadius: 12, borderWidth: 1, gap: 8, padding: 13 },
  instructionHeader: { alignItems: "center", flexDirection: "row", gap: 8 },
  instructionTitle: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 14 },
  instructionText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18 },
  sessionCard: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 15, borderWidth: 1, gap: 11, padding: 15 },
  sectionHeader: { alignItems: "center", flexDirection: "row", gap: 10, justifyContent: "space-between" },
  sectionCopy: { flex: 1, minWidth: 0 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.1 },
  sectionTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 17, marginTop: 4 },
  fieldLabel: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1 },
  cookieInput: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, lineHeight: 18, minHeight: 78, padding: 12 },
  sessionActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  smallButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 40, paddingHorizontal: 10 },
  smallButtonText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  headerInput: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, lineHeight: 18, minHeight: 88, padding: 12 },
  helper: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11, lineHeight: 16 },
  formMessage: { alignItems: "flex-start", backgroundColor: "#3A2D18", borderColor: colors.warning, borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 8, padding: 10 },
  formMessageText: { color: "#FCD98B", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, lineHeight: 16 },
  statusRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  statusPill: { alignItems: "center", backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 99, borderWidth: 1, flexDirection: "row", flexShrink: 1, gap: 5, maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 6 },
  statusPillError: { borderColor: colors.warning },
  statusText: { color: colors.textSecondary, flexShrink: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 10 },
  profileButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 44, paddingHorizontal: 10 },
  disabledButton: { opacity: 0.62 },
});
