import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { ClearanceCookiesModal } from "@/components/ClearanceCookiesModal";
import { useAppStore } from "@/store/useAppStore";

jest.mock("expo-clipboard", () => ({
  getStringAsync: jest.fn(async () => ""),
  setStringAsync: jest.fn(async () => true),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockedClipboard = Clipboard as jest.Mocked<typeof Clipboard>;

const fakeResponse = (status: number, body: string, statusText = "") => ({
  ok: status >= 200 && status < 300,
  status,
  statusText,
  text: async () => body,
});

const renderModal = (initialDomain = "") => render(<ClearanceCookiesModal initialDomain={initialDomain} onClose={() => {}} visible />);

beforeEach(() => {
  useAppStore.getState().clearClearanceCookies();
  mockedClipboard.getStringAsync.mockResolvedValue("");
});

afterEach(() => {
  jest.restoreAllMocks();
  useAppStore.getState().clearClearanceCookies();
});

describe("ClearanceCookiesModal form", () => {
  it("pre-fills the domain and loads saved cookies for that domain", () => {
    useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=old; __cf_bm=1", userAgent: "UA/1" });
    const { getByLabelText, getByText } = renderModal("https://www.example.com/page");

    expect(getByLabelText("Cookie domain").props.value).toBe("example.com");
    expect(getByLabelText("Cookie string").props.value).toBe("cf_clearance=old; __cf_bm=1");
    expect(getByLabelText("Matching user agent").props.value).toBe("UA/1");
    expect(getByText("Saved cookies (1)")).toBeTruthy();
  });

  it("rejects an empty or malformed cookie string", () => {
    const { getByLabelText, getByText, queryByText } = renderModal("example.com");

    fireEvent.press(getByText("Save"));
    expect(getByText("Enter cookies as name=value pairs, e.g. cf_clearance=abc; __cf_bm=xyz.")).toBeTruthy();

    fireEvent.changeText(getByLabelText("Cookie string"), "not-a-cookie");
    fireEvent.press(getByText("Save"));
    expect(getByText("Enter cookies as name=value pairs, e.g. cf_clearance=abc; __cf_bm=xyz.")).toBeTruthy();
    expect(queryByText("Clearance cookies saved for example.com")).toBeNull();
    expect(useAppStore.getState().clearanceCookies).toHaveLength(0);
  });

  it("saves valid cookies and matching user agent", () => {
    const { getByLabelText, getByText } = renderModal("https://www.example.com/");
    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc; __cf_bm=xyz");
    fireEvent.changeText(getByLabelText("Matching user agent"), "Mozilla/5.0 Test");
    fireEvent.press(getByText("Save"));

    const stored = useAppStore.getState().clearanceCookies;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ domain: "example.com", cookieString: "cf_clearance=abc; __cf_bm=xyz", userAgent: "Mozilla/5.0 Test" });
    expect(getByText("Saved cookies (1)")).toBeTruthy();
  });

  it("pastes cookies and a user agent from the clipboard", async () => {
    mockedClipboard.getStringAsync.mockResolvedValueOnce("Cookie: cf_clearance=pasted; sid=1").mockResolvedValueOnce("User-Agent: Mozilla/5.0 Pasted");
    const { getByLabelText, getByText } = renderModal("example.com");

    fireEvent.press(getByText("Paste from Clipboard"));
    await waitFor(() => expect(getByLabelText("Cookie string").props.value).toBe("cf_clearance=pasted; sid=1"));

    fireEvent.press(getByText("+ User-Agent"));
    await waitFor(() => expect(getByLabelText("Matching user agent").props.value).toBe("Mozilla/5.0 Pasted"));

    fireEvent.press(getByText("Save"));
    expect(useAppStore.getState().clearanceCookies[0]?.cookieString).toBe("cf_clearance=pasted; sid=1");
  });

  it("adds cookie name chips without duplicating names", () => {
    const { getByLabelText, getByText } = renderModal("example.com");

    fireEvent.press(getByText("+ cf_clearance"));
    expect(getByLabelText("Cookie string").props.value).toBe("cf_clearance=");
    fireEvent.press(getByText("+ __cf_bm"));
    expect(getByLabelText("Cookie string").props.value).toBe("cf_clearance=; __cf_bm=");
    fireEvent.press(getByText("+ cf_clearance"));
    expect(getByLabelText("Cookie string").props.value).toBe("cf_clearance=; __cf_bm=");
  });

  it("edits and deletes a saved entry", () => {
    useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=one" });
    useAppStore.getState().setClearanceCookie({ domain: "other.org", cookieString: "cf_clearance=two" });
    const { getByLabelText, getByText } = renderModal("example.com");

    fireEvent.press(getByLabelText("Edit cookies for other.org"));
    expect(getByLabelText("Cookie domain").props.value).toBe("other.org");
    expect(getByLabelText("Cookie string").props.value).toBe("cf_clearance=two");

    fireEvent.press(getByLabelText("Delete cookies for example.com"));
    expect(useAppStore.getState().clearanceCookies.map((item) => item.domain)).toEqual(["other.org"]);
    expect(getByText("Saved cookies (1)")).toBeTruthy();
  });

  it("clears all saved entries after confirmation", () => {
    useAppStore.getState().setClearanceCookie({ domain: "example.com", cookieString: "cf_clearance=one" });
    const { getByText } = renderModal("example.com");

    fireEvent.press(getByText("Clear all"));
    expect(getByText("Remove all saved clearance cookies?")).toBeTruthy();
    fireEvent.press(getByText("Remove all"));
    expect(useAppStore.getState().clearanceCookies).toHaveLength(0);
  });
});

describe("ClearanceCookiesModal connection test", () => {
  it("reports success when the site accepts the cookies", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(fakeResponse(200, "<html><body>Welcome</body></html>") as unknown as Response);
    const { getByLabelText, getByText, findByText } = renderModal("https://www.example.com/");

    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc; __cf_bm=xyz");
    fireEvent.changeText(getByLabelText("Matching user agent"), "Mozilla/5.0 Test");
    fireEvent.press(getByText("Test Connection"));

    expect(await findByText("200 OK - example.com accepted the cookies.")).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://example.com/");
    expect((init?.headers as Record<string, string>).Cookie).toBe("cf_clearance=abc; __cf_bm=xyz");
    expect((init?.headers as Record<string, string>)["User-Agent"]).toBe("Mozilla/5.0 Test");
  });

  it("reports a 403 rejection or challenge page", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(fakeResponse(403, "<title>Just a moment...</title>") as unknown as Response);
    const { getByLabelText, getByText, findByText } = renderModal("example.com");

    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc");
    fireEvent.press(getByText("Test Connection"));

    expect(await findByText(/403 Forbidden - example.com rejected the cookies or still shows a challenge/)).toBeTruthy();
  });

  it("reports a surprising status without the block wording", async () => {
    jest.spyOn(globalThis, "fetch").mockResolvedValue(fakeResponse(500, "error", "Server Error") as unknown as Response);
    const { getByLabelText, getByText, findByText } = renderModal("example.com");

    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc");
    fireEvent.press(getByText("Test Connection"));

    expect(await findByText("example.com responded 500 Server Error")).toBeTruthy();
  });

  it("reports a network failure and explains the timeout case", async () => {
    jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const { getByLabelText, getByText, findByText } = renderModal("example.com");

    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc");
    fireEvent.press(getByText("Test Connection"));

    expect(await findByText(/Could not reach the site\./)).toBeTruthy();
  });

  it("requires a real domain when testing a wildcard entry", () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch");
    const { getByLabelText, getByText, findByText } = renderModal("");

    fireEvent.changeText(getByLabelText("Cookie domain"), "*");
    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc");
    fireEvent.press(getByText("Test Connection"));

    expect(findByText("Enter a specific domain to test the connection.")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("uses the initial domain when testing a wildcard entry with a known target", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue(fakeResponse(200, "<html>ok</html>") as unknown as Response);
    const { getByLabelText, getByText, findByText } = renderModal("https://www.example.com/page");

    fireEvent.changeText(getByLabelText("Cookie domain"), "*");
    fireEvent.changeText(getByLabelText("Cookie string"), "cf_clearance=abc");
    fireEvent.press(getByText("Test Connection"));

    expect(await findByText("200 OK - example.com accepted the cookies.")).toBeTruthy();
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    expect(fetchSpy.mock.calls[0][0]).toBe("https://example.com/");
  });
});
