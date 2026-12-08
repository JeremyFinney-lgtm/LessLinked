# Contributing to LessLinked

See [AGENTS.md](./AGENTS.md) for the architecture map, feature recipes, and performance invariants.

## Development & Local Installation

Install dependencies with `npm install` (or `yarn install`).

- Run all checks (CSS build + ESLint + tests): `npm run check`
- Build popup CSS from SCSS: `npm run css-build` (or watch with `npm start`)
- Run ESLint: `npm run lint`
- Format code with Prettier: `npm run format`
- Run unit tests: `npm test`
- Build store packages in `dist`: `npm run pack`
- Preview popup standalone: open [src/popup/popup.html](./src/popup/popup.html) directly in a browser (uses `localStorage` fallback outside the extension runtime)

Edit `src/popup/popup.scss`, never `src/popup/popup.css` directly. Run `npm run check` before opening a PR.

### Store builds (including Mozilla source review)

From the repository root or the extracted reviewer-source ZIP, use Node.js 22.17+ or 24 LTS and Yarn Classic 1.22.22 on Windows, macOS, or Linux:

1. `corepack yarn@1.22.22 install --frozen-lockfile` (or `yarn install --frozen-lockfile` with that Yarn version).
2. `npm run pack`. This copies the locked upstream Tagify distribution unchanged, compiles the popup SCSS, and packages the same runtime files for both browser engines. No credentials or signing keys are needed.
3. Use `dist/LessLinked-<version>-chromium.zip` for Chrome, `dist/LessLinked-<version>-edge.zip` for Edge (sets manifest `name` to `"LessLinked - Filter for LinkedIn"`), and `dist/LessLinked-<version>-firefox.zip` for Firefox. Attach `dist/LessLinked-<version>-reviewer-source.zip` **only** at Mozilla's source-code prompt; it is not an installable extension.

The root manifest remains suitable for unpacked development. Test extracted store builds before submitting. The old unversioned root ZIP is not a store build.

### Load the extension locally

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

We use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `perf:`, `docs:`, `test:`).

## PR & Issue Writing Style

Keep PRs and issues terse and high-signal, following the core principles of [caveman](https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman/SKILL.md) in plain grammar (no caveman persona phrasing):

- **Lead with the point:** State what changed or broke and why in 1–3 sentences or bullets.
- **Cut fluff:** No greetings, hedging, filler (`just`, `really`, `basically`, `simply`), recaps, closers, decorative emoji, or bloated tables.
- **Keep sentences tight:** Short, concrete words; active voice; ~20 words max; never drop negations (`not`, `never`, `no`, `only`).
- **Keep technical facts verbatim:** Exact commands, file paths, numbers, DOM snippets, error lines, and test results.
