import { getClearanceHeaders } from "@/lib/clearance";
import { findClearanceCookie, normalizeClearanceDomain, useAppStore, type ClearanceCookieEntry } from "@/store/useAppStore";

const entry = (domain: string, cookieString = "cf_clearance=1", userAgent?: string): ClearanceCookieEntry => ({
  id: domain,
  domain,
  cookieString,
  userAgent,
  createdAt: 0,
});

afterEach(() => {
  useAppStore.getState().clearClearanceCookies();
});

describe("normalizeClearanceDomain", () => {
  it.each([
    ["https://www.Example.com/page?x=1", "example.com"],
    ["www.example.com", "example.com"],
    ["sub.example.com", "sub.example.com"],
    ["HTTP://EXAMPLE.COM:8080/path", "example.com"],
    [".example.com", "example.com"],
    ["example.com/", "example.com"],
    [" * ", "*"],
    ["   ", ""],
  ])("turns %j into %j", (input, expected) => {
    expect(normalizeClearanceDomain(input)).toBe(expected);
  });
});

describe("findClearanceCookie", () => {
  const entries = [entry("example.com"), entry("ads.example.com"), entry("*"), entry("other.org")];

  it("prefers an exact match, then the longest parent domain", () => {
    expect(findClearanceCookie(entries, "https://www.example.com/x")?.domain).toBe("example.com");
    expect(findClearanceCookie(entries, "https://ads.example.com/x")?.domain).toBe("ads.example.com");
    expect(findClearanceCookie(entries, "https://deep.ads.example.com/x")?.domain).toBe("ads.example.com");
  });

  it("falls back to the wildcard and does not match look-alike hosts", () => {
    expect(findClearanceCookie(entries, "https://unknown.net/x")?.domain).toBe("*");
    expect(findClearanceCookie([entry("example.com")], "https://notexample.com/x")).toBeUndefined();
    expect(findClearanceCookie(entries, "https://example.com.evil.net/x")?.domain).toBe("*");
    expect(findClearanceCookie([], "https://example.com")).toBeUndefined();
  });
});

describe("clearance cookie store", () => {
  it("saves, replaces and removes an entry and finds it for subdomains", () => {
    useAppStore.getState().setClearanceCookie({ domain: "https://www.Example.com/a", cookieString: "cf_clearance=one", userAgent: "UA/1" });
    let stored = useAppStore.getState().clearanceCookies;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ domain: "example.com", cookieString: "cf_clearance=one", userAgent: "UA/1" });
    const firstId = stored[0].id;

    useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=two" });
    stored = useAppStore.getState().clearanceCookies;
    expect(stored).toHaveLength(1);
    expect(stored[0].cookieString).toBe("cf_clearance=two");
    expect(stored[0].id).toBe(firstId);

    expect(useAppStore.getState().getClearanceCookieForDomain("https://sub.example.com/x")?.cookieString).toBe("cf_clearance=two");

    useAppStore.getState().removeClearanceCookie(firstId);
    expect(useAppStore.getState().clearanceCookies).toHaveLength(0);
    expect(useAppStore.getState().getClearanceCookieForDomain("https://sub.example.com/x")).toBeUndefined();
  });

  it("keeps a wildcard entry for sites without a specific entry", () => {
    useAppStore.getState().setClearanceCookie({ domain: "*", cookieString: "sid=global" });
    expect(useAppStore.getState().getClearanceCookieForDomain("https://any-site.test/page")?.cookieString).toBe("sid=global");

    useAppStore.getState().setClearanceCookie({ domain: "any-site.test", cookieString: "sid=site" });
    expect(useAppStore.getState().getClearanceCookieForDomain("https://any-site.test/page")?.cookieString).toBe("sid=site");
    expect(useAppStore.getState().getClearanceCookieForDomain("https://other.test/page")?.cookieString).toBe("sid=global");
  });
});

describe("getClearanceHeaders", () => {
  it("returns cookie and matching user agent headers for matching URLs", () => {
    useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=abc; __cf_bm=1", userAgent: "Mozilla/5.0 Test" });
    expect(getClearanceHeaders("https://www.example.com/file.pdf")).toEqual({
      Cookie: "cf_clearance=abc; __cf_bm=1",
      "User-Agent": "Mozilla/5.0 Test",
    });
    expect(getClearanceHeaders("https://other.net/x")).toEqual({});
  });

  it("returns only the cookie when no user agent was saved", () => {
    useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=abc" });
    expect(getClearanceHeaders("https://example.com/")).toEqual({ Cookie: "cf_clearance=abc" });
  });
});
