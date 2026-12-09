# LessLinked — Agent & Contributor Guide

LessLinked is a zero-bundler Manifest V3 browser extension (Chrome and Firefox) that filters and customizes LinkedIn.

## Quick Commands

- **Verify everything:** `npm run check` (compiles `popup.css`, runs ESLint, runs all unit/contract tests)
- **Tests only:** `npm test` (`node --test`, completes in < 1s)
- **Lint only:** `npm run lint`
- **Format:** `npm run format`
- **Rebuild popup CSS:** `npm run css-build` (or watch with `npm start`)
- **Build Chromium, Firefox, and reviewer-source ZIPs in `dist`:** `npm run pack`
- **Reproduce LinkedIn memory growth:** `npm run memory-test -- --label=<scenario>` (requires signed-in Chrome with CDP enabled)
- **Preview popup without loading extension:** open `src/popup/popup.html` directly in a browser (uses a `localStorage` fallback when `chrome.storage` is absent)

Always run `npm run check` before finishing changes.

## Architecture Map

- `manifest.json` — MV3 manifest (Chrome `service_worker` + Firefox `scripts`, LinkedIn host permissions, content script entry).
- `src/service_worker_common.js` — Seeds `defaults` into `chrome.storage.local` on install/startup.
- `src/service_worker.js` — Chromium/Edge background entry and side-panel action.
- `src/service_worker_firefox.js` — Firefox background entry and sidebar action.
- `src/content/content.js` — Content script entry point; guards duplicate injection and dynamically imports `src/index.js`.
- `src/content/content.css` — Injected page styles (`.lesslinked-hide`, `.lesslinked-dim`, `.lesslinked-wide-mode`, `.lesslinked-toast`).
- `src/index.js` — Orchestrates storage sync, SPA route changes, scoped `MutationObserver` dispatch, and message actions (`unfollow-all`).
- `src/routes.js` — `isAuthorizedPath` helper limiting active filtering to `/`, `/feed/`, `/jobs/`, `/messaging/`.
- `src/constants.js` — LinkedIn CSS selectors, feed/promoted keywords, and `SUPPORTED_LOCALES`.
- `src/utils.js` — Shared DOM helpers (`addFilterClasses`, `findElementsByTextGroups`, `hidePost`, `yieldToMain`, `showToast`, locale loader).
- `src/features/general.js` — Wide-mode layout toggle.
- `src/features/feed.js` — Feed filtering, age filtering, sort-by-recent, hide-whole-feed.
- `src/features/promoted.js` — Semantic + text-node promoted-post detection (always hard-hidden even in gentle mode).
- `src/features/jobs.js` — Job card keyword and promoted-job filtering on `/jobs/`.
- `src/features/misc.js` — Sidebar/header module hiding (ads, news, profile counters, follow suggestions, premium, notifications, Google button) and `unfollowAll`.
- `src/features/message.js` — Bulk "Select all for deletion" menu item on `/messaging/`.
- `src/popup/popup.html`, `src/popup/popup.js`, `src/popup/popup.scss` — Extension popup UI (compiled into `src/popup/popup.css`).
- `src/locales/*.json` — 35 locale files for LinkedIn UI text matching.
- `_locales/*/messages.json` — browser-language translations for the popup, manifest, and content-script messages. Keep all catalogs' keys and placeholders in sync with English.
- `test/` — Node built-in tests (`utils.test.js`, `promoted.test.js`, `routes.test.js`, `performance.test.js`, `contracts.test.js`) and anonymized DOM fixtures (`test/fixtures/linkedin-dom.js`).

## Common Recipes

### 1. Add a new filter toggle
1. Add the key + default value to `defaults` in `src/service_worker_common.js`.
2. Add the key to the matching `*_KEYS` array in `src/index.js`.
3. Add selectors/keywords to `src/constants.js` (and `src/locales/*.json` if locale-dependent).
4. Implement the filter behavior in the relevant `src/features/*.js` module.
5. Add the `<input class="switch" id="your-key">` (or `<select>`) and `data-description` tooltip in `src/popup/popup.html`.
6. Add a unit test (use/extend `test/fixtures/linkedin-dom.js`) and run `npm run check`.

### 2. Fix a broken LinkedIn selector
1. Copy the anonymized element snippet from LinkedIn DevTools into `test/fixtures/linkedin-dom.js` and add a failing test.
2. Update the selector in `src/constants.js` (or matching logic in `src/features/*.js` / `src/locales/*.json`).
3. Run `npm run check`.

### 3. Edit popup UI or styles
1. Edit `src/popup/popup.html`, `src/popup/popup.js`, or `src/popup/popup.scss` (never hand-edit `src/popup/popup.css`).
2. Run `npm run css-build` and open `src/popup/popup.html` in a browser to preview standalone.
3. Run `npm run check` (verifies `popup.css` stays within the 120 KB budget and covers all popup classes).

## Browser verification

For browser-facing bugs, reproduce the failure before editing. Record the browser/version, route, page language, relevant settings, and shortest sequence that shows the problem. Use the reported browser when possible.

Choose the environment that can answer the question:

- **Popup UI:** From the repo root, run `python -m http.server 0 --bind 127.0.0.1 --directory src`. Open `http://127.0.0.1:<printed-port>/popup/popup.html` in a disposable browser profile. With browser tools or manually, click the controls, type the reported input, and reload to check persistence. The preview uses `localStorage`; it does not test extension permissions or `chrome.storage`.
- **Feed or job selector:** On that same local origin, build a DOM element from a minimal, anonymized HTML snippet in the browser console or automation tool. Run the actual selector or matcher against it (for feed matchers, `await import('/features/feed.js')`). Test both a match and a similar non-match. For example, a connection's “Sam commented” header should match; the same words in the post body should not. The Node fixtures mock selector results, so they cannot confirm that a CSS selector matches real markup.
- **Extension runtime:** For injection, permissions, or storage changes reaching an open tab, [load the extension in Chrome or Firefox](./README.md#development--local-installation). Reload the extension and refresh the test tab after edits. Use a user-approved test account if live LinkedIn access is needed. Never test bulk deletion or unfollowing on a personal account.

After the fix, repeat the same steps and negative control, add a regression test, and run `npm run check`. Report the actual result and where you observed it: Node mock, browser fixture, standalone popup, or loaded extension on LinkedIn. If browser or live verification was unavailable, say so. Stop any local server you started.

## Important Gotchas

- **ES2020 parser ceiling:** `.eslintrc` uses ESLint 7 with `ecmaVersion: 2020`. Avoid ES2021+ syntax (`??=`, `||=`, `&&=`, numeric separators like `120_000`, `Object.hasOwn` is fine as a method call).
- **Manifest V3 CSP:** Never add inline `<script>` tags or inline `on*=` event handlers to `src/popup/popup.html`.
- **Single-source CSS:** Always regenerate `src/popup/popup.css` with `npm run css-build`; CI checks `git diff --exit-code src/popup/popup.css`.

## Performance Invariants

1. **MutationObserver scoping (`src/index.js`):** Inspect `MutationRecord`s (`target` and `addedNodes`) to forward only dirty feed posts or job cards; ignore extension-owned nodes (`#lesslinked-toast`, `[data-lesslinked-message-action]`); skip `refreshMisc` when mutations are strictly inside `FEED_SELECTOR`; disconnect on unauthorized routes when `window.navigation` exists; pause while `document.visibilityState === 'hidden'`.
2. **TreeWalker pruning (`src/utils.js`, `src/features/misc.js`):** Include `NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT` so returning `FILTER_REJECT` on the feed element prunes its entire subtree. Batch body-level text searches into one `findElementsByTextGroups` walk and gate feed-sidebar walks to `/` and `/feed/`.
3. **Feed, promoted, and job matching:** Never serialize `post.outerHTML` in hot paths; use `querySelector` for DOM structure and compiled `RegExp` over `textContent` for text. Never call `querySelectorAll('span, p, div, [aria-label]')` with `.textContent` on real DOM posts. Memoize matchers per `config` reference, cache evaluated elements in a `WeakMap`, and short-circuit when no filters apply.
4. **DOM writes & long tasks:** Check `classList.contains` before mutating classes; never iterate live `HTMLCollection`s (`getElementsByTagName`) while mutating DOM; yield every 50ms via `yieldToMain()` on unbounded loops.
5. **Storage & background tabs:** Merge `chrome.storage.onChanged` deltas in memory, defer hidden-tab work until `visibilitychange`, dispatch only modules whose keys changed, pass explicit key lists to `chrome.storage.local.get(...)`, and keep `SUPPORTED_LOCALES` in sync with `src/locales/*.json`.
6. **Popup startup:** Keep Bulma imports selective and compressed (`<= 120 KB`), lazy-init hidden-tab keyword editors and tooltips, parallelize Chrome API calls with `Promise.all`, and animate `transform`/`opacity` only.

## PR & Issue Writing Style

Apply the core principles of [caveman](https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman/SKILL.md) to all PR descriptions, PR comments, and GitHub issues—using plain grammar (do not use caveman persona phrasing, and override the upstream skill's chat-only exemption for PRs/issues):

- **Answer first:** State what changed (or broke) and why in 1–3 sentences or bullets at the top.
- **Kill ceremony and filler:** No greetings, hedging, pleasantries, recaps, closers, or filler (`just`, `really`, `basically`, `simply`, `"This PR implements a comprehensive solution for..."`).
- **Short, concrete words:** Write *"fix"* instead of *"implement a solution for"*. No invented abbreviations. No decorative emoji or redundant summary tables.
- **One idea per sentence:** Active voice, ~20 words max. Clarity beats compression; never drop negations (`not`, `never`, `no`, `only`, `except`).
- **Keep technical payloads verbatim:** Exact file paths, commands, numbers, DOM snippets, error lines, and verification results.

Example:
- Bad: *"Sure! This PR implements a comprehensive solution to address the issue where promoted posts were occasionally causing performance slowdowns on LinkedIn."*
- Good: *"Fix O(N^2) DOM walk in `src/features/promoted.js`. Switch real DOM posts from `querySelectorAll('span, p, div, [aria-label]')` to a text `TreeWalker` + `[aria-label]` pass."*
