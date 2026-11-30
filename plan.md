# Plan

## Packaging

- Add explicit Chrome Web Store ZIP exclusions for `.agents/`, `skills-lock.json`,
  `test/`, development configuration, and other non-runtime files.
- Add a deterministic packaging command and verify the archive contains only
  extension runtime assets.

## Publication readiness

- Create and maintain `CHROMEWEBSTORE.md` with the Store listing, version history,
  permission justifications, privacy/data-use disclosures, and review notes.
- Confirm or provide the privacy-policy URL, publisher contact details, Store
  screenshots, and current promotional assets before submission.

## Making a Microsoft Edge Version

Because Microsoft Edge is Chromium-based and natively supports Chrome Manifest V3
(`chrome.*` APIs, `background.service_worker`, Popover API, CSS Anchor Positioning,
and `interestfor` in Edge 149+), **almost no runtime code changes are needed**.

### 1. Test Locally Right Now

1. Open `edge://extensions`.
2. Toggle **Developer mode** on (left sidebar).
3. Click **Load unpacked** and select the repository root folder.
4. Open or refresh LinkedIn and verify the popup, hover tooltips, and filters.

### 2. Clean Per-Browser Build Packaging (Recommended Before Store Submission)

- [manifest.json](./manifest.json) currently contains Firefox-only keys
  (`browser_specific_settings` and `background.scripts`) alongside
  `background.service_worker`.
- Edge ignores those locally with non-fatal warnings, **but** Partner Center
  (and Chrome Web Store) automated validation can warn or reject Firefox-specific
  keys in MV3 packages.
- Add a small build/package script that produces two store-ready ZIPs from the
  same source tree:
  - **Edge / Chrome ZIP**: strip `browser_specific_settings` and
    `background.scripts` (keeping `background.service_worker` + `type: "module"`).
  - **Firefox ZIP**: keep `browser_specific_settings` and `background.scripts`
    (optionally omitting `background.service_worker`).

### 3. Microsoft Edge Add-ons (Partner Center) Publishing Checklist

- **Developer account**: Register on Microsoft Partner Center (Edge Add-ons
  registration is free).
- **Store artwork**:
  - `128×128` PNG extension icon (already have [icon128.png](./src/icons/icon128.png)).
  - `300×300` PNG store logo (Edge Partner Center requires this; can be rendered
    directly from [lesslinked-icon.svg](./assets/lesslinked-icon.svg)).
  - At least 1 screenshot (`1280×800` or `640×400` PNG/JPEG) showing **LessLinked**
    (replace the legacy LinkOff screenshots in [assets/](./assets)).
  - Optional promotional tiles: `440×280` (small) and `1400×560` (large).
- **Compliance & metadata**:
  - Publish a live **Privacy Policy** URL stating that settings are stored locally
    via `chrome.storage.local` and zero personal data is collected or transmitted.
  - Provide plain-English **permission justifications** for `storage` and
    `https://www.linkedin.com/*` / `https://linkedin.com/*`.
  - Keep **LessLinked** as the primary name and `"for LinkedIn"` as a descriptive
    compatibility qualifier to avoid trademark issues.
- **Edge-specific QA**:
  - Confirm `#host-permission-banner` stays hidden on Edge (Chromium grants
    declared `host_permissions` at install time).
  - Test with Edge Tracking Prevention set to **Balanced** and **Strict** to
    confirm nothing interferes with LinkedIn filtering or popup controls.
