import ExpoModulesCore
import WebKit

public class CookieJarModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CookieJar")

    AsyncFunction("getCookieHeader") { (url: String) async -> String in
      guard let target = URL(string: url), let host = target.host?.lowercased(), !host.isEmpty else {
        return ""
      }
      var cookies: [HTTPCookie] = HTTPCookieStorage.shared.cookies(for: target) ?? []
      let stored: [HTTPCookie] = await withCheckedContinuation { continuation in
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { allCookies in
          continuation.resume(returning: allCookies)
        }
      }
      cookies.append(contentsOf: stored.filter { Self.matches(host: host, domain: $0.domain) })
      return Self.header(from: cookies)
    }
  }

  private static func matches(host: String, domain: String) -> Bool {
    let normalized = domain.trimmingCharacters(in: CharacterSet(charactersIn: ".")).lowercased()
    return !normalized.isEmpty && (host == normalized || host.hasSuffix("." + normalized))
  }

  private static func header(from cookies: [HTTPCookie]) -> String {
    var values: [String: String] = [:]
    for cookie in cookies where !cookie.name.isEmpty && !cookie.value.isEmpty {
      values[cookie.name] = cookie.value
    }
    return values.map { "\($0.key)=\($0.value)" }.joined(separator: "; ")
  }
}
