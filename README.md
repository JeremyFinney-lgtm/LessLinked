# LessLinked — Feed Filter and Customizer for LinkedIn

<p>
  <img src="assets/lesslinked-icon.svg" alt="LessLinked icon" width="64" height="64" />
</p>

LessLinked cleans and customizes LinkedIn. Filter out clutter, promoted posts, and distractions so you only see the posts and page elements that matter.

> Forked from [LinkOff](https://github.com/njelich/LinkOff) by Noah Jelich (MIT License).

## Install

- [Chrome Web Store](https://chromewebstore.google.com/detail/lesslinked-feed-filter-an/cdjjbfpgooafdbdekpempdbinbndnenc)
- [Firefox Add-ons](https://addons.mozilla.org/addon/lesslinked-filter-linkedin/)

## Features

- Option to hide the whole feed
- Post filtering by content (polls, videos, images, carousels, links, promoted, shared)
- Hide posts by companies or specific people
- Filter feed posts and jobs by custom keywords. By default, keywords ignore case and search the whole post or job card. For feed posts, enable **Match case**, **Search post text only**, or both.
- Hide posts shown due to interactions (suggestions, likes, reactions, comments, followed by connections)
- The comment and follow filters check the activity header, not comments in the thread or the author's “Following” badge.
- Hide older posts (older than an hour, day, week, month, or year)
- Select messages for mass deletion (clean your inbox)
- Bulk unfollow on the LinkedIn Following page
- Hide advertisements (banners and sidebar)
- Puzzle games are hidden by default in the feed's right sidebar, even in gentle mode. Turn off **Misc → Hide LinkedIn Games** to bring them back without changing LinkedIn News.
- Hide follow recommendations, profile counters, notification count, LinkedIn News, Google sign-in prompt, and LinkedIn Premium upsells
- Gentle mode (dim and collapse matched posts; click to reveal) and Wide mode
- Completely free, open-source, and local-only (no data collection)

### Languages

The popup, tooltips, and extension messages support English, Spanish, Brazilian
Portuguese, French, Hindi, German, and Indonesian. They follow your browser's
display language and fall back to English.

Feed, job, and sidebar filters use the **LinkedIn page language** independently.
For example, you can use the popup in German while filtering a Brazilian
Portuguese feed. Switching languages does not change your settings or custom
keywords. The standalone popup preview uses English.

## Development & Local Installation

Install dependencies with `npm install` (or `yarn install`).

- Run all checks (CSS build + ESLint + tests): `npm run check`
- Build popup CSS from SCSS: `npm run css-build` (or watch with `npm start`)
- Run ESLint: `npm run lint`
- Format code with Prettier: `npm run format`
- Run unit tests: `npm test`
- Build store packages in `dist`: `npm run pack` (see below)
- Preview popup standalone: open [src/popup/popup.html](./src/popup/popup.html) directly in a browser (uses `localStorage` fallback outside the extension runtime)

See [AGENTS.md](./AGENTS.md) for the architecture map, step-by-step feature recipes, and performance guardrails.

### Store builds (including Mozilla source review)

From the repository root or the extracted reviewer-source ZIP, use Node.js 22.17+ or 24 LTS and Yarn Classic 1.22.22 on Windows, macOS, or Linux:

1. `corepack yarn@1.22.22 install --frozen-lockfile` (or `yarn install --frozen-lockfile` with that Yarn version).
2. `npm run pack`. This copies the locked upstream Tagify distribution unchanged, compiles the popup SCSS, and packages the same runtime files for both browser engines. No credentials or signing keys are needed.
3. Use `dist/LessLinked-<version>-chromium.zip` for Chrome, `dist/LessLinked-<version>-edge.zip` for Edge (sets manifest `name` to `"LessLinked - Filter for LinkedIn"`), and `dist/LessLinked-<version>-firefox.zip` for Firefox. Attach `dist/LessLinked-<version>-reviewer-source.zip` **only** at Mozilla's source-code prompt; it is not an installable extension.

The root manifest remains suitable for unpacked development. Test extracted store builds before submitting. The old unversioned root ZIP is not a store build.

To install the extension locally for testing:

**Firefox**

- Open `about:debugging#/runtime/this-firefox`
- Click **Load Temporary Add-on…**
- Select [manifest.json](./manifest.json) in the repository root
- Grant site access for `linkedin.com` if prompted (or via the banner inside the LessLinked popup)

**Chromium (Chrome, Edge, Brave, Vivaldi, Opera)**

- Open `chrome://extensions`
- Enable **Developer mode**
- Click **Load unpacked** and select the repository root folder

### Commit message format

We use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/).
