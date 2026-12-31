import * as FileSystem from "expo-file-system/legacy";
import { getClearanceHeaders } from "@/lib/clearance";

const sanitizeSegments = (folder: string): string[] => folder
  .split(/[\\/]+/)
  .map((segment) => segment.trim())
  .filter((segment) => segment && segment !== "." && segment !== "..")
  .map((segment) => segment.replace(/[^a-zA-Z0-9._-]/g, "-"));

const sanitizeFileName = (fileName: string): string => fileName.replace(/[^a-zA-Z0-9._-]/g, "-");

const getDocumentDirectory = (): string => {
  if (!FileSystem.documentDirectory) throw new Error("The app Documents directory is unavailable.");
  return FileSystem.documentDirectory.endsWith("/") ? FileSystem.documentDirectory : `${FileSystem.documentDirectory}/`;
};

export const getDocumentFolderUri = (outputFolder: string): string => {
  const segments = sanitizeSegments(outputFolder);
  return `${getDocumentDirectory()}${segments.length > 0 ? `${segments.join("/")}/` : ""}`;
};

export const getDocumentFileUri = (outputFolder: string, fileName: string): string => `${getDocumentFolderUri(outputFolder)}${sanitizeFileName(fileName)}`;

export const getDocumentFilePath = (outputFolder: string, fileName: string): string => {
  if (FileSystem.documentDirectory) return getDocumentFileUri(outputFolder, fileName);
  const folder = outputFolder.trim().replace(/[\\/]+$/, "");
  return `${folder || "."}/${sanitizeFileName(fileName)}`;
};

const ensureDocumentFolderAsync = async (folderUri: string): Promise<void> => {
  try {
    const info = await FileSystem.getInfoAsync(folderUri);
    if (info.exists) {
      if (!info.isDirectory) throw new Error("The configured Documents destination is not a directory.");
      return;
    }
    await FileSystem.makeDirectoryAsync(folderUri, { intermediates: true });
  } catch (directoryError) {
    console.error("Could not prepare the app Documents directory", directoryError);
    throw directoryError;
  }
};

export const writeTextFileToDocumentsAsync = async (content: string, fileName: string, outputFolder: string): Promise<string> => {
  try {
    const folderUri = getDocumentFolderUri(outputFolder);
    await ensureDocumentFolderAsync(folderUri);
    const fileUri = getDocumentFileUri(outputFolder, fileName);
    await FileSystem.writeAsStringAsync(fileUri, content);
    return fileUri;
  } catch (writeError) {
    console.error("Could not write file to the app Documents directory", writeError);
    throw writeError;
  }
};

export const downloadUrlToDocumentsAsync = async (url: string, fileName: string, outputFolder: string): Promise<string> => {
  try {
    const folderUri = getDocumentFolderUri(outputFolder);
    await ensureDocumentFolderAsync(folderUri);
    const fileUri = getDocumentFileUri(outputFolder, fileName);
    const result = await FileSystem.downloadAsync(url, fileUri, { headers: getClearanceHeaders(url) });
    if (result.status < 200 || result.status >= 300) throw new Error(`Download returned ${result.status}`);
    return result.uri;
  } catch (downloadError) {
    console.error("Could not download file to the app Documents directory", downloadError);
    throw downloadError;
  }
};

const mirrorSegments = (relativePath: string): string[] => relativePath
  .split("/")
  .map((segment) => segment.replace(/[<>:"\\|?*]/g, "_").trim())
  .filter((segment) => segment && segment !== "." && segment !== "..");

/** Real nested location of a mirrored file: `<outputFolder>/mirrors/<domain>/<url path>`. */
export const getMirrorFileUri = (outputFolder: string, relativePath: string): string =>
  `${getDocumentFolderUri(outputFolder)}${["mirrors", ...mirrorSegments(relativePath)].join("/")}`;

const ensureParentAsync = async (fileUri: string): Promise<void> => {
  await ensureDocumentFolderAsync(fileUri.slice(0, fileUri.lastIndexOf("/") + 1));
};

export const writeMirrorTextFileAsync = async (content: string, outputFolder: string, relativePath: string): Promise<string> => {
  try {
    const fileUri = getMirrorFileUri(outputFolder, relativePath);
    await ensureParentAsync(fileUri);
    await FileSystem.writeAsStringAsync(fileUri, content);
    return fileUri;
  } catch (writeError) {
    console.error("Could not write mirrored file", writeError);
    throw writeError;
  }
};

export const downloadMirrorFileAsync = async (url: string, outputFolder: string, relativePath: string): Promise<string> => {
  try {
    const fileUri = getMirrorFileUri(outputFolder, relativePath);
    await ensureParentAsync(fileUri);
    const result = await FileSystem.downloadAsync(url, fileUri, { headers: getClearanceHeaders(url) });
    if (result.status < 200 || result.status >= 300) throw new Error(`Download returned ${result.status}`);
    return result.uri;
  } catch (downloadError) {
    console.error("Could not download mirrored file", downloadError);
    throw downloadError;
  }
};
