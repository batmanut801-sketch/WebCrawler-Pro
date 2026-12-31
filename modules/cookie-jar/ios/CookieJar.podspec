Pod::Spec.new do |s|
  s.name           = 'CookieJar'
  s.version        = '1.0.0'
  s.summary        = 'Reads HttpOnly cookies from the WebView cookie store'
  s.description    = 'Returns the Cookie header for a URL, including HttpOnly cookies stored by the hidden WebView.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
