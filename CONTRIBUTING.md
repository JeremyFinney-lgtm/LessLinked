# Contributing to LessLinked

See [AGENTS.md](./AGENTS.md) for the architecture map, feature recipes, and performance invariants.

## Local Workflow

1. Install dependencies: `npm install`
2. Edit code (edit `src/popup/popup.scss`, never `src/popup/popup.css` directly)
3. Verify everything before opening a PR: `npm run check`
4. Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `perf:`, `docs:`, `test:`)

## PR & Issue Writing Style

Keep PRs and issues terse and high-signal, following the core principles of [caveman](https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman/SKILL.md) in plain grammar (no caveman persona phrasing):

- **Lead with the point:** State what changed or broke and why in 1–3 sentences or bullets.
- **Cut fluff:** No greetings, hedging, filler (`just`, `really`, `basically`, `simply`), recaps, closers, decorative emoji, or bloated tables.
- **Keep sentences tight:** Short, concrete words; active voice; ~20 words max; never drop negations (`not`, `never`, `no`, `only`).
- **Keep technical facts verbatim:** Exact commands, file paths, numbers, DOM snippets, error lines, and test results.
