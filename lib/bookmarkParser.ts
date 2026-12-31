import type { Bookmark } from "@/store/types";

export interface ParsedBrowserBookmark {
  title: string;
  url: string;
  folder?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const decodeHtmlEntities = (value: string): string => value
  .replace(/&(amp|quot|apos|lt|gt|nbsp);/gi, (entity, name: string) => {
    const replacements: Record<string, string> = { amp: "&", apos: "'", gt: ">", lt: "<", nbsp: " ", quot: '"' };
    return replacements[name.toLowerCase()] ?? entity;
  })
  .replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (entity, code: string) => {
    const parsed = code.toLowerCase().startsWith("x") ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
    return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
  });

const cleanHtmlText = (value: string): string => decodeHtmlEntities(value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim());

const readAttribute = (attributes: string, name: string): string | undefined => {
  const pattern = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const match = pattern.exec(attributes);
  return match?.[1] ?? match?.[2] ?? match?.[3];
};

const validBookmarkUrl = (value: string): string | undefined => {
  const decoded = decodeHtmlEntities(value).trim();
  if (!decoded) return undefined;
  try {
    const parsed = new URL(decoded);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
};

const hostFromUrl = (url: string): string => {
  try {
    return new URL(url).hostname || url;
  } catch {
    return url;
  }
};

export function parseBrowserBookmarkHtml(htmlContent: string): ParsedBrowserBookmark[] {
  const results: ParsedBrowserBookmark[] = [];
  const dlStack: (string | undefined)[] = [];
  let pendingFolder: string | undefined;
  const tokenPattern = /<H3\b[^>]*>([\s\S]*?)<\/H3\s*>|<A\b([^>]*)>([\s\S]*?)<\/A\s*>|<DL\b[^>]*>|<\/DL\s*>/gi;
  let match = tokenPattern.exec(htmlContent);
  while (match !== null) {
    if (match[1] !== undefined) {
      pendingFolder = cleanHtmlText(match[1]) || undefined;
    } else if (match[2] !== undefined) {
      const url = validBookmarkUrl(readAttribute(match[2], "HREF") ?? "");
      if (url) {
        const title = cleanHtmlText(match[3] ?? "") || hostFromUrl(url);
        const folder = [...dlStack].reverse().find((entry) => entry !== undefined);
        results.push({ title, url, folder });
      }
    } else if (match[0].startsWith("</")) {
      dlStack.pop();
    } else {
      dlStack.push(pendingFolder);
      pendingFolder = undefined;
    }
    match = tokenPattern.exec(htmlContent);
  }

  return results;
}

const escapeHtml = (value: string): string => value
  .replace(/&/g, "&amp;")
  .replace(/"/g, "&quot;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/'/g, "&#39;");

export function generateNetscapeBookmarkHtml(bookmarks: Bookmark[]): string {
  const grouped = new Map<string, Bookmark[]>();
  for (const bookmark of bookmarks) {
    const folder = bookmark.category?.trim() ?? "";
    const current = grouped.get(folder) ?? [];
    current.push(bookmark);
    grouped.set(folder, current);
  }

  const lines = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>",
  ];
  const unfiled = grouped.get("") ?? [];
  for (const bookmark of unfiled) {
    lines.push(`<DT><A HREF="${escapeHtml(bookmark.url)}" ADD_DATE="${Math.floor(bookmark.createdAt / 1000)}">${escapeHtml(bookmark.title)}</A>`);
  }
  for (const [folder, folderBookmarks] of grouped) {
    if (!folder) continue;
    lines.push(`<DT><H3>${escapeHtml(folder)}</H3>`, "<DL><p>");
    for (const bookmark of folderBookmarks) {
      lines.push(`<DT><A HREF="${escapeHtml(bookmark.url)}" ADD_DATE="${Math.floor(bookmark.createdAt / 1000)}">${escapeHtml(bookmark.title)}</A>`);
    }
    lines.push("</DL><p>");
  }
  lines.push("</DL><p>");
  return `${lines.join("\n")}\n`;
}

const normalizeJsonBookmark = (entry: unknown, index: number): Bookmark | null => {
  if (!isRecord(entry) || typeof entry.title !== "string" || typeof entry.url !== "string") return null;
  const url = validBookmarkUrl(entry.url);
  const title = entry.title.trim();
  if (!url || !title) return null;
  const category = typeof entry.category === "string" ? entry.category.trim() : typeof entry.folder === "string" ? entry.folder.trim() : "";
  return {
    id: typeof entry.id === "string" && entry.id.trim() ? entry.id : `bookmark-import-${index + 1}`,
    title,
    url,
    category: category || undefined,
    createdAt: typeof entry.createdAt === "number" && Number.isFinite(entry.createdAt) ? entry.createdAt : Date.now(),
    notes: typeof entry.notes === "string" && entry.notes.trim() ? entry.notes.trim() : undefined,
  };
};

export function parseBookmarkJson(jsonContent: string): Bookmark[] {
  const parsed: unknown = JSON.parse(jsonContent);
  const entries = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [];
  return entries.flatMap((entry, index) => {
    const bookmark = normalizeJsonBookmark(entry, index);
    return bookmark ? [bookmark] : [];
  });
}

export function generateBookmarkJson(bookmarks: Bookmark[]): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), bookmarks }, null, 2);
}
