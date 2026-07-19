# MacroPilot

A private, offline-first nutrition, macro-tracking, and weight-trend coaching Progressive Web App.
Pure HTML/CSS/vanilla JavaScript — no framework, no build step, no server, no account, no telemetry.
All data lives in your browser's IndexedDB on your device.

## Folder structure

```
Macro/
├── index.html            App shell, navigation, script loading
├── manifest.json         PWA manifest (installable on iPhone/Android/desktop)
├── service-worker.js     Offline cache (versioned, cache-first app shell)
├── README.md             This file
├── css/
│   └── app.css           Design system (CSS variables, light/dark, safe areas)
├── js/
│   ├── db.js             IndexedDB layer: versioned migrations, soft-delete trash,
│   │                     full JSON export/import with validation
│   ├── starter-foods.js  ~70 verified per-100 g reference foods (USDA-based)
│   ├── calc.js           Units, Mifflin-St Jeor, macro strategies, EWMA weight
│   │                     trend, adaptive coaching engine, MET exercise estimates
│   ├── parser.js         Natural-language food parser ("6 oz grilled chicken…")
│   ├── charts.js         Accessible SVG charts (line, bars, rings) with tooltips
│   ├── app.js            App core: state, router, sheets/toasts, data operations,
│   │                     Open Food Facts (optional, user-triggered only)
│   ├── sync.js           Optional encrypted cloud backup: AES-256-GCM on-device,
│   │                     stored via GitHub Contents API in a private repo you own
│   ├── vendor/
│   │   └── zxing.min.js  ZXing barcode scanner (Apache-2.0, @zxing/library 0.21.3,
│   │                     vendored from jsdelivr) — camera scanning on iOS Safari
│   ├── views.js          Today, Diary, Add (search/portion/quick add/NL/voice/
│   │                     barcode/label form), food & recipe editors
│   ├── views2.js         Onboarding, Progress (charts/body/insights/coach),
│   │                     More (settings/backup/CSV/diagnostics), planner, demo data
│   └── boot.js           Startup
└── icons/                PNG app icons (192, 512, 180 apple-touch)
```

## Deploy to GitHub Pages

1. Create a new GitHub repository (e.g. `macropilot`). Keep it **private** if you prefer,
   but note GitHub Pages on a free account requires a **public** repo — the app itself
   contains no personal data; your data never leaves your phone.
2. Upload every file in this folder (keep the folder structure).
   From this folder: `git init && git add -A && git commit -m "MacroPilot"` then push.
3. In the repo: **Settings → Pages → Source: Deploy from a branch → main / (root) → Save**.
4. After a minute your app is live at `https://<username>.github.io/macropilot/`.
5. When you update files later, bump `CACHE_VERSION` in `service-worker.js` and the
   `?v=` query string in `index.html` so installed apps pick up the new version.

Any other static host (Netlify, Cloudflare Pages, a folder on your own server) works
identically — HTTPS is required for service workers and camera access (GitHub Pages
provides it automatically).

## Install on iPhone ("Add to Home Screen")

1. Open the deployed URL in **Safari** on your iPhone (must be Safari for install).
2. Tap the **Share** button (square with an up arrow).
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Launch MacroPilot from the home-screen icon. It runs full-screen with safe-area
   support and works offline after the first load.
5. Recommended: open **More → Diagnostics** and tap **request** next to
   "Storage persistent", and export a **backup** (More → Backup) every week or two —
   iOS can evict website data from apps that go unused for a long time.

## Security & privacy model (honest summary)

- **No network by default.** The only outbound request the app can ever make is an
  Open Food Facts search/barcode lookup, which happens only when you tap it and can
  be disabled entirely in Settings. No analytics, ads, or telemetry of any kind.
- **Data at rest** is stored by the browser (IndexedDB) inside your device's
  app sandbox, protected by your device passcode/Face ID and iOS's file-level
  encryption. Anyone who can unlock your phone can open the app — use a device
  passcode.
- **Backups are plain JSON** so you own your data with no lock-in; store exported
  files somewhere you trust (they are not encrypted).
- **No accounts** means no passwords to leak and no server to breach.

## AI photo analysis (optional)

**Add → 📸 Photo** estimates calories, protein, carbs, and fat from a meal photo
using Anthropic's Claude vision API with **your own API key** (set up under
More → AI photo analysis; get a key at platform.claude.com). Photos are
downscaled on-device and sent only when you tap Analyze. Cost comes from your
key: roughly 1–4¢/photo on Claude Opus 4.8 (default, most accurate) or well
under 1¢ on Claude Haiku 4.5. Every result is an editable estimate you confirm
before saving — entries are labeled "AI photo estimate" with a confidence level,
because photo estimates are ballparks, not measurements. Without a key, the
photo button still lets you attach photos to the diary and log foods manually.

## Barcode scanning

Camera scanning works everywhere: browsers with the native Barcode Detection API
(Chrome/Edge/Android) use it; iOS Safari falls back to the bundled open-source
ZXing scanner (`js/vendor/zxing.min.js`). Decoding runs entirely on-device.
Manual barcode entry and Open Food Facts lookup remain available as well.

## Encrypted cloud backup (optional)

**More → Cloud backup (GitHub)** backs up all app data to a *private* GitHub repo
you own — encrypted on-device first (AES-256-GCM, key derived from your passphrase
with PBKDF2-SHA256 × 310k), so GitHub only ever stores ciphertext.

Setup (once, ~2 minutes — the in-app sheet walks you through it):
1. Create a **private** repo, e.g. `macropilot-data`.
2. Create a **fine-grained personal access token** scoped to *only that repo* with
   *Contents: Read and write* permission (github.com → Settings → Developer
   settings → Fine-grained tokens).
3. In the app enter your username, repo name, token, and an encryption passphrase,
   then "Save settings & back up now". Enable automatic daily backup if you like.

To restore (new phone, cleared browser): install the app, open the same sheet,
enter the same details + passphrase → "Restore from cloud".

**If you lose the passphrase the backup is unrecoverable — that is the point.**
The token and passphrase are stored only in the app's local database on your device.
