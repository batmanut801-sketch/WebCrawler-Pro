import type { CrawlSession, UserAgentBackup, UserAgentCategory, UserAgentProfile } from "@/store/types";

export const presetAgents: UserAgentProfile[] = [
  { id: "agent-chrome", name: "Chrome 131 Windows 11 x64", value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-chrome-macos", name: "Chrome 131 macOS Sonoma / Sequoia", value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-safari", name: "Safari 18.1 macOS Sequoia", value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-firefox-windows", name: "Firefox 133 Windows 11", value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-firefox-macos", name: "Firefox 133 macOS", value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-edge", name: "Microsoft Edge 131 Windows 11", value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-opera", name: "Opera 114 Windows 11", value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 OPR/114.0.0.0", category: "desktop", isPreset: true, addedVia: "preset" },
  { id: "agent-safari-iphone", name: "iPhone 16 Pro Safari", value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", category: "mobile", isPreset: true, addedVia: "preset" },
  { id: "agent-chrome-pixel", name: "Google Pixel 9 Pro Chrome", value: "Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro Build/AP3A.241005.015) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36", category: "mobile", isPreset: true, addedVia: "preset" },
  { id: "agent-samsung", name: "Samsung Internet 26 Galaxy S24 Ultra", value: "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/128.0.0.0 Mobile Safari/537.36", category: "mobile", isPreset: true, addedVia: "preset" },
  { id: "agent-safari-ipad", name: "iPad Pro 13-inch Safari", value: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", category: "mobile", isPreset: true, addedVia: "preset" },
  { id: "agent-firefox-android", name: "Mobile Firefox Android 15", value: "Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0", category: "mobile", isPreset: true, addedVia: "preset" },
  { id: "agent-google", name: "Googlebot Desktop", value: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-google-smartphone", name: "Googlebot Smartphone", value: "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-bing", name: "Bingbot", value: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-duckduckbot", name: "DuckDuckBot", value: "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-yandexbot", name: "YandexBot", value: "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-baiduspider", name: "Baiduspider", value: "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-applebot", name: "Applebot", value: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1)", category: "search", isPreset: true, addedVia: "preset" },
  { id: "agent-gptbot", name: "OpenAI GPTBot", value: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)", category: "ai", isPreset: true, addedVia: "preset" },
  { id: "agent-claudebot", name: "Anthropic ClaudeBot", value: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", category: "ai", isPreset: true, addedVia: "preset" },
  { id: "agent-perplexitybot", name: "PerplexityBot", value: "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", category: "ai", isPreset: true, addedVia: "preset" },
  { id: "agent-ccbot", name: "Common Crawl", value: "CCBot/2.0 (https://commoncrawl.org/faq/)", category: "ai", isPreset: true, addedVia: "preset" },
  { id: "agent-bytespider", name: "Bytespider (ByteDance)", value: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36; compatible; Bytespider; spider-feedback@bytedance.com", category: "ai", isPreset: true, addedVia: "preset" },
  { id: "agent-twitterbot", name: "Twitterbot / X", value: "Twitterbot/1.0", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-facebook", name: "FacebookExternalHit / Meta", value: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-linkedin", name: "LinkedInBot", value: "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-discord", name: "Discordbot", value: "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-telegram", name: "TelegramBot", value: "TelegramBot (like TwitterBot)", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-whatsapp", name: "WhatsApp", value: "WhatsApp/2.24.1.6 A", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-pinterest", name: "Pinterestbot", value: "Pinterest/0.2 (+http://www.pinterest.com/bot.html)", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-slackbot", name: "Slackbot", value: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", category: "social", isPreset: true, addedVia: "preset" },
  { id: "agent-curl", name: "cURL 8.7.1", value: "curl/8.7.1", category: "dev", isPreset: true, addedVia: "preset" },
  { id: "agent-wget", name: "Wget 1.24.5", value: "Wget/1.24.5", category: "dev", isPreset: true, addedVia: "preset" },
  { id: "agent-python-requests", name: "Python Requests 2.32.3", value: "python-requests/2.32.3", category: "dev", isPreset: true, addedVia: "preset" },
  { id: "agent-scrapy", name: "Scrapy 2.11", value: "Scrapy/2.11.2 (+https://scrapy.org)", category: "dev", isPreset: true, addedVia: "preset" },
  { id: "agent-postman", name: "PostmanRuntime 7.39", value: "PostmanRuntime/7.39.0", category: "dev", isPreset: true, addedVia: "preset" },
];

export const userAgentCategories: UserAgentCategory[] = ["desktop", "mobile", "search", "ai", "social", "dev", "custom"];

export const defaultSessions: CrawlSession[] = [];

export const defaultBackups: UserAgentBackup[] = [];
