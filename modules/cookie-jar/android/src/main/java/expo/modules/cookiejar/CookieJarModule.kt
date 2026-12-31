package expo.modules.cookiejar

import android.webkit.CookieManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CookieJarModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CookieJar")

    AsyncFunction("getCookieHeader") { url: String ->
      val manager = CookieManager.getInstance()
      manager.setAcceptCookie(true)
      manager.getCookie(url) ?: ""
    }
  }
}
