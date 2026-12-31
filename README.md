# Webcrawler Pro

Webcrawler Pro is an Expo (React Native) app that finds every link, image and file on a website and saves what you need for offline use.

## Features

- **File Extractor**: crawl a site up to 10 levels deep and index images, documents, audio, video, code and page links.
- **Website Mirror**: save pages and assets in the same folder structure as the original site.
- **Offline Reader**: read saved pages with a reader mode, themes, font size controls and a page tree.
- **Deep file parser**: follow references inside XML sitemaps, RSS/Atom feeds, JSON, JavaScript files and M3U playlists.
- **Ad & tracker shield**: block known ad, tracker and pop-up domains, with custom rules and exception rules.
- **Bot barriers**: a hidden browser view passes JavaScript challenges automatically, saves its cookies (including HttpOnly cookies such as `cf_clearance` from the native cookie store) so mirror downloads and later requests reuse the cleared session, and keeps using browser mode for that site. Manual clearance cookies (`cf_clearance`, `__cf_bm`), custom headers, session cookies and browser identities still work when a site needs an interactive check.
- **Filters**: seed-domain lock, keywords, manual exclusions, image ratio and minimum image size.
- **Tools**: bookmarks (import/export Chrome, Safari and Firefox files), manual link entry, link inspector, JSON/CSV export and a download manager.
- **Local data**: crawl history, settings and bookmarks stay on the device.

## Run locally

1. Install dependencies:

   ```bash
   bun install
   ```

2. Start the app:

   ```bash
   npx expo start
   ```

3. Run the checks:

   ```bash
   npx tsc --noEmit
   bun run lint
   bun run test
   ```

An unsigned iOS IPA build runs from the GitHub Actions workflow in `.github/workflows/build.yml`.
