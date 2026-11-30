# LessLinked Repository Guidelines

See [AGENTS.md](../AGENTS.md) for the complete architecture map, feature recipes, and gotchas.

LessLinked is a Manifest V3 browser extension (Chrome and Firefox) that filters and customizes LinkedIn.

## Commands

- Run all checks (CSS build + lint + tests): `npm run check`
- Build popup CSS: `npm run css-build` (compiles `src/popup/popup.scss` to compressed `src/popup/popup.css`)
- Lint: `npm run lint` (ESLint 7 with `ecmaVersion: 2020` and Prettier)
- Format: `npm run format`
- Tests: `npm test` (Node built-in test runner `node --test`)
- Package release zip: `npm run pack`

Always run `npm run check` before finishing changes.

## Performance Invariants

These guardrails prevent regressions on LinkedIn's infinite-scroll DOM and in popup startup latency:

1. **MutationObserver scoping (`src/index.js`):**
   - Inspect `MutationRecord`s (`target` and `addedNodes`) to forward only dirty feed posts or job cards to incremental refreshes. Do not discard mutations and run full-page scans on every animation frame.
   - Ignore extension-owned nodes (`#lesslinked-toast`, `[data-lesslinked-message-action]`) in mutation handlers.
   - Skip `refreshMisc` when mutations occur strictly inside the feed container (`FEED_SELECTOR`).
   - Disconnect the DOM observer on unauthorized LinkedIn routes when `window.navigation` is available, and pause observers while `document.visibilityState === 'hidden'`.
2. **TreeWalker subtree pruning (`src/utils.js`, `src/features/misc.js`):**
   - When skipping a container (such as `FEED_SELECTOR`), pass `NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT` so returning `NodeFilter.FILTER_REJECT` on the container element actually prunes its subtree. Returning `FILTER_REJECT` on a text node does not prune its parent.
   - Batch body-level text searches into a single `findElementsByTextGroups` traversal and gate feed-sidebar walks to `/` and `/feed/`.
3. **Feed, promoted, and job matching (`src/features/feed.js`, `src/features/promoted.js`, `src/features/jobs.js`):**
   - Never serialize `post.outerHTML` in content-script hot paths; use direct `post.querySelector(...)` checks for DOM attributes/elements and a single compiled `RegExp` over `post.textContent` for text rules.
   - Never run `post.querySelectorAll('span, p, div, [aria-label]')` with `.textContent` on real DOM posts (causes O(N^2) text extraction on nested wrappers); walk leaf text nodes with a `TreeWalker` and check `[aria-label]` separately.
   - Memoize compiled matchers per `config` object reference, cache evaluated posts/jobs in a `WeakMap`, and short-circuit immediately when no filters apply.
   - Never recompute `post.textContent` on every frame across already-evaluated posts.
4. **DOM writes and long tasks (`src/utils.js`, `src/features/feed.js`, `src/features/message.js`):**
   - Check `classList.contains` before calling `classList.add` / `classList.remove` so repeated passes do not force style invalidation.
   - Never iterate over live `HTMLCollection`s (`getElementsByTagName`) while mutating the DOM; snapshot with `Array.from(container.querySelectorAll(...))`.
   - Break up synchronous loops over unbounded DOM lists (full-feed re-evaluation, bulk message selection) with a 50ms `performance.now()` budget and `yieldToMain()` (`scheduler.yield()` with `setTimeout(0)` fallback).
5. **Storage and background tabs (`src/index.js`, `src/service_worker.js`):**
   - Merge `chrome.storage.onChanged` deltas into in-memory config instead of re-reading storage; defer DOM updates in hidden tabs until `visibilitychange` restores visibility.
   - Dispatch only the feature modules whose relevant config keys changed.
   - Pass explicit key arrays to `chrome.storage.local.get(...)` instead of `get(null)`.
   - Keep `SUPPORTED_LOCALES` in `src/constants.js` in sync with `src/locales/*.json` to avoid 404 fallback fetches.
6. **Popup payload and startup (`src/popup/`):**
   - Keep `src/popup/popup.scss` importing only required Bulma partials with trimmed Sass color/breakpoint maps and compiled via `--style=compressed` (must pass the `popup.css` byte budget in `test/performance.test.js`).
   - Lazy-initialize hidden-tab widgets (Tagify, per-tab tooltips) and use delegated tooltip listeners + `DocumentFragment` insertion rather than eager per-element listeners across all tabs.
   - Run independent Chrome API calls (`chrome.permissions.contains`, `chrome.storage.local.get`) in parallel with `Promise.all`.
   - Animate compositor-only properties (`transform`, `opacity`) rather than layout properties (`margin-left`, `right`, `transition: all`).

## PR & Issue Writing Style

Apply the core principles of [caveman](https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman/SKILL.md) to PRs and issues in plain grammar (override the upstream skill's chat-only exemption; no caveman persona phrasing):

- Lead with what changed/broke and why in 1–3 bullets.
- Cut greetings, hedging, filler (`just`, `really`, `basically`, `simply`), recaps, closers, decorative emoji, and redundant tables.
- Use short, concrete words, active voice, and one idea per sentence (~20 words max). Never drop negations (`not`, `never`, `no`, `only`).
- Keep commands, file paths, numbers, DOM snippets, and error lines verbatim.
