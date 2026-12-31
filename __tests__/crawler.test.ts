import { Platform } from "react-native";
import { crawlTarget, type CrawlOptions } from "@/lib/crawler";
import { normalizeExclusionRule } from "@/lib/exclusions";
import { registerWebViewFetcher } from "@/lib/webviewFetch";
import { registerNativeCookieReader } from "@/lib/nativeCookies";
import { getClearanceHeaders } from "@/lib/clearance";
import type { DiscoveredLink, ManualExclusion } from "@/store/types";
import { useAppStore } from "@/store/useAppStore";

type FetchCall = { url: string; init?: RequestInit };

const sleep = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

const waitFor = async (condition: () => boolean, timeoutMs = 2000): Promise<void> => {
  const startedAt = Date.now();
  while (!condition()) {
    if (Date.now() - startedAt > timeoutMs) throw new Error("Timed out while waiting for a condition");
    await sleep(10);
  }
};

const exclusionRule = (raw: string): ManualExclusion => ({ id: raw, ...normalizeExclusionRule(raw)!, createdAt: 0 });

const responseFor = (url: string, body: string, status = 200, statusText = "OK", mimeType = "text/html; charset=utf-8") => ({
  ok: status >= 200 && status < 300,
  status,
  statusText,
  url,
  headers: { get: (key: string) => (key.toLowerCase() === "content-type" ? mimeType : null) },
  text: async () => body,
});

const installFetch = (handler: (url: string, init?: RequestInit) => ReturnType<typeof responseFor>) => {
  const calls: FetchCall[] = [];
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  };
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return calls;
};

const optionsFor = (targetUrl: string, overrides: Partial<CrawlOptions> = {}): CrawlOptions => ({
  targetUrl,
  maxDepth: 2,
  fileTypes: ["Images", "Documents", "Code"],
  requestDelayMs: 0,
  concurrency: 1,
  userAgent: "TestCrawler/1.0",
  crawlMode: "extractor",
  targetKeywords: [],
  matchKeywordsOnly: false,
  signal: new AbortController().signal,
  shouldPause: () => false,
  onProgress: () => {},
  onQueueProgress: () => {},
  ...overrides,
});

const collectCrawl = async (targetUrl: string, overrides: Partial<CrawlOptions> = {}) => {
  const links: DiscoveredLink[] = [];
  const checks: { url: string; isBlocked: boolean }[] = [];
  const result = await crawlTarget(optionsFor(targetUrl, {
    onLinksBatch: (batch) => links.push(...batch),
    onFilterCheck: ({ url, result: check }) => checks.push({ url, isBlocked: check.isBlocked }),
    ...overrides,
  }));
  return { links, checks, result };
};

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  registerWebViewFetcher(null);
  registerNativeCookieReader(null);
  useAppStore.getState().clearClearanceCookies();
});

describe("crawl engine redirects", () => {
  it("uses the redirected URL as the base for links and the seed domain", async () => {
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      if (url === "http://example.com/") {
        return responseFor(
          "https://www.example.com/home/",
          '<a href="/page2">Two</a><a href="https://www.example.com/page3">Three</a><a href="https://other.example/x.html">Out</a>',
        );
      }
      if (url === "https://www.example.com/page2" || url === "https://www.example.com/page3") return responseFor(url, "<p>ok</p>");
      return responseFor(url, "", 404, "Not Found");
    });

    const { links } = await collectCrawl("http://example.com/");
    const urls = links.map((link) => link.url);

    expect(requests).toContain("https://www.example.com/page2");
    expect(requests).toContain("https://www.example.com/page3");
    expect(requests).not.toContain("https://other.example/x.html");
    expect(urls).toContain("https://www.example.com/page2");
    expect(urls).toContain("https://www.example.com/page3");
  });
});

describe("link extraction", () => {
  it("decodes entities, honors base href, reads srcset and lazy images, and drops self links", async () => {
    const pageUrl = "https://example.com/blog/post";
    const html = [
      '<html><head><base href="/docs/"></head><body>',
      '<a href="/blog/post">Self</a>',
      '<a href="guide?x=1&amp;y=2">Guide</a>',
      '<img src="hero.jpg" srcset="hero-1x.jpg 1x, hero-2x.jpg 2x" alt="Hero">',
      '<img data-src="/lazy/pic.png" alt="Lazy">',
      '<a href="mailto:test@example.com">Mail</a>',
      "</body></html>",
    ].join("");
    installFetch((url) => responseFor(url, html));

    const { links } = await collectCrawl(pageUrl, { maxDepth: 1 });
    const byUrl = new Map(links.map((link) => [link.url, link]));

    expect(byUrl.has(pageUrl)).toBe(false);
    expect(byUrl.get("https://example.com/docs/guide?x=1&y=2")).toBeDefined();
    expect(byUrl.get("https://example.com/docs/hero.jpg")?.fileType).toBe("Images");
    expect(byUrl.get("https://example.com/docs/hero-1x.jpg")?.fileType).toBe("Images");
    expect(byUrl.get("https://example.com/docs/hero-2x.jpg")?.fileType).toBe("Images");
    expect(byUrl.get("https://example.com/lazy/pic.png")?.fileType).toBe("Images");
    expect([...byUrl.keys()].some((url) => url.startsWith("mailto:"))).toBe(false);
  });

  it("sorts keyword matches first and flags them", async () => {
    const html = '<a href="/manual.pdf">Manual</a><a href="/logo.png">Logo</a>';
    installFetch((url) => responseFor(url, html));

    const { links } = await collectCrawl("https://example.com/", { maxDepth: 1, targetKeywords: ["manual"] });
    const pdf = links.find((link) => link.url.endsWith("/manual.pdf"));
    const png = links.find((link) => link.url.endsWith("/logo.png"));

    expect(pdf?.keywordMatch).toBe(true);
    expect(png?.keywordMatch).toBe(false);
    expect(links[0]?.url).toBe("https://example.com/manual.pdf");
  });
});

describe("crawl filtering", () => {
  it("tags blocked links and never fetches them", async () => {
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      return responseFor(url, '<a href="https://ads.tracker.test/pixel.js">Ad</a><a href="/allowed.html">Allowed</a>');
    });
    const rules = [{ ruleText: "tracker.test", category: "trackers" as const, enabled: true }];

    const { links, checks } = await collectCrawl("https://example.com/", {
      maxDepth: 1,
      filterRules: rules,
      isShieldActive: true,
      blockPolicy: "tag_and_block",
    });

    const blocked = links.find((link) => link.url === "https://ads.tracker.test/pixel.js");
    expect(blocked?.isBlocked).toBe(true);
    expect(blocked?.statusText).toBe("[BLOCKED BY RULE]");
    expect(blocked?.blockedByRule).toBe("tracker.test");
    expect(links.some((link) => link.url === "https://example.com/allowed.html" && !link.isBlocked)).toBe(true);
    expect(requests).not.toContain("https://ads.tracker.test/pixel.js");
    expect(checks.some((check) => check.url === "https://ads.tracker.test/pixel.js" && check.isBlocked)).toBe(true);
  });

  it("drops blocked links with silent_drop", async () => {
    installFetch((url) => responseFor(url, '<a href="https://ads.tracker.test/pixel.js">Ad</a><a href="/ok.html">Ok</a>'));

    const { links } = await collectCrawl("https://example.com/", {
      maxDepth: 1,
      filterRules: [{ ruleText: "tracker.test", category: "trackers" as const, enabled: true }],
      isShieldActive: true,
      blockPolicy: "silent_drop",
    });

    expect(links.some((link) => link.url === "https://ads.tracker.test/pixel.js")).toBe(false);
    expect(links.some((link) => link.url === "https://example.com/ok.html")).toBe(true);
  });
});

describe("web proxy requests", () => {
  it("never sends cookies or custom headers to a public proxy", async () => {
    const platform = Platform as unknown as { OS: string };
    const originalOS = platform.OS;
    platform.OS = "web";
    try {
      const calls = installFetch((url) => {
        if (url.includes("allorigins.win")) return responseFor(url, '<a href="/next.html">Next</a>');
        return responseFor(url, "Forbidden", 403, "Forbidden");
      });

      const { links } = await collectCrawl("https://example.com/", {
        maxDepth: 1,
        sessionCookies: "sid=secret",
        customHeaders: { Authorization: "Bearer secret-token" },
      });

      const direct = calls.find((call) => call.url === "https://example.com/");
      const directHeaders = direct?.init?.headers as Record<string, string> | undefined;
      expect(directHeaders?.Cookie).toBe("sid=secret");
      expect(directHeaders?.Authorization).toBe("Bearer secret-token");

      const proxy = calls.find((call) => call.url.includes("allorigins.win"));
      expect(proxy).toBeDefined();
      const proxyHeaders = proxy?.init?.headers as Record<string, string> | undefined;
      expect(proxyHeaders?.Cookie).toBeUndefined();
      expect(proxyHeaders?.Authorization).toBeUndefined();
      expect(Object.values(proxyHeaders ?? {}).join(" ")).not.toContain("secret");
      expect(links.some((link) => link.url === "https://example.com/next.html")).toBe(true);
    } finally {
      platform.OS = originalOS;
    }
  });
});

describe("crawl engine concurrency", () => {
  it("fetches pages in parallel up to the concurrency limit", async () => {
    const pages = ["a", "b", "c", "d", "e"].map((name) => `https://example.com/${name}.html`);
    const pending: (() => void)[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const fetchMock = async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "https://example.com/") return responseFor(url, pages.map((page) => `<a href="${page}">x</a>`).join(""));
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise<void>((resolve) => pending.push(resolve));
      inFlight -= 1;
      return responseFor(url, "<p>ok</p>");
    };
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const crawlPromise = crawlTarget(optionsFor("https://example.com/", { concurrency: 3, maxDepth: 2 }));
    await waitFor(() => pending.length === 3);
    expect(inFlight).toBe(3);
    expect(maxInFlight).toBe(3);

    const pump = setInterval(() => { while (pending.length > 0) pending.shift()?.(); }, 5);
    try {
      const result = await crawlPromise;
      expect(result.processedLinks).toBe(6);
      expect(maxInFlight).toBe(3);
    } finally {
      clearInterval(pump);
    }
  });
});

describe("crawl engine pause and stop", () => {
  it("does not fetch while paused and continues after resume", async () => {
    let paused = true;
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      if (url === "https://example.com/") return responseFor(url, '<a href="/a.html">A</a><a href="/b.html">B</a>');
      return responseFor(url, "<p>ok</p>");
    });

    const crawlPromise = crawlTarget(optionsFor("https://example.com/", { concurrency: 1, shouldPause: () => paused }));
    await sleep(250);
    expect(requests).toEqual([]);

    paused = false;
    const result = await crawlPromise;
    expect(result.processedLinks).toBe(3);
    expect(requests).toContain("https://example.com/a.html");
    expect(requests).toContain("https://example.com/b.html");
  });

  it("pauses in the middle of a crawl and resumes where it stopped", async () => {
    let paused = false;
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      if (url === "https://example.com/") {
        paused = true;
        return responseFor(url, '<a href="/a.html">A</a><a href="/b.html">B</a>');
      }
      return responseFor(url, "<p>ok</p>");
    });

    const crawlPromise = crawlTarget(optionsFor("https://example.com/", { concurrency: 1, shouldPause: () => paused }));
    await sleep(300);
    expect(requests).toEqual(["https://example.com/"]);

    paused = false;
    const result = await crawlPromise;
    expect(result.processedLinks).toBe(3);
  });

  it("stops in-flight requests when aborted and starts no new ones", async () => {
    const controller = new AbortController();
    const requests: string[] = [];
    const fetchMock = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      requests.push(url);
      if (url === "https://example.com/") return Promise.resolve(responseFor(url, '<a href="/a.html">A</a><a href="/b.html">B</a><a href="/c.html">C</a>'));
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    };
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const crawlPromise = crawlTarget(optionsFor("https://example.com/", { concurrency: 2, signal: controller.signal }));
    await waitFor(() => requests.length === 3);
    controller.abort();
    const result = await crawlPromise;

    expect(result.processedLinks).toBe(1);
    expect(requests).toHaveLength(3);
    await sleep(80);
    expect(requests).toHaveLength(3);
  });
});

describe("crawl engine exclusions", () => {
  it("skips excluded URLs and domains and never fetches them", async () => {
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      if (url === "https://example.com/") {
        return responseFor(url, '<a href="/blocked.html">Blocked</a><a href="/allowed.html">Allowed</a><img src="https://cdn.blocked.test/pic.png">');
      }
      return responseFor(url, "<p>ok</p>");
    });

    const { links } = await collectCrawl("https://example.com/", {
      maxDepth: 2,
      exclusionRules: [exclusionRule("https://example.com/blocked.html"), exclusionRule("blocked.test")],
    });
    const urls = links.map((link) => link.url);

    expect(urls).toContain("https://example.com/allowed.html");
    expect(urls).not.toContain("https://example.com/blocked.html");
    expect(urls).not.toContain("https://cdn.blocked.test/pic.png");
    expect(requests).not.toContain("https://example.com/blocked.html");
    expect(requests).toContain("https://example.com/allowed.html");
  });

  it("does nothing when the target itself is excluded", async () => {
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      return responseFor(url, "<p>ok</p>");
    });

    const { links, result } = await collectCrawl("https://example.com/", { exclusionRules: [exclusionRule("example.com")] });

    expect(requests).toEqual([]);
    expect(links).toEqual([]);
    expect(result.processedLinks).toBe(0);
  });
});

describe("crawl engine deep file parsing", () => {
  const seed = '<a href="/sitemap.xml">Sitemap</a><a href="/data.json">Data</a><script src="/app.js"></script>';
  const installDeepFetch = (requests: string[]) => installFetch((url) => {
    requests.push(url);
    if (url === "https://example.com/") return responseFor(url, seed);
    if (url === "https://example.com/sitemap.xml") return responseFor(url, "<urlset><url><loc>https://example.com/deep.pdf</loc></url></urlset>", 200, "OK", "application/xml");
    if (url === "https://example.com/data.json") return responseFor(url, '{"asset":"https://example.com/video.mp4"}', 200, "OK", "application/json");
    if (url === "https://example.com/app.js") return responseFor(url, 'const hero = "/assets/hero.jpg";', 200, "OK", "application/javascript");
    return responseFor(url, "", 404, "Not Found");
  });

  it("follows references inside XML sitemaps, JSON and JavaScript", async () => {
    const requests: string[] = [];
    installDeepFetch(requests);

    const { links } = await collectCrawl("https://example.com/", { maxDepth: 2, deepFileParserEnabled: true, fileTypes: ["Images", "Documents", "Video", "Code"] });
    const byUrl = new Map(links.map((link) => [link.url, link]));

    expect(requests).toContain("https://example.com/sitemap.xml");
    expect(requests).toContain("https://example.com/data.json");
    expect(requests).toContain("https://example.com/app.js");
    expect(byUrl.get("https://example.com/deep.pdf")?.fileType).toBe("Documents");
    expect(byUrl.get("https://example.com/deep.pdf")?.nestedFrom).toBe("XML");
    expect(byUrl.get("https://example.com/video.mp4")?.fileType).toBe("Video");
    expect(byUrl.get("https://example.com/video.mp4")?.nestedFrom).toBe("JSON");
    expect(byUrl.get("https://example.com/assets/hero.jpg")?.fileType).toBe("Images");
    expect(byUrl.get("https://example.com/assets/hero.jpg")?.nestedFrom).toBe("JS");
  });

  it("does not open nested files when the deep parser is off", async () => {
    const requests: string[] = [];
    installDeepFetch(requests);

    const { links } = await collectCrawl("https://example.com/", { maxDepth: 2, deepFileParserEnabled: false, fileTypes: ["Images", "Documents", "Video", "Code"] });
    const urls = links.map((link) => link.url);

    expect(requests).toEqual(["https://example.com/"]);
    expect(urls).toContain("https://example.com/sitemap.xml");
    expect(urls).not.toContain("https://example.com/deep.pdf");
    expect(urls).not.toContain("https://example.com/video.mp4");
    expect(urls).not.toContain("https://example.com/assets/hero.jpg");
  });
});

describe("crawl engine error handling", () => {
  it("reports a missing entry page and indexes nothing", async () => {
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      return responseFor(url, "Not found", 404, "Not Found");
    });

    const { links, result } = await collectCrawl("https://example.com/", { maxDepth: 1 });

    expect(result.processedLinks).toBe(1);
    expect(result.statusMessage).toMatch(/404/);
    expect(links).toHaveLength(0);
    expect(requests).toEqual(["https://example.com/"]);
  });

  it("skips broken inner pages and finishes the crawl", async () => {
    installFetch((url) => {
      if (url === "https://example.com/") return responseFor(url, '<a href="/missing.html">Missing</a><a href="/good.html">Good</a>');
      if (url === "https://example.com/missing.html") return responseFor(url, "Not found", 404, "Not Found");
      return responseFor(url, "<p>ok</p>");
    });

    const { links, result } = await collectCrawl("https://example.com/", { maxDepth: 2 });
    const urls = links.map((link) => link.url);

    expect(result.processedLinks).toBe(3);
    expect(result.statusMessage).toBeUndefined();
    expect(urls).toContain("https://example.com/missing.html");
    expect(urls).toContain("https://example.com/good.html");
  });

  it("reports a network failure on the entry page", async () => {
    installFetch(() => {
      throw new Error("Network down");
    });

    const { result } = await collectCrawl("https://example.com/", { maxDepth: 1 });

    expect(result.processedLinks).toBe(1);
    expect(result.statusMessage).toBe("Network down");
  });

  it("explains a 403 block on the entry page", async () => {
    useAppStore.getState().clearClearanceCookies();
    installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

    const { result } = await collectCrawl("https://example.com/", { maxDepth: 2 });

    expect(result.statusMessage).toContain("Protected domain (403)");
    expect(result.statusMessage).toContain("cf_clearance");
    expect(result.processedLinks).toBe(1);
  });

  it("sends clearance cookies on the first request and reports an expired cookie", async () => {
    try {
      useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=abc", userAgent: "ClearanceAgent/1.0" });
      const calls = installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

      const { result } = await collectCrawl("https://example.com/", { maxDepth: 1 });
      const headers = calls[0]?.init?.headers as Record<string, string> | undefined;

      expect(result.statusMessage).toContain("expired or rejected");
      expect(headers?.Cookie).toBe("cf_clearance=abc");
      expect(headers?.["User-Agent"]).toBe("ClearanceAgent/1.0");
      expect(calls[0]?.init?.credentials).toBe("omit");
    } finally {
      useAppStore.getState().clearClearanceCookies();
    }
  });
});

describe("crawl engine clearance and anti-bot handling", () => {
  it("attaches clearance cookies and session cookies to inner page requests", async () => {
    try {
      useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=abc", userAgent: "ClearanceAgent/2.0" });
      const calls = installFetch((url) => (url === "https://example.com/" ? responseFor(url, '<a href="/inner.html">Inner</a>') : responseFor(url, "<p>ok</p>")));

      const { result } = await collectCrawl("https://example.com/", { maxDepth: 2, sessionCookies: "sid=session1" });
      const inner = calls.find((call) => call.url === "https://example.com/inner.html");
      const headers = inner?.init?.headers as Record<string, string> | undefined;

      expect(result.processedLinks).toBe(2);
      expect(headers?.Cookie).toBe("sid=session1; cf_clearance=abc");
      expect(headers?.["User-Agent"]).toBe("ClearanceAgent/2.0");
      expect(inner?.init?.credentials).toBe("omit");
    } finally {
      useAppStore.getState().clearClearanceCookies();
    }
  });

  it("retries a 403 with an alternate browser identity when no clearance cookie is saved", async () => {
    let attempt = 0;
    const calls = installFetch((url) => {
      attempt += 1;
      if (attempt === 1) return responseFor(url, "Forbidden", 403, "Forbidden");
      return responseFor(url, "<p>ok</p>");
    });

    const { result } = await collectCrawl("https://example.com/", { maxDepth: 1 });
    const firstAgent = (calls[0]?.init?.headers as Record<string, string>)["User-Agent"];
    const secondAgent = (calls[1]?.init?.headers as Record<string, string>)["User-Agent"];

    expect(calls).toHaveLength(2);
    expect(result.statusMessage).toBeUndefined();
    expect(result.processedLinks).toBe(1);
    expect(firstAgent).toBe("TestCrawler/1.0");
    expect(secondAgent).toContain("iPhone");
  });

  it("keeps the clearance user agent on the 403 retry so the cookie stays valid", async () => {
    try {
      useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=abc", userAgent: "ClearanceAgent/9.9" });
      let attempt = 0;
      const calls = installFetch((url) => {
        attempt += 1;
        if (attempt === 1) return responseFor(url, "Forbidden", 403, "Forbidden");
        return responseFor(url, "<p>ok</p>");
      });

      const { result } = await collectCrawl("https://example.com/", { maxDepth: 1 });
      const firstHeaders = calls[0]?.init?.headers as Record<string, string>;
      const secondHeaders = calls[1]?.init?.headers as Record<string, string>;

      expect(result.statusMessage).toBeUndefined();
      expect(calls).toHaveLength(2);
      expect(firstHeaders["User-Agent"]).toBe("ClearanceAgent/9.9");
      expect(secondHeaders["User-Agent"]).toBe("ClearanceAgent/9.9");
      expect(secondHeaders.Cookie).toBe("cf_clearance=abc");
    } finally {
      useAppStore.getState().clearClearanceCookies();
    }
  });

  it("treats a challenge page as a bot barrier and stops the crawl", async () => {
    useAppStore.getState().clearClearanceCookies();
    const requests: string[] = [];
    installFetch((url) => {
      requests.push(url);
      return responseFor(url, "<html><title>Just a moment...</title><body>Checking your browser before accessing</body></html>");
    });

    const { links, result } = await collectCrawl("https://example.com/", { maxDepth: 2 });

    expect(result.processedLinks).toBe(1);
    expect(result.statusMessage).toContain("Protected domain (403)");
    expect(links).toHaveLength(0);
    expect(requests.every((url) => url === "https://example.com/")).toBe(true);
  });

  it("reports an expired cookie when a challenge page shows up despite saved cookies", async () => {
    try {
      useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=expired", userAgent: "ClearanceAgent/1.0" });
      installFetch((url) => responseFor(url, "<html>challenge-platform</html>"));

      const { result } = await collectCrawl("https://example.com/", { maxDepth: 1 });

      expect(result.statusMessage).toContain("expired or rejected");
      expect(result.statusMessage).toContain("Clearance Cookies");
    } finally {
      useAppStore.getState().clearClearanceCookies();
    }
  });
});

describe("automatic bot clearance", () => {
  it("passes a 403 site in the hidden browser, saves readable cookies and keeps using browser mode", async () => {
    const browserRequests: string[] = [];
    registerWebViewFetcher(async (request) => {
      browserRequests.push(request.url);
      if (request.url === "https://auto-bot.test/") return { html: '<a href="/inner.html">Inner</a>', ready: true, cookies: "sid=auto1; cf_clearance=auto" };
      return { html: "<p>inner ok</p>", ready: true, cookies: "sid=auto2" };
    });
    const fetchRequests = installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

    const { links, result } = await collectCrawl("https://auto-bot.test/", { maxDepth: 2, userAgent: "TestCrawler/1.0" });

    expect(result.usedBrowserFallback).toBe(true);
    expect(result.statusMessage).toBeUndefined();
    expect(result.processedLinks).toBe(2);
    expect(browserRequests).toEqual(["https://auto-bot.test/", "https://auto-bot.test/inner.html"]);
    expect(fetchRequests.every((call) => call.url === "https://auto-bot.test/")).toBe(true);
    expect(links.some((link) => link.url === "https://auto-bot.test/inner.html")).toBe(true);

    const saved = useAppStore.getState().getClearanceCookieForDomain("https://auto-bot.test/");
    expect(saved?.cookieString).toBe("sid=auto2; cf_clearance=auto");
    expect(saved?.userAgent).toBe("TestCrawler/1.0");
    expect(saved?.notes).toContain("automatically");
  });

  it("saves HttpOnly cookies from the native cookie store so mirror downloads send them", async () => {
    registerWebViewFetcher(async () => ({ html: "<p>ok</p>", ready: true, cookies: "theme=dark; sid=from-page" }));
    registerNativeCookieReader(async (url) =>
      url.startsWith("https://mirror-bot.test/") ? "cf_clearance=http-only-token; __cf_bm=bm1; theme=light" : "",
    );
    installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

    const { result } = await collectCrawl("https://mirror-bot.test/", { maxDepth: 1, userAgent: "TestCrawler/2.0" });

    expect(result.usedBrowserFallback).toBe(true);
    const saved = useAppStore.getState().getClearanceCookieForDomain("https://mirror-bot.test/file.pdf");
    expect(saved?.cookieString).toContain("cf_clearance=http-only-token");
    expect(saved?.cookieString).toContain("__cf_bm=bm1");
    expect(saved?.cookieString).toContain("sid=from-page");
    expect(saved?.cookieString).toContain("theme=dark");
    expect(saved?.cookieString).not.toContain("theme=light");
    expect(saved?.userAgent).toBe("TestCrawler/2.0");
    expect(saved?.notes).toContain("automatically");

    const downloadHeaders = getClearanceHeaders("https://mirror-bot.test/file.pdf");
    expect(downloadHeaders.Cookie).toContain("cf_clearance=http-only-token");
    expect(downloadHeaders["User-Agent"]).toBe("TestCrawler/2.0");
  });

  it("does not save native cookies over a manually saved clearance entry", async () => {
    useAppStore.getState().setClearanceCookie({ domain: "manual-native.test", cookieString: "cf_clearance=manual", userAgent: "ManualUA/2.0" });
    registerWebViewFetcher(async () => ({ html: "<p>ok</p>", ready: true }));
    registerNativeCookieReader(async () => "cf_clearance=native-auto");
    installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

    await collectCrawl("https://manual-native.test/", { maxDepth: 1 });

    const saved = useAppStore.getState().getClearanceCookieForDomain("https://manual-native.test/");
    expect(saved?.cookieString).toBe("cf_clearance=manual");
    expect(saved?.userAgent).toBe("ManualUA/2.0");
  });

  it("handles a 503 challenge page in the hidden browser automatically", async () => {
    const browserRequests: string[] = [];
    registerWebViewFetcher(async (request) => {
      browserRequests.push(request.url);
      return { html: '<a href="/file.pdf">PDF</a>', ready: true };
    });
    const fetchCalls = installFetch((url) => responseFor(url, "<title>Just a moment...</title><body>Checking your browser</body>", 503, "Service Unavailable"));

    const { links, result } = await collectCrawl("https://challenge-503.test/", { maxDepth: 1 });

    expect(fetchCalls).toHaveLength(1);
    expect(browserRequests).toEqual(["https://challenge-503.test/"]);
    expect(result.usedBrowserFallback).toBe(true);
    expect(result.statusMessage).toBeUndefined();
    expect(links.find((link) => link.url === "https://challenge-503.test/file.pdf")?.fileType).toBe("Documents");
  });

  it("does not mistake a normal page with a captcha widget for a bot barrier", async () => {
    const browserRequests: string[] = [];
    registerWebViewFetcher(async (request) => {
      browserRequests.push(request.url);
      return { html: "", ready: false };
    });
    const body = [
      "<html><head><title>Sign in</title>",
      '<script src="https://www.google.com/recaptcha/api.js"></script>',
      '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>',
      "</head><body><h1>Welcome to our documentation portal</h1><p>",
      "This page explains how to sign in and manage your account settings. ".repeat(10),
      '</p><img src="/logo.png"></body></html>',
    ].join("");
    const calls = installFetch((url) => responseFor(url, body));

    const { links, result } = await collectCrawl("https://widget-page.test/", { maxDepth: 1 });

    expect(calls).toHaveLength(1);
    expect(browserRequests).toEqual([]);
    expect(result.usedBrowserFallback).toBe(false);
    expect(result.statusMessage).toBeUndefined();
    expect(links.some((link) => link.url === "https://widget-page.test/logo.png")).toBe(true);
  });

  it("keeps manually saved clearance cookies when the hidden browser captures its own", async () => {
    useAppStore.getState().setClearanceCookie({ domain: "manual-bot.test", cookieString: "cf_clearance=manual", userAgent: "ManualUA/1.0" });
    registerWebViewFetcher(async () => ({ html: "<p>ok</p>", ready: true, cookies: "sid=captured; cf_clearance=auto" }));
    installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

    const { result } = await collectCrawl("https://manual-bot.test/", { maxDepth: 1 });

    expect(result.usedBrowserFallback).toBe(true);
    const saved = useAppStore.getState().getClearanceCookieForDomain("https://manual-bot.test/");
    expect(saved?.cookieString).toBe("cf_clearance=manual");
    expect(saved?.userAgent).toBe("ManualUA/1.0");
  });

  it("reports the protected domain when the automatic browser attempt also fails", async () => {
    registerWebViewFetcher(async () => ({ html: "Checking your browser", ready: false }));
    installFetch((url) => responseFor(url, "Forbidden", 403, "Forbidden"));

    const { links, result } = await collectCrawl("https://blocked-hard.test/", { maxDepth: 2 });

    expect(result.usedBrowserFallback).toBe(false);
    expect(result.statusMessage).toContain("Protected domain (403)");
    expect(result.statusMessage).toContain("cf_clearance");
    expect(links).toHaveLength(0);
  });
});
