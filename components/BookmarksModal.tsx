import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { File as ExpoFile } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useCallback, useMemo, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, sharedStyles } from "@/constants/theme";
import { generateBookmarkJson, generateNetscapeBookmarkHtml, parseBookmarkJson, parseBrowserBookmarkHtml, type ParsedBrowserBookmark } from "@/lib/bookmarkParser";
import { writeTextFileToDocumentsAsync } from "@/lib/fileStorage";
import { createId, formatDate } from "@/lib/utils";
import type { Bookmark } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

type BookmarkPanel = "manage" | "import" | "export";
type ImportMode = "merge" | "replace";

interface BookmarksModalProps {
  visible: boolean;
  onClose: () => void;
  onCrawlTarget: (url: string) => void;
  initialPanel?: BookmarkPanel;
  initialEditBookmark?: Bookmark | null;
}

interface BookmarkDraft {
  id?: string;
  title: string;
  url: string;
  category: string;
  notes: string;
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{
    createWritable: () => Promise<{ write: (content: string) => Promise<void>; close: () => Promise<void> }>;
  }>;
}

const NO_LINKS_TIP = "No valid web links detected in this text. Make sure the file contains <A HREF='https://...'> links or valid JSON.";

const emptyDraft: BookmarkDraft = { title: "", url: "", category: "", notes: "" };

const draftFromBookmark = (bookmark: Bookmark): BookmarkDraft => ({ id: bookmark.id, title: bookmark.title, url: bookmark.url, category: bookmark.category ?? "", notes: bookmark.notes ?? "" });

const parseImportedText = (content: string, fileName = ""): Bookmark[] => {
  const isJson = fileName.toLowerCase().endsWith(".json") || /^\s*(?:\{|\[)/.test(content);
  if (isJson) return parseBookmarkJson(content);
  return parseBrowserBookmarkHtml(content).map((item, index) => browserBookmarkToBookmark(item, index));
};

const browserBookmarkToBookmark = (item: ParsedBrowserBookmark, index: number): Bookmark => ({
  id: createId(`import-${index + 1}`),
  title: item.title,
  url: item.url,
  category: item.folder,
  createdAt: Date.now(),
});

const readPickedFile = async (asset: DocumentPicker.DocumentPickerAsset): Promise<string> => {
  if (asset.file) return asset.file.text();
  try {
    return await new ExpoFile(asset.uri).text();
  } catch (nativeReadError) {
    console.error("Native file read failed, falling back to fetch", nativeReadError);
    const response = await fetch(asset.uri);
    return response.text();
  }
};

const saveWebFile = async (content: string, fileName: string, mimeType: string): Promise<"downloaded" | "opened"> => {
  try {
    const browserWindow = window as SaveFilePickerWindow;
    if (browserWindow.showSaveFilePicker) {
      const handle = await browserWindow.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: mimeType === "text/html" ? "Browser bookmarks" : "Bookmark JSON backup", accept: { [mimeType]: [mimeType === "text/html" ? ".html" : ".json"] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return "downloaded";
    }
    const dataUrl = `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`;
    const opened = browserWindow.open(dataUrl, "_blank", "noopener,noreferrer");
    if (!opened) throw new Error("The browser blocked the export window.");
    return "opened";
  } catch (saveError) {
    console.error("Could not save bookmark export in the browser", saveError);
    throw saveError;
  }
};

export function BookmarksModal({ visible, onClose, onCrawlTarget, initialPanel = "manage", initialEditBookmark }: BookmarksModalProps) {
  const insets = useSafeAreaInsets();
  const bookmarks = useAppStore((state) => state.bookmarks);
  const addBookmark = useAppStore((state) => state.addBookmark);
  const removeBookmark = useAppStore((state) => state.removeBookmark);
  const updateBookmark = useAppStore((state) => state.updateBookmark);
  const importBookmarks = useAppStore((state) => state.importBookmarks);
  const [panel, setPanel] = useState<BookmarkPanel>(initialPanel);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<BookmarkDraft | null>(() => initialEditBookmark ? draftFromBookmark(initialEditBookmark) : null);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<Bookmark[] | null>(null);
  const [importFileName, setImportFileName] = useState("");
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [message, setMessage] = useState<string | null>(null);

  const filteredBookmarks = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return bookmarks;
    return bookmarks.filter((bookmark) => `${bookmark.title} ${bookmark.url} ${bookmark.category ?? ""}`.toLowerCase().includes(normalized));
  }, [bookmarks, search]);

  const detected = useMemo<{ items: Bookmark[]; failed: boolean }>(() => {
    if (!importText.trim()) return { items: [], failed: false };
    try {
      return { items: parseImportedText(importText, importFileName), failed: false };
    } catch (parseError) {
      console.error("Could not parse bookmark import", parseError);
      return { items: [], failed: true };
    }
  }, [importText, importFileName]);

  const detectedFolders = useMemo(() => Array.from(new Set(detected.items.map((item) => item.category).filter((c): c is string => Boolean(c)))), [detected.items]);

  const showMessage = useCallback((nextMessage: string) => {
    setMessage(nextMessage);
    setImportError(null);
  }, []);

  const resetImport = useCallback(() => {
    setImportText("");
    setImportFileName("");
    setPendingImport(null);
    setImportError(null);
  }, []);

  const handleClose = useCallback(() => {
    setEditor(null);
    setPendingImport(null);
    setImportError(null);
    setMessage(null);
    onClose();
  }, [onClose]);

  const openEditor = useCallback((bookmark?: Bookmark) => {
    setEditor(bookmark ? draftFromBookmark(bookmark) : { ...emptyDraft });
    setMessage(null);
  }, []);

  const saveEditor = useCallback(() => {
    if (!editor) return;
    const title = editor.title.trim();
    const url = editor.url.trim();
    try {
      const parsed = new URL(url);
      if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !title) throw new Error("Invalid bookmark");
      if (editor.id) {
        updateBookmark(editor.id, { title, url: parsed.toString(), category: editor.category, notes: editor.notes });
        showMessage("Bookmark updated");
      } else {
        addBookmark(title, parsed.toString(), editor.category);
        const created = useAppStore.getState().bookmarks.find((bookmark) => bookmark.url === parsed.toString());
        if (created && editor.notes.trim()) updateBookmark(created.id, { notes: editor.notes });
        showMessage("Bookmark saved");
      }
      setEditor(null);
    } catch (saveError) {
      console.error("Could not save bookmark", saveError);
      setImportError("Enter a title and a complete http:// or https:// URL.");
    }
  }, [addBookmark, editor, showMessage, updateBookmark]);

  const copyUrl = useCallback(async (bookmark: Bookmark) => {
    try {
      await Clipboard.setStringAsync(bookmark.url);
      showMessage("Bookmark URL copied");
    } catch (copyError) {
      console.error("Could not copy bookmark URL", copyError);
      setImportError("Could not copy the bookmark URL.");
    }
  }, [showMessage]);

  const deleteBookmark = useCallback((id: string) => {
    removeBookmark(id);
    showMessage("Bookmark deleted");
  }, [removeBookmark, showMessage]);

  const chooseFile = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: ["text/html", "application/json", "text/plain", "*/*"] });
      if (result.canceled || result.assets.length === 0) return;
      const asset = result.assets[0];
      const content = await readPickedFile(asset);
      setImportFileName(asset.name);
      setImportText(content);
      setMessage(null);
    } catch (pickError) {
      console.error("Could not read bookmark file", pickError);
      setImportError("The selected bookmark file could not be read.");
      Alert.alert("Could not read file", "Try pasting the bookmark text instead.");
    }
  }, []);

  const handleTextChange = useCallback((text: string) => {
    setImportFileName("");
    setImportText(text);
    setMessage(null);
    setImportError(null);
  }, []);

  const pasteFromClipboard = useCallback(async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        setImportError("The clipboard is empty. Copy your bookmarks first, then tap Paste.");
        return;
      }
      handleTextChange(text);
    } catch (pasteError) {
      console.error("Could not read clipboard", pasteError);
      setImportError("Clipboard access was denied. Long-press the text box and choose Paste instead.");
    }
  }, [handleTextChange]);

  const importDetected = useCallback(() => {
    if (detected.items.length === 0) return;
    try {
      importBookmarks(detected.items, "merge");
      const count = detected.items.length;
      setImportText("");
      setImportFileName("");
      setPanel("manage");
      const done = `${count} bookmark${count === 1 ? "" : "s"} imported`;
      showMessage(done);
      Alert.alert("Import complete", `${done}. They are now in your Saved tab.`);
    } catch (importErr) {
      console.error("Could not import bookmarks", importErr);
      setImportError("The bookmarks could not be saved. Please try again.");
    }
  }, [detected.items, importBookmarks, showMessage]);

  const confirmImport = useCallback(() => {
    if (!pendingImport) return;
    importBookmarks(pendingImport, importMode);
    const count = pendingImport.length;
    setPendingImport(null);
    setImportText("");
    setPanel("manage");
    showMessage(`${count} bookmark${count === 1 ? "" : "s"} ${importMode === "replace" ? "restored" : "imported"}`);
  }, [importBookmarks, importMode, pendingImport, showMessage]);

  const exportBookmarks = useCallback(async (format: "html" | "json") => {
    try {
      const isHtml = format === "html";
      const content = isHtml ? generateNetscapeBookmarkHtml(bookmarks) : generateBookmarkJson(bookmarks);
      const fileName = isHtml ? "bookmarks.html" : "bookmarks-backup.json";
      const mimeType = isHtml ? "text/html" : "application/json";
      await Clipboard.setStringAsync(content);
      if (Platform.OS === "web") {
        const result = await saveWebFile(content, fileName, mimeType);
        showMessage(result === "downloaded" ? `${fileName} saved and copied` : `${fileName} opened and copied`);
      } else {
        const fileUri = await writeTextFileToDocumentsAsync(content, fileName, "exports");
        if (await Sharing.isAvailableAsync()) {
          const shareOptions = { dialogTitle: `Export ${fileName}`, mimeType, ["UTI"]: isHtml ? "public.html" : "public.json" };
          await Sharing.shareAsync(fileUri, shareOptions);
          showMessage(`${fileName} ready to share`);
        } else {
          showMessage(`${fileName} saved in the app Documents folder and copied`);
        }
      }
    } catch (exportError) {
      console.error("Could not export bookmarks", exportError);
      setImportError("The bookmark export could not be written. The data was not removed.");
    }
  }, [bookmarks, showMessage]);

  return (
    <>
      <Modal animationType="slide" transparent visible={visible} onRequestClose={handleClose}>
        <KeyboardAvoidingView behavior="padding" style={styles.root}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close bookmarks" onPress={handleClose} style={styles.backdrop} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.grabber} />
            <View style={styles.header}><View style={styles.headerCopy}><Text selectable style={styles.kicker}>LOCAL LIBRARY / PORTABLE LINKS</Text><Text selectable style={styles.title}>Bookmarks</Text><Text selectable style={styles.description}>{bookmarks.length} saved link{bookmarks.length === 1 ? "" : "s"} on this device</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close bookmarks" onPress={handleClose} style={styles.closeButton}><Ionicons color={colors.textSecondary} name="close" size={21} /></Pressable></View>
            <View style={styles.panelTabs}><PanelTab icon="bookmark-outline" label="Saved" onPress={() => setPanel("manage")} selected={panel === "manage"} /><PanelTab icon="download-outline" label="Import" onPress={() => setPanel("import")} selected={panel === "import"} /><PanelTab icon="share-outline" label="Export" onPress={() => setPanel("export")} selected={panel === "export"} /></View>
            {panel === "manage" ? <View style={styles.panelBody}><View style={styles.searchWrap}><Ionicons color={colors.muted} name="search-outline" size={18} /><TextInput accessibilityLabel="Search bookmarks" autoCapitalize="none" autoCorrect={false} onChangeText={setSearch} placeholder="Search titles, URLs, or folders..." placeholderTextColor={colors.muted} style={styles.searchInput} value={search} /></View><View style={styles.resultRow}><Text selectable style={styles.resultText}>{filteredBookmarks.length} visible</Text><Pressable accessibilityRole="button" onPress={() => openEditor()} style={styles.addButton}><Ionicons color={colors.accent} name="add" size={16} /><Text selectable style={styles.addButtonText}>Add bookmark</Text></Pressable></View>{message ? <Text selectable style={styles.successText}>{message}</Text> : null}<ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>{filteredBookmarks.length > 0 ? filteredBookmarks.map((bookmark) => <BookmarkCard bookmark={bookmark} key={bookmark.id} onCopy={copyUrl} onCrawl={onCrawlTarget} onDelete={deleteBookmark} onEdit={openEditor} />) : <View style={styles.empty}><Ionicons color={colors.muted} name="bookmark-outline" size={34} /><Text selectable style={styles.emptyTitle}>{bookmarks.length === 0 ? "No bookmarks yet" : "No bookmarks match"}</Text><Text selectable style={styles.emptyText}>{bookmarks.length === 0 ? "Save a crawler target or import bookmarks from your browser." : "Try a different title, URL, or folder search."}</Text></View>}</ScrollView></View> : null}
            {panel === "import" ? <ScrollView contentContainerStyle={styles.importScroll} keyboardShouldPersistTaps="handled" style={styles.panelBody}><Text selectable style={styles.panelTitle}>Bring links from Chrome, Firefox, Safari, Edge, or Brave</Text><Text selectable style={styles.panelDescription}>Choose the exported bookmarks file or paste its contents. Links are detected automatically and nothing is saved until you tap Import.</Text><View style={styles.importActions}><Pressable accessibilityRole="button" onPress={() => void chooseFile()} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="document-attach-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Choose bookmark file</Text></Pressable><Pressable accessibilityRole="button" onPress={() => void pasteFromClipboard()} style={styles.outlineButton}><Ionicons color={colors.accentSecondary} name="clipboard-outline" size={16} /><Text selectable style={styles.outlineText}>Paste from Clipboard</Text></Pressable></View>{detected.items.length > 0 ? <View style={styles.foundBox}><View style={styles.foundHeader}><Ionicons color={colors.success} name="checkmark-circle" size={20} /><Text selectable style={styles.foundText}>Found {detected.items.length} bookmark{detected.items.length === 1 ? "" : "s"}{detectedFolders.length > 0 ? ` in ${detectedFolders.slice(0, 3).map((f) => `'${f}'`).join(", ")}${detectedFolders.length > 3 ? ` +${detectedFolders.length - 3} more` : ""}` : ""} ready to import</Text></View>{detected.items.slice(0, 6).map((item) => <View key={item.id} style={styles.previewRow}><Ionicons color={colors.accent} name="link-outline" size={15} /><Text selectable numberOfLines={1} style={styles.previewLink}>{item.title}{item.category ? ` [${item.category}]` : ""}</Text></View>)}{detected.items.length > 6 ? <Text selectable style={styles.previewMore}>and {detected.items.length - 6} more</Text> : null}<Pressable accessibilityRole="button" onPress={importDetected} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="download-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Import {detected.items.length} Bookmark{detected.items.length === 1 ? "" : "s"}</Text></Pressable></View> : null}{importText.trim() && detected.items.length === 0 ? <View style={styles.errorBox}><Ionicons color={colors.error} name="warning-outline" size={17} /><Text selectable style={styles.errorText}>{detected.failed ? "This text looks like JSON but could not be read. Check that it is a complete bookmark backup." : NO_LINKS_TIP}</Text></View> : null}<TextInput accessibilityLabel="Bookmark HTML or JSON" autoCapitalize="none" autoCorrect={false} multiline onChangeText={handleTextChange} placeholder="Paste bookmark HTML or JSON here..." placeholderTextColor={colors.muted} style={styles.importInput} textAlignVertical="top" value={importText} />{importText ? <Pressable accessibilityRole="button" onPress={resetImport} style={styles.previewButton}><Ionicons color={colors.accent} name="close-circle-outline" size={16} /><Text selectable style={styles.outlineText}>Clear</Text></Pressable> : null}{importError ? <ImportError message={importError} onRetry={() => setImportError(null)} /> : null}{message ? <Text selectable style={styles.successText}>{message}</Text> : null}</ScrollView> : null}
            {panel === "export" ? <View style={styles.panelBody}><Text selectable style={styles.panelTitle}>Export your bookmark library</Text><Text selectable style={styles.panelDescription}>Both formats include the saved title, URL, folder, notes, and added date. HTML is ready for desktop browser import.</Text><View style={styles.exportOption}><View style={styles.optionIcon}><Ionicons color={colors.accent} name="logo-chrome" size={20} /></View><View style={styles.optionCopy}><Text selectable style={styles.optionTitle}>Standard Browser HTML</Text><Text selectable style={styles.optionDescription}>Compatible with Chrome, Firefox, Safari, Edge, and Brave</Text></View><Pressable accessibilityRole="button" disabled={bookmarks.length === 0} onPress={() => void exportBookmarks("html")} style={[styles.optionButton, bookmarks.length === 0 && styles.disabled]}><Ionicons color={colors.accent} name="download-outline" size={17} /><Text selectable style={styles.outlineText}>Export</Text></Pressable></View><View style={styles.exportOption}><View style={styles.optionIcon}><Ionicons color={colors.accentSecondary} name="code-slash-outline" size={20} /></View><View style={styles.optionCopy}><Text selectable style={styles.optionTitle}>JSON Backup</Text><Text selectable style={styles.optionDescription}>Complete restore file for this app</Text></View><Pressable accessibilityRole="button" disabled={bookmarks.length === 0} onPress={() => void exportBookmarks("json")} style={[styles.optionButton, bookmarks.length === 0 && styles.disabled]}><Ionicons color={colors.accent} name="download-outline" size={17} /><Text selectable style={styles.outlineText}>Export</Text></Pressable></View>{bookmarks.length === 0 ? <Text selectable style={styles.emptyText}>Save at least one bookmark before exporting.</Text> : null}{importError ? <ImportError message={importError} onRetry={() => setImportError(null)} /> : null}{message ? <Text selectable style={styles.successText}>{message}</Text> : null}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <BookmarkEditorModal draft={editor} error={importError} onChange={setEditor} onClose={() => { setEditor(null); setImportError(null); }} onSave={saveEditor} />
      <ImportPreviewModal bookmarks={pendingImport} importMode={importMode} onCancel={resetImport} onChangeMode={setImportMode} onConfirm={confirmImport} />
    </>
  );
}

function PanelTab({ icon, label, onPress, selected }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; selected: boolean }) {
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={[styles.panelTab, selected && styles.panelTabSelected]}><Ionicons color={selected ? colors.accent : colors.muted} name={icon} size={16} /><Text selectable style={[styles.panelTabText, selected && styles.panelTabTextSelected]}>{label}</Text></Pressable>;
}

function BookmarkCard({ bookmark, onCopy, onCrawl, onDelete, onEdit }: { bookmark: Bookmark; onCopy: (bookmark: Bookmark) => void; onCrawl: (url: string) => void; onDelete: (id: string) => void; onEdit: (bookmark: Bookmark) => void }) {
  const domain = (() => {
    try {
      return new URL(bookmark.url).hostname;
    } catch {
      return "Saved link";
    }
  })();
  return <View style={styles.bookmarkCard}><View style={styles.bookmarkTop}><View style={styles.favicon}><Ionicons color={colors.accent} name="globe-outline" size={18} /></View><View style={styles.bookmarkCopy}><Text selectable numberOfLines={2} style={styles.bookmarkTitle}>{bookmark.title}</Text><Text selectable ellipsizeMode="middle" numberOfLines={1} style={styles.bookmarkUrl}>{bookmark.url}</Text></View></View><View style={styles.bookmarkMeta}><Text selectable style={styles.domain}>{domain}</Text><Text selectable style={styles.date}>{formatDate(bookmark.createdAt)}</Text>{bookmark.category ? <Text selectable numberOfLines={1} style={styles.categoryTag}>{bookmark.category}</Text> : null}</View><View style={styles.cardActions}><Pressable accessibilityRole="button" onPress={() => onCrawl(bookmark.url)} style={styles.cardAction}><Ionicons color={colors.accent} name="bug-outline" size={15} /><Text selectable style={styles.cardActionText}>Crawl Target</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Copy ${bookmark.title} URL`} onPress={() => onCopy(bookmark)} style={styles.iconAction}><Ionicons color={colors.accentSecondary} name="copy-outline" size={17} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Edit ${bookmark.title}`} onPress={() => onEdit(bookmark)} style={styles.iconAction}><Ionicons color={colors.accentSecondary} name="create-outline" size={17} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`Delete ${bookmark.title}`} onPress={() => onDelete(bookmark.id)} style={styles.iconAction}><Ionicons color={colors.error} name="trash-outline" size={17} /></Pressable></View></View>;
}

function ImportError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <View style={styles.errorBox}><Ionicons color={colors.error} name="warning-outline" size={17} /><Text selectable style={styles.errorText}>{message}</Text><Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryButton}><Text selectable style={styles.retryText}>Retry</Text></Pressable></View>;
}

function BookmarkEditorModal({ draft, error, onChange, onClose, onSave }: { draft: BookmarkDraft | null; error: string | null; onChange: (draft: BookmarkDraft | null) => void; onClose: () => void; onSave: () => void }) {
  const insets = useSafeAreaInsets();
  return <Modal animationType="slide" transparent visible={draft !== null} onRequestClose={onClose}><KeyboardAvoidingView behavior="padding" style={styles.root}><Pressable accessibilityRole="button" accessibilityLabel="Close bookmark editor" onPress={onClose} style={styles.backdrop} /><View style={[styles.editorSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}><View style={styles.grabber} /><View style={styles.header}><View><Text selectable style={styles.kicker}>BOOKMARK DETAILS</Text><Text selectable style={styles.title}>{draft?.id ? "Edit Bookmark" : "Save Bookmark"}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close bookmark editor" onPress={onClose} style={styles.closeButton}><Ionicons color={colors.textSecondary} name="close" size={21} /></Pressable></View><ScrollView contentContainerStyle={styles.editorForm} keyboardShouldPersistTaps="handled"><TextInput accessibilityLabel="Bookmark title" onChangeText={(title) => { if (draft) onChange({ ...draft, title }); }} placeholder="Title" placeholderTextColor={colors.muted} style={sharedStyles.input} value={draft?.title ?? ""} /><TextInput accessibilityLabel="Bookmark URL" autoCapitalize="none" autoCorrect={false} onChangeText={(url) => { if (draft) onChange({ ...draft, url }); }} placeholder="https://example.com" placeholderTextColor={colors.muted} style={sharedStyles.input} value={draft?.url ?? ""} /><TextInput accessibilityLabel="Bookmark folder or category" onChangeText={(category) => { if (draft) onChange({ ...draft, category }); }} placeholder="Folder or category (optional)" placeholderTextColor={colors.muted} style={sharedStyles.input} value={draft?.category ?? ""} /><TextInput accessibilityLabel="Bookmark notes" multiline onChangeText={(notes) => { if (draft) onChange({ ...draft, notes }); }} placeholder="Notes (optional)" placeholderTextColor={colors.muted} style={styles.notesInput} textAlignVertical="top" value={draft?.notes ?? ""} />{error ? <Text selectable style={styles.errorText}>{error}</Text> : null}<View style={styles.editorActions}><Pressable accessibilityRole="button" onPress={onClose} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={onSave} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="save-outline" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Save bookmark</Text></Pressable></View></ScrollView></View></KeyboardAvoidingView></Modal>;
}

function ImportPreviewModal({ bookmarks, importMode, onCancel, onChangeMode, onConfirm }: { bookmarks: Bookmark[] | null; importMode: ImportMode; onCancel: () => void; onChangeMode: (mode: ImportMode) => void; onConfirm: () => void }) {
  return <Modal animationType="fade" transparent visible={bookmarks !== null} onRequestClose={onCancel}><View style={styles.previewRoot}><Pressable accessibilityRole="button" accessibilityLabel="Close import preview" onPress={onCancel} style={styles.backdrop} /><View style={styles.previewPanel}><Text selectable style={styles.kicker}>IMPORT PREVIEW</Text><Text selectable style={styles.previewTitle}>{bookmarks?.length ?? 0} links found</Text><Text selectable style={styles.previewDescription}>Choose whether these links should be added to your saved library or replace it.</Text><View style={styles.modeRow}><Pressable accessibilityRole="radio" accessibilityState={{ selected: importMode === "merge" }} onPress={() => onChangeMode("merge")} style={[styles.modeOption, importMode === "merge" && styles.modeOptionSelected]}><Ionicons color={importMode === "merge" ? colors.accent : colors.muted} name={importMode === "merge" ? "radio-button-on" : "radio-button-off"} size={18} /><View style={styles.optionCopy}><Text selectable style={styles.optionTitle}>Merge</Text><Text selectable style={styles.optionDescription}>Keep existing links and update matching URLs</Text></View></Pressable><Pressable accessibilityRole="radio" accessibilityState={{ selected: importMode === "replace" }} onPress={() => onChangeMode("replace")} style={[styles.modeOption, importMode === "replace" && styles.modeOptionSelected]}><Ionicons color={importMode === "replace" ? colors.warning : colors.muted} name={importMode === "replace" ? "radio-button-on" : "radio-button-off"} size={18} /><View style={styles.optionCopy}><Text selectable style={styles.optionTitle}>Replace</Text><Text selectable style={styles.optionDescription}>Remove current links and restore this file</Text></View></Pressable></View><ScrollView contentContainerStyle={styles.previewList}>{bookmarks?.slice(0, 8).map((bookmark) => <View key={`${bookmark.url}-${bookmark.id}`} style={styles.previewRow}><Ionicons color={colors.accent} name="link-outline" size={15} /><Text selectable numberOfLines={1} style={styles.previewLink}>{bookmark.title} · {bookmark.url}</Text></View>)}{(bookmarks?.length ?? 0) > 8 ? <Text selectable style={styles.previewMore}>and {(bookmarks?.length ?? 0) - 8} more</Text> : null}</ScrollView><View style={styles.editorActions}><Pressable accessibilityRole="button" onPress={onCancel} style={sharedStyles.ghostButton}><Text selectable style={sharedStyles.ghostButtonText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" onPress={onConfirm} style={sharedStyles.primaryButton}><Ionicons color="#03111D" name="checkmark" size={17} /><Text selectable style={sharedStyles.primaryButtonText}>Import links</Text></Pressable></View></View></View></Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(3, 10, 24, 0.8)", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  sheet: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, flex: 1, maxHeight: "94%", padding: 18 },
  editorSheet: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, maxHeight: "88%", padding: 20 },
  grabber: { alignSelf: "center", backgroundColor: colors.muted, borderRadius: 99, height: 4, marginBottom: 15, width: 42 },
  header: { alignItems: "flex-start", flexDirection: "row", gap: 12, justifyContent: "space-between" },
  headerCopy: { flex: 1, minWidth: 0 },
  kicker: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 10, letterSpacing: 1.2 },
  title: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 24, marginTop: 4 },
  description: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18, marginTop: 4 },
  closeButton: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  panelTabs: { borderBottomColor: colors.border, borderBottomWidth: 1, flexDirection: "row", gap: 8, marginTop: 16, paddingBottom: 8 },
  panelTab: { alignItems: "center", borderRadius: 9, flex: 1, flexDirection: "row", gap: 6, justifyContent: "center", minHeight: 42, paddingHorizontal: 8 },
  panelTabSelected: { backgroundColor: `${colors.accent}16` },
  panelTabText: { color: colors.muted, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  panelTabTextSelected: { color: colors.accent },
  importScroll: { gap: 12, paddingBottom: 40 },
  foundBox: { backgroundColor: colors.darkAccent, borderColor: colors.success, borderRadius: 12, borderWidth: 1, gap: 8, padding: 12 },
  foundHeader: { alignItems: "center", flexDirection: "row", gap: 8 },
  foundText: { color: colors.text, flex: 1, fontFamily: "SpaceGrotesk_700Bold", fontSize: 13, lineHeight: 18 },
  panelBody: { flex: 1, gap: 12, paddingTop: 14 },
  searchWrap: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 48, paddingHorizontal: 12 },
  searchInput: { color: colors.text, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, minWidth: 0 },
  resultRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  resultText: { color: colors.muted, fontFamily: "JetBrainsMono_400Regular", fontSize: 10 },
  addButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 40, paddingHorizontal: 11 },
  addButtonText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  list: { gap: 9, paddingBottom: 20 },
  bookmarkCard: { backgroundColor: colors.input, borderColor: colors.border, borderRadius: 13, borderWidth: 1, gap: 9, padding: 12 },
  bookmarkTop: { alignItems: "flex-start", flexDirection: "row", gap: 10 },
  favicon: { alignItems: "center", backgroundColor: colors.darkAccent, borderColor: colors.borderBright, borderRadius: 9, borderWidth: 1, height: 38, justifyContent: "center", width: 38 },
  bookmarkCopy: { flex: 1, minWidth: 0 },
  bookmarkTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 14, lineHeight: 19 },
  bookmarkUrl: { color: colors.accentSecondary, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, marginTop: 3 },
  bookmarkMeta: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 7 },
  domain: { color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9 },
  date: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 10 },
  categoryTag: { backgroundColor: `${colors.accent}16`, borderColor: `${colors.accent}70`, borderRadius: 999, borderWidth: 1, color: colors.accent, fontFamily: "JetBrainsMono_600SemiBold", fontSize: 9, maxWidth: "55%", paddingHorizontal: 7, paddingVertical: 3 },
  cardActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 6 },
  cardAction: { alignItems: "center", backgroundColor: `${colors.accent}16`, borderColor: `${colors.accent}70`, borderRadius: 8, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 40, paddingHorizontal: 9 },
  cardActionText: { color: colors.accent, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11 },
  iconAction: { alignItems: "center", backgroundColor: colors.card, borderRadius: 8, height: 40, justifyContent: "center", width: 40 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 45 },
  emptyTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 16, textAlign: "center" },
  emptyText: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18, textAlign: "center" },
  panelTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 18 },
  panelDescription: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18 },
  importActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  importInput: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 11, lineHeight: 17, minHeight: 170, padding: 12 },
  outlineButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 6, minHeight: 46, paddingHorizontal: 12 },
  outlineText: { color: colors.accentSecondary, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  previewButton: { alignItems: "center", borderColor: colors.accent, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 6, justifyContent: "center", minHeight: 46 },
  disabled: { opacity: 0.45 },
  errorBox: { alignItems: "flex-start", backgroundColor: "#351A2A", borderColor: colors.error, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 11 },
  errorText: { color: "#FDA4AF", flex: 1, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 11, lineHeight: 17 },
  retryButton: { minHeight: 32, justifyContent: "center", paddingHorizontal: 5 },
  retryText: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 11 },
  successText: { color: colors.success, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 12 },
  exportOption: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 12, borderWidth: 1, flexDirection: "row", gap: 10, padding: 11 },
  optionIcon: { alignItems: "center", backgroundColor: colors.darkAccent, borderRadius: 9, height: 40, justifyContent: "center", width: 40 },
  optionCopy: { flex: 1, minWidth: 0 },
  optionTitle: { color: colors.text, fontFamily: "SpaceGrotesk_600SemiBold", fontSize: 13 },
  optionDescription: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 10, lineHeight: 15, marginTop: 3 },
  optionButton: { alignItems: "center", borderColor: colors.borderBright, borderRadius: 8, borderWidth: 1, flexDirection: "row", gap: 5, minHeight: 42, paddingHorizontal: 9 },
  editorForm: { gap: 11, paddingBottom: 8, paddingTop: 15 },
  notesInput: { backgroundColor: colors.input, borderColor: colors.borderBright, borderRadius: 11, borderWidth: 1, color: colors.text, fontFamily: "JetBrainsMono_400Regular", fontSize: 12, lineHeight: 18, minHeight: 90, padding: 12 },
  editorActions: { flexDirection: "row", flexWrap: "wrap", gap: 9, justifyContent: "flex-end", marginTop: 5 },
  previewRoot: { alignItems: "center", flex: 1, justifyContent: "center", padding: 18 },
  previewPanel: { backgroundColor: colors.surface, borderColor: colors.borderBright, borderRadius: 18, borderWidth: 1, gap: 11, maxHeight: "88%", maxWidth: 520, padding: 18, width: "100%" },
  previewTitle: { color: colors.text, fontFamily: "SpaceGrotesk_700Bold", fontSize: 22, marginTop: -3 },
  previewDescription: { color: colors.textSecondary, fontFamily: "SpaceGrotesk_400Regular", fontSize: 12, lineHeight: 18 },
  modeRow: { gap: 7 },
  modeOption: { alignItems: "center", backgroundColor: colors.input, borderColor: colors.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 9, padding: 10 },
  modeOptionSelected: { backgroundColor: colors.darkAccent, borderColor: colors.accent },
  previewList: { gap: 6, maxHeight: 180 },
  previewRow: { alignItems: "center", flexDirection: "row", gap: 7 },
  previewLink: { color: colors.textSecondary, flex: 1, fontFamily: "JetBrainsMono_400Regular", fontSize: 10, minWidth: 0 },
  previewMore: { color: colors.muted, fontFamily: "SpaceGrotesk_400Regular", fontSize: 11 },
});
