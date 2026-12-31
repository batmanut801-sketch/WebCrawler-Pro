import { fireEvent, render, waitFor, within } from "@testing-library/react-native";
import CrawlerScreen from "@/app/(tabs)/index";
import { registerNativeCookieReader } from "@/lib/nativeCookies";
import { registerWebViewFetcher } from "@/lib/webviewFetch";
import { useStorageStatus } from "@/store/storage";
import { useAppStore } from "@/store/useAppStore";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

jest.mock("expo-clipboard", () => ({
  getStringAsync: jest.fn(async () => ""),
  setStringAsync: jest.fn(async () => true),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// The hidden browser view is native only; tests register a fake fetcher instead.
jest.mock("@/components/WebViewFetcher", () => ({
  WebViewFetcher: () => null,
}));

// The WebView native module is not present in Jest; modals are closed in this test.
jest.mock("react-native-webview", () => ({
  WebView: () => null,
}));

const originalFetch = globalThis.fetch;

const fakeResponse = (url: string, body: string, status: number, statusText: string) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText,
    url,
    headers: { get: (name: string) => (name.toLowerCase() === "content-type" ? "text/html" : null) },
    text: async () => body,
  }) as unknown as Response;

beforeEach(() => {
  useStorageStatus.setState({ phase: "ready" });
  useAppStore.getState().clearSessions();
  useAppStore.getState().clearClearanceCookies();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  registerWebViewFetcher(null);
  registerNativeCookieReader(null);
  useAppStore.getState().clearSessions();
  useAppStore.getState().clearClearanceCookies();
});

describe("Crawler screen automatic clearance", () => {
  it("shows Browser Mode, marks the domain active and lists the saved HttpOnly cookies in the clearance dialog", async () => {
    registerWebViewFetcher(async (request) => ({
      html: '<a href="/file.pdf">PDF</a>',
      ready: true,
      cookies: "theme=dark",
    }));
    registerNativeCookieReader(async (url) => (url.startsWith("https://ui-bot.test/") ? "cf_clearance=http-only-ui; __cf_bm=bm-ui" : ""));
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => fakeResponse(String(input), "Forbidden", 403, "Forbidden")) as unknown as typeof fetch;

    const { getByLabelText, getByText, findByText } = render(<CrawlerScreen />);

    fireEvent.changeText(getByLabelText("Target URL"), "https://ui-bot.test/");
    fireEvent.press(getByText("Start Crawl"));

    expect(await findByText("Browser Mode indexed a snapshot because the site blocked a direct request.")).toBeTruthy();
    expect(getByText("Completed (Browser Mode)")).toBeTruthy();
    expect(getByText("Completed in Browser Mode")).toBeTruthy();
    expect(getByText("Active")).toBeTruthy();

    fireEvent.press(getByLabelText("Clearance Cookies"));

    expect(await findByText("Saved cookies (1)")).toBeTruthy();
    const entry = getByLabelText("Edit cookies for ui-bot.test");
    expect(within(entry).getByText("ui-bot.test")).toBeTruthy();
    expect(within(entry).getByText(/cf_clearance=http-only-ui/)).toBeTruthy();
    expect(within(entry).getByText(/__cf_bm=bm-ui/)).toBeTruthy();
    expect(within(entry).getByText(/custom User-Agent/)).toBeTruthy();
    await waitFor(() => expect(getByLabelText("Cookie string").props.value).toContain("cf_clearance=http-only-ui"));
  });
});
