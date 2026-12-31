import { getClearanceHeaders } from "@/lib/clearance";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { downloadMirrorFileAsync, downloadUrlToDocumentsAsync, writeMirrorTextFileAsync } from "@/lib/fileStorage";
import { rewriteMirrorCss, urlToMirrorPath } from "@/lib/mirrorPaths";
import type { DiscoveredLink } from "@/store/types";

const safeFileName = (link: DiscoveredLink): string => {
  try {
    const lastSegment = new URL(link.url).pathname.split("/").filter(Boolean).pop();
    if (lastSegment) return decodeURIComponent(lastSegment).replace(/[^a-zA-Z0-9._-]/g, "-");
  } catch {
    // Use the stable link id below when the URL cannot provide a filename.
  }
  return `${link.id}.${link.extension || "bin"}`;
};

export const getDownloadFileName = safeFileName;

export const getMirrorRelativePath = (link: DiscoveredLink): string => urlToMirrorPath(link.url);

/** With `mirror`, the file lands in the same nested folders as on the website. */
export const downloadLink = async (link: DiscoveredLink, outputFolder: string, mirror = false, seedUrl = ""): Promise<{ fileName: string; localUri?: string; fileSizeKb?: number }> => {
  try {
    const fileName = safeFileName(link);
    if (Platform.OS === "web") {
      const response = await fetch(link.url, { headers: getClearanceHeaders(link.url) });
      if (!response.ok) throw new Error(`Download returned ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const opened = window.open(objectUrl, "_blank", "noopener,noreferrer");
      if (!opened) throw new Error("The browser blocked the downloaded file.");
      return { fileName, localUri: objectUrl, fileSizeKb: blob.size / 1024 };
    }
    if (mirror && seedUrl && link.extension.toLowerCase() === "css") {
      const response = await fetch(link.url, { headers: getClearanceHeaders(link.url) });
      if (!response.ok) throw new Error(`Download returned ${response.status}`);
      const css = rewriteMirrorCss(await response.text(), link.url, seedUrl);
      const cssUri = await writeMirrorTextFileAsync(css, outputFolder, getMirrorRelativePath(link));
      return { fileName, localUri: cssUri, fileSizeKb: css.length / 1024 };
    }
    const localUri = mirror ? await downloadMirrorFileAsync(link.url, outputFolder, getMirrorRelativePath(link)) : await downloadUrlToDocumentsAsync(link.url, fileName, outputFolder);
    let fileSizeKb = link.fileSizeKb;
    try {
      const info = await FileSystem.getInfoAsync(localUri);
      if (info.exists && typeof info.size === "number") fileSizeKb = info.size / 1024;
    } catch (infoError) {
      console.error("Could not read downloaded file size", infoError);
    }
    return { fileName, localUri, fileSizeKb };
  } catch (downloadError) {
    console.error("Could not download asset", downloadError);
    throw downloadError;
  }
};
