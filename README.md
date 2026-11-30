# LessLinked — Feed Filter and Customizer for LinkedIn

<p>
  <img src="assets/lesslinked-icon.svg" alt="LessLinked icon" width="64" height="64" />
</p>

LessLinked cleans and customizes LinkedIn. Filter out clutter, promoted posts, and distractions so you only see the posts and page elements that matter.

> Forked from [LinkOff](https://github.com/njelich/LinkOff) by Noah Jelich (MIT License).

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
- Hide follow recommendations, profile counters, notification count, LinkedIn News, Google sign-in prompt, and LinkedIn Premium upsells
- Gentle mode (dim and collapse matched posts; click to reveal) and Wide mode
- Completely free, open-source, and local-only (no data collection)

### Languages

The popup, tooltips, and extension messages are available in English and Spanish.
They follow your browser's display language; other browser languages use English.
Filters independently use the language of the LinkedIn page, including regional
Spanish such as `es-ES` and `es-MX`. Your saved settings and custom keywords do
not change when you switch languages. The standalone popup preview uses English.

## Development & Local Installation

Install dependencies with `npm install` (or `yarn install`).

- Run all checks (CSS build + ESLint + tests): `npm run check`
- Build popup CSS from SCSS: `npm run css-build` (or watch with `npm start`)
- Run ESLint: `npm run lint`
- Format code with Prettier: `npm run format`
- Run unit tests: `npm test`
- Build local release zip (`LessLinked.zip`): `npm run pack`
- Preview popup standalone: open [src/popup/popup.html](./src/popup/popup.html) directly in a browser (uses `localStorage` fallback outside the extension runtime)

See [AGENTS.md](./AGENTS.md) for the architecture map, step-by-step feature recipes, and performance guardrails.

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
