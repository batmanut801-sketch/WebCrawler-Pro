export const MIRROR_ROOT = "mirrors";

const illegalChars = /[<>:"\\|?*]/g;

const cleanSegment = (segment: string): string => {
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // Keep the raw segment when it is not valid percent-encoding.
  }
  return decoded.replace(illegalChars, "_").replace(/\s+/g, " ").trim().slice(0, 120);
};

const hasExtension = (segment: string): boolean => /\.[a-z0-9]{1,8}$/i.test(segment);

/** `https://host/a/b/` -> `host/a/b/index.html`, `/about` -> `host/about/index.html`, `/x.css?v=1` -> `host/x__v-1.css`. */
export const urlToMirrorPath = (url: string): string => {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").map(cleanSegment).filter((segment) => segment && segment !== "." && segment !== "..");
    const endsWithSlash = parsed.pathname.endsWith("/");
    const host = parsed.hostname.toLowerCase().replace(illegalChars, "_");
    const last = segments[segments.length - 1];
    if (segments.length === 0 || endsWithSlash || !hasExtension(last)) segments.push("index.html");
    if (parsed.search.length > 1) {
      const query = cleanSegment(parsed.search.slice(1)).replace(/[/=&]/g, "-").slice(0, 40);
      const file = segments[segments.length - 1];
      const dot = file.lastIndexOf(".");
      segments[segments.length - 1] = dot > 0 ? `${file.slice(0, dot)}__${query}${file.slice(dot)}` : `${file}__${query}`;
    }
    return [host, ...segments].join("/");
  } catch {
    return `unknown/${cleanSegment(url) || "index"}.html`;
  }
};

/** Relative path from the file at `fromPath` to the file at `toPath` (both mirror paths). */
export const relativeMirrorPath = (fromPath: string, toPath: string): string => {
  const from = fromPath.split("/").slice(0, -1);
  const to = toPath.split("/");
  let shared = 0;
  while (shared < from.length && shared < to.length - 1 && from[shared] === to[shared]) shared += 1;
  const up = from.slice(shared).map(() => "..");
  const rest = to.slice(shared).map((part) => encodeURIComponent(part));
  return [...up, ...rest].join("/") || "./";
};

const attributePattern = /(\s(?:href|src|poster|data-src)\s*=\s*)(["'])([^"']*)\2/gi;
const srcsetPattern = /(\ssrcset\s*=\s*)(["'])([^"']*)\2/gi;
const styleAttributePattern = /(\sstyle\s*=\s*)(["'])([^"']*)\2/gi;
const styleBlockPattern = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi;
const cssUrlPattern = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
const cssImportPattern = /@import\s+(["'])([^"']+)\1/gi;

/** Relative local path for a reference found in the file mirrored from `baseUrl`, or null to leave it untouched. */
const localReference = (value: string, baseUrl: string, shouldRewrite: (absoluteUrl: string) => boolean): string | null => {
  try {
    const trimmed = value.trim();
    if (!trimmed || /^(#|data:|mailto:|tel:|javascript:|about:)/i.test(trimmed)) return null;
    const resolved = new URL(trimmed.replace(/&amp;/g, "&"), baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    const hash = resolved.hash;
    resolved.hash = "";
    const absolute = resolved.toString();
    if (!shouldRewrite(absolute)) return null;
    return `${relativeMirrorPath(urlToMirrorPath(baseUrl), urlToMirrorPath(absolute))}${hash}`;
  } catch {
    return null;
  }
};

const rewriteCssText = (css: string, baseUrl: string, shouldRewrite: (absoluteUrl: string) => boolean): string =>
  css
    .replace(cssUrlPattern, (match, quote: string, value: string) => {
      const local = localReference(value, baseUrl, shouldRewrite);
      return local === null ? match : `url(${quote}${local}${quote})`;
    })
    .replace(cssImportPattern, (match, quote: string, value: string) => {
      const local = localReference(value, baseUrl, shouldRewrite);
      return local === null ? match : `@import ${quote}${local}${quote}`;
    });

const isWithinHost = (candidate: string, seedHost: string): boolean => {
  try {
    const host = new URL(candidate).hostname.toLowerCase();
    return host === seedHost || host.endsWith(`.${seedHost}`);
  } catch {
    return false;
  }
};

const seedMatcher = (seedUrl: string): ((absoluteUrl: string) => boolean) => {
  let seedHost = "";
  try {
    seedHost = new URL(seedUrl).hostname.toLowerCase();
  } catch {
    return () => false;
  }
  return (absoluteUrl) => isWithinHost(absoluteUrl, seedHost);
};

/** Rewrites url(...) and @import references of a downloaded stylesheet so fonts and backgrounds resolve from the mirror. */
export const rewriteMirrorCss = (cssText: string, cssUrl: string, seedUrl: string): string => rewriteCssText(cssText, cssUrl, seedMatcher(seedUrl));

/** Points internal links, stylesheets, scripts, images, srcset, inline styles and <style> blocks at their mirrored location. */
export const rewriteMirrorHtml = (html: string, pageUrl: string, shouldRewrite: (absoluteUrl: string) => boolean): string =>
  html
    .replace(attributePattern, (match, prefix: string, quote: string, value: string) => {
      const local = localReference(value, pageUrl, shouldRewrite);
      return local === null ? match : `${prefix}${quote}${local}${quote}`;
    })
    .replace(srcsetPattern, (_match, prefix: string, quote: string, value: string) => {
      const candidates = value.split(",").map((candidate) => {
        const [url, ...descriptor] = candidate.trim().split(/\s+/);
        if (!url) return candidate;
        const local = localReference(url, pageUrl, shouldRewrite);
        return [local ?? url, ...descriptor].join(" ");
      });
      return `${prefix}${quote}${candidates.join(", ")}${quote}`;
    })
    .replace(styleAttributePattern, (_match, prefix: string, quote: string, value: string) => `${prefix}${quote}${rewriteCssText(value, pageUrl, shouldRewrite)}${quote}`)
    .replace(styleBlockPattern, (_match, open: string, css: string, close: string) => `${open}${rewriteCssText(css, pageUrl, shouldRewrite)}${close}`);

/** Finds the page URL whose mirrored file lives at `relativePath` (e.g. `host/blog/index.html`). */
export const findPageUrlForMirrorPath = (relativePath: string, pageUrls: string[]): string | undefined =>
  pageUrls.find((url) => urlToMirrorPath(url) === relativePath);

export interface PathTreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  url?: string;
  title?: string;
  count: number;
  children: PathTreeNode[];
}

export const buildPathTree = (entries: { url: string; title?: string }[]): PathTreeNode[] => {
  const root: PathTreeNode = { name: "", path: "", isFolder: true, count: 0, children: [] };
  for (const entry of entries) {
    const parts = urlToMirrorPath(entry.url).split("/");
    let node = root;
    parts.forEach((part, index) => {
      const path = parts.slice(0, index + 1).join("/");
      const isLeaf = index === parts.length - 1;
      let child = node.children.find((item) => item.path === path);
      if (!child) {
        child = { name: part, path, isFolder: !isLeaf, count: 0, children: [] };
        node.children.push(child);
      }
      child.count += 1;
      if (isLeaf) {
        child.url = entry.url;
        child.title = entry.title;
      }
      node = child;
    });
  }
  const sort = (nodes: PathTreeNode[]) => {
    nodes.sort((left, right) => Number(right.isFolder) - Number(left.isFolder) || left.name.localeCompare(right.name));
    for (const node of nodes) sort(node.children);
  };
  sort(root.children);
  return root.children;
};
