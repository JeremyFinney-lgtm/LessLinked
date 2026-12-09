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
- Preview the shared settings UI standalone: open [src/popup/popup.html](./src/popup/popup.html) directly in a browser (uses `localStorage` fallback outside the extension runtime). Chrome and Edge load it in the right side panel; Firefox release builds use a persistent sidebar.

Edit `src/popup/popup.scss`, never `src/popup/popup.css` directly. Run `npm run check` before opening a PR.

### Store builds (including Mozilla source review)

From the repository root or the extracted reviewer-source ZIP, use Node.js 22.17+ or 24 LTS and Yarn Classic 1.22.22 on Windows, macOS, or Linux:

1. `corepack yarn@1.22.22 install --frozen-lockfile` (or `yarn install --frozen-lockfile` with that Yarn version).
2. `npm run pack`. This compiles the shared settings UI and packages Chromium/Edge side-panel manifests plus a persistent Firefox sidebar manifest. It also validates the numeric manifest version before writing any store package. No credentials or signing keys are needed.
3. The command creates a ZIP and an unpacked `dist/LessLinked-<version>-<target>/` folder for `chromium`, `edge`, `firefox`, and `reviewer-source`. Use the unpacked folder for local testing. Use `dist/LessLinked-<version>-chromium.zip` for Chrome, `dist/LessLinked-<version>-edge.zip` for Edge (sets manifest `name` to `"LessLinked - Filter for LinkedIn"`), and `dist/LessLinked-<version>-firefox.zip` for Firefox. Attach `dist/LessLinked-<version>-reviewer-source.zip` **only** at Mozilla's source-code prompt; it is not an installable extension.

On Windows, if an open browser locks an existing ZIP, the pack command reports the lock and writes `dist/LessLinked-<version>-<target>-latest.zip` instead. Use that latest ZIP without changing the versioned unpacked folder.

The root manifest is the unpacked Chromium/Edge manifest and opens the settings UI in the side panel. Test extracted store builds before submitting. The old unversioned root ZIP is not a store build.

### Load the extension locally

**Firefox**

- Run `npm run pack`
- Open `about:debugging#/runtime/this-firefox`
- Click **Load Temporary Add-on…**
- Select `dist/LessLinked-<version>-firefox/manifest.json`
- Grant site access for `linkedin.com` if prompted
- Click the LessLinked toolbar button to open the sidebar. Click it again to close the sidebar; the sidebar stays open when you click LinkedIn.

**Microsoft Edge**

Test the generated Edge manifest rather than the root Chromium manifest:

1. Run `npm run check`, then `npm run pack`.
2. Open `edge://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `dist/LessLinked-<version>-edge/`.
5. Open LinkedIn in a signed-in Edge profile.
6. Click the LessLinked toolbar icon to open the right side panel, then grant access if prompted.
7. Test `/`, `/feed/`, `/jobs/`, and `/messaging/`; reload the extension, then refresh LinkedIn after code changes.

For quick source changes, select the repository root instead of the extracted Edge build. Run `npm run check` before testing; run `npm run pack` again before testing the package-specific `name` and manifest variant.

**Chromium (Chrome, Brave, Vivaldi, Opera)**

- Open `chrome://extensions`
- Enable **Developer mode**
- Click **Load unpacked** and select `dist/LessLinked-<version>-chromium/` after running `npm run pack`

### Commit message format

We use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `perf:`, `docs:`, `test:`).

## PR & Issue Writing Style

Keep PRs and issues terse and high-signal, following the core principles of [caveman](https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman/SKILL.md) in plain grammar (no caveman persona phrasing):

- **Lead with the point:** State what changed or broke and why in 1–3 sentences or bullets.
- **Cut fluff:** No greetings, hedging, filler (`just`, `really`, `basically`, `simply`), recaps, closers, decorative emoji, or bloated tables.
- **Keep sentences tight:** Short, concrete words; active voice; ~20 words max; never drop negations (`not`, `never`, `no`, `only`).
- **Keep technical facts verbatim:** Exact commands, file paths, numbers, DOM snippets, error lines, and test results.
