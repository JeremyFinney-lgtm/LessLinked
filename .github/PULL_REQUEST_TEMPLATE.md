<!--
Writing style (principles from https://github.com/JuliusBrussee/caveman/blob/main/skills/caveman/SKILL.md, plain grammar):
- Answer first: state what changed and why in 1-3 terse bullets.
- Cut ceremony, filler, recaps, decorative emoji, and redundant tables.
- Short sentences (<=20 words), active voice, never drop negations.
- Keep commands, file paths, numbers, and error lines verbatim.
-->

## Summary

<!-- What changed and why (1-3 terse bullets, plain grammar, no fluff). -->

## Verification

- [ ] `npm run check` passes (CSS build + ESLint + tests)
- [ ] If `src/popup/popup.scss` changed, ran `npm run css-build` and committed `src/popup/popup.css`

## Performance Checklist

- [ ] No full-DOM scans (`TreeWalker`, broad `querySelectorAll`) added on every `MutationObserver` frame without mutation/route scoping
- [ ] No `outerHTML` serialization, `innerText` reads, or live `HTMLCollection` mutation loops added in hot paths
- [ ] Repeated DOM class/attribute updates are no-ops when state is unchanged
- [ ] Unbounded loops over feed posts, job cards, or messages yield via `yieldToMain()` on a 50ms budget
- [ ] Popup changes keep `popup.css` within the size budget and avoid eager initialization for hidden tabs
