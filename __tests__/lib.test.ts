import { checkUrlAgainstFilters, buildFilterRules, parseImportedRules } from "@/lib/filterEngine";
import { isUrlExcluded, normalizeExclusionRule } from "@/lib/exclusions";
import { rewriteMirrorHtml, urlToMirrorPath } from "@/lib/mirrorPaths";
import { htmlToPlainText, pageIsReadableOffline } from "@/lib/offline";
import { formatBytes, formatRatio, getExtension, getFileType, matchesRatio } from "@/lib/utils";
import type { ManualExclusion } from "@/store/types";

describe("getExtension and getFileType", () => {
  it("returns the real extension and ignores query strings", () => {
    expect(getExtension("https://example.com/a/photo.JPG?w=800")).toBe("jpg");
    expect(getFileType("https://example.com/a/photo.JPG?w=800")).toBe("Images");
    expect(getFileType("https://example.com/app.js")).toBe("Code");
  });

  it("treats extensionless pages as links, not code files", () => {
    expect(getExtension("https://example.com/")).toBe("");
    expect(getExtension("https://example.com/about")).toBe("");
    expect(getFileType("https://example.com/")).toBe("Link");
    expect(getFileType("https://example.com/about")).toBe("Link");
  });
});

describe("formatting helpers", () => {
  it("formats bytes and ratios", () => {
    expect(formatBytes(undefined)).toBe("size n/a");
    expect(formatBytes(512)).toBe("512 KB");
    expect(formatBytes(2048)).toBe("2.0 MB");
    expect(formatRatio(16, 9)).toBe("1.78:1");
    expect(formatRatio(10, 1)).toBe("10.0:1");
  });

  it("matches image ratios with tolerance", () => {
    const link = { id: "1", url: "https://example.com/a.png", depth: 1, fileType: "Images", extension: "png", statusCode: 200, discoveredAt: 0, dimensions: { width: 1600, height: 900 } } as const;
    const custom = { id: "r", label: "16:9", width: 16, height: 9, tolerancePct: 5 };
    expect(matchesRatio({ ...link }, "Any Ratio", custom)).toBe(true);
    expect(matchesRatio({ ...link }, "16:9", custom)).toBe(true);
    expect(matchesRatio({ ...link }, "1:1", custom)).toBe(false);
  });
});

describe("filter engine", () => {
  it("blocks matching domains and supports exceptions", () => {
    const base = { isShieldActive: true, blockAds: true, blockTrackers: false, blockPopups: false };
    const exceptionRules = buildFilterRules({ ...base, customRules: [{ id: "c1", ruleText: "@@||doubleclick.net^", enabled: true, hitsCount: 0, createdAt: "" }] });
    const standardRules = buildFilterRules({ ...base, customRules: [] });
    expect(checkUrlAgainstFilters("https://ads.doubleclick.net/pixel", standardRules, true).isBlocked).toBe(true);
    expect(checkUrlAgainstFilters("https://ads.doubleclick.net/pixel", exceptionRules, true).isBlocked).toBe(false);
    expect(checkUrlAgainstFilters("https://googleads.g.doubleclick.net/pagead", standardRules, false).isBlocked).toBe(false);
  });

  it("matches wildcard, regex and domain rules", () => {
    const rules = [
      { ruleText: "*banner*", category: "ads" as const },
      { ruleText: "/\\.(gif|png)$/", category: "ads" as const },
      { ruleText: "||tracker.example^", category: "trackers" as const },
    ];
    expect(checkUrlAgainstFilters("https://example.com/banner-top.jpg", rules, true).isBlocked).toBe(true);
    expect(checkUrlAgainstFilters("https://example.com/hero.png", rules, true).isBlocked).toBe(true);
    expect(checkUrlAgainstFilters("https://sub.tracker.example/t.js", rules, true).matchedRule).toBe("||tracker.example^");
    expect(checkUrlAgainstFilters("https://example.com/page", rules, true).isBlocked).toBe(false);
  });

  it("treats ^ as a URL separator inside wildcard rules", () => {
    const rules = [{ ruleText: "*banner*^", category: "ads" as const }];
    expect(checkUrlAgainstFilters("https://example.com/banner/1.js", rules, true).isBlocked).toBe(true);
    expect(checkUrlAgainstFilters("https://example.com/banner.png", rules, true).isBlocked).toBe(false);
  });

  it("reads hosts-file lines and rule lists", () => {
    expect(parseImportedRules("0.0.0.0 ads.example.com\n! comment\n||tracker.example^")).toEqual(["||ads.example.com^", "||tracker.example^"]);
  });
});

describe("exclusions", () => {
  const rule = (raw: string): ManualExclusion => ({ id: raw, ...normalizeExclusionRule(raw)!, createdAt: 0 });

  it("excludes exact URLs, domains and subdomains, and wildcards", () => {
    const rules = [rule("https://example.com/private/page"), rule("ads.example.org"), rule("*.example.net/secret/*")];
    expect(isUrlExcluded("https://example.com/private/page", rules)).toBe(true);
    expect(isUrlExcluded("https://example.com/private/other", rules)).toBe(false);
    expect(isUrlExcluded("https://cdn.ads.example.org/banner.png", rules)).toBe(true);
    expect(isUrlExcluded("https://www.example.net/secret/file.pdf", rules)).toBe(true);
    expect(isUrlExcluded("https://www.example.net/public/file.pdf", rules)).toBe(false);
  });

  it("rejects empty or invalid rules", () => {
    expect(normalizeExclusionRule("")).toBeUndefined();
    expect(normalizeExclusionRule("not a rule")).toBeUndefined();
  });
});

describe("mirror paths", () => {
  it("maps URLs to stable file paths", () => {
    expect(urlToMirrorPath("https://example.com/a/b/")).toBe("example.com/a/b/index.html");
    expect(urlToMirrorPath("https://example.com/about")).toBe("example.com/about/index.html");
    expect(urlToMirrorPath("https://example.com/style.css?v=2")).toBe("example.com/style__v-2.css");
  });

  it("rewrites internal links and styles", () => {
    const html = '<a href="/about">About</a><img src="https://cdn.other.com/x.png"><link href="/site.css">';
    const rewritten = rewriteMirrorHtml(html, "https://example.com/page", (url) => new URL(url).hostname === "example.com");
    // The page itself lives at example.com/page/index.html, so links go up one level.
    expect(rewritten).toContain('href="../about/index.html"');
    expect(rewritten).toContain('src="https://cdn.other.com/x.png"');
    expect(rewritten).toContain('href="../site.css"');
  });
});

describe("offline helpers", () => {
  it("converts HTML to plain text", () => {
    expect(htmlToPlainText("<html><head><style>x{}</style></head><body><h1>Hello</h1><p>World &amp; friends</p></body></html>")).toBe("Hello\n\nWorld & friends");
  });

  it("detects readable pages", () => {
    expect(pageIsReadableOffline("https://example.com/", "text/html; charset=utf-8")).toBe(true);
    expect(pageIsReadableOffline("https://example.com/page.html")).toBe(true);
    expect(pageIsReadableOffline("https://example.com/image.png", "image/png")).toBe(false);
  });
});
