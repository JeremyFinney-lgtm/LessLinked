---
name: memory-leak-test
description: >
  Reproduce and compare LinkedIn memory growth in real Chrome. Use when asked to
  test RAM, heap, retained DOM nodes, event listeners, infinite scrolling,
  Load more, CDP, uBlock conflicts, or LessLinked memory regressions.
---

# LessLinked Memory Leak Test

Use `scripts/memory-repro.mjs`. It controls real Chrome through CDP and writes
repeatable CSV, summary, and heap-snapshot results.

Do not use the VS Code browser or Computer Use for this test.
Run it with Node 22 or newer so the built-in `fetch` and `WebSocket` APIs exist.

## Mandatory setup

1. Use a dedicated, signed-in Chrome profile. Do not copy the default profile.
2. Install only the extensions required for the scenario.
3. Record Chrome version, LinkedIn URL, viewport, and LessLinked/uBlock settings.
4. Close other Chrome processes.
5. Disable `chrome://flags/#memory-saver` or document it as enabled.

Launch Chrome from PowerShell:

```powershell
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$profile = "$env:LOCALAPPDATA\LessLinkedMemoryProfile"
& $chrome `
  --remote-debugging-port=9222 `
  --remote-allow-origins=* `
  --user-data-dir="$profile" `
  'https://www.linkedin.com/feed/foryou/'
```

First prepare this profile without `--remote-debugging-port` if LinkedIn is not
signed in. Install and configure LessLinked before closing Chrome for the test.

## Controlled pair

Keep every condition equal except the intended variable.

Run LessLinked disabled first:

```powershell
npm run memory-test -- `
  --label=lesslinked-off-ublock-off `
  --cycles=15 `
  --extension-id=cdjjbfpgooafdbdekpempdbinbndnenc
```

Close and relaunch Chrome. Run LessLinked enabled:

```powershell
npm run memory-test -- `
  --label=lesslinked-on-ublock-off `
  --cycles=15 `
  --extension-id=cdjjbfpgooafdbdekpempdbinbndnenc
```

Add `ublock-on` to the labels when uBlock remains enabled. Keep `Dim instead of
hide`, filters, viewport, account, and uBlock state unchanged unless that is the
single variable under test.

## What the script does

Each run:

1. Connects to the signed-in `/feed/` CDP target.
2. Logs baseline Chrome RSS, private bytes, JS heap, nodes, and listeners.
3. Sends 34 wheel events per cycle, then waits for a visible exact-text
   `Load more` button.
4. Clicks that semantic button, waits 3 seconds, and requests garbage collection
   when the CDP protocol supports it.
5. Repeats for the configured cycle count.
6. Saves `metrics.csv`, `summary.json`, and final heap snapshots under
   `.memory-tests/`.

The script records unsupported CDP commands explicitly. Do not treat a skipped
GC or snapshot as a successful collection.

## Result rules

- Compare deltas, not only final totals.
- Use private bytes for closest Task Manager comparison.
- Treat RSS as physical resident memory summed across Chrome processes.
- Expect LinkedIn's infinite feed to grow in nodes, listeners, heap, and memory.
- Call a LessLinked leak only when the same sequence, account, viewport, feed,
  and third-party extension state grows materially more with LessLinked enabled.
- Repeat inconclusive pairs at least once.

## Heap-snapshot review

Open each `*.heapsnapshot` in Chrome DevTools Memory.

1. Search for `Detached`.
2. Search for `chrome-extension://`.
3. Search for `cdjjbfpgooafdbdekpempdbinbndnenc` or the tested extension ID.
4. Trace retaining paths back to LessLinked code.
5. Compare snapshot counts with the control run.

Page heap or node growth points to content-script/DOM retention. Active service
worker heap growth points to background retention. Document when the service
worker target was unavailable.

## Validation after a fix

Run the identical command and scenario after the fix. Require:

- Same cycle count, scrolling parameters, viewport, and extension states.
- No private-memory or heap growth attributable to LessLinked after control.
- No extension-owned retainers in the final page snapshot.
- `npm run check` after repository changes.
