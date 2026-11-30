# Locales

Visible LinkedIn section titles LessLinked matches against to hide UI, instead of
brittle HTML selectors. The extension finds an element by its text content (see
`findElementsByTextContent` in `../utils.js`) and hides one of its ancestors.

## Files

One JSON file per language, named by the **base language code** (`en.json`,
`fr.json`, …). `getLocaleTranslations()` reads `<html lang="...">` and loads the matching file — falling back
to `en.json`. A few names use LinkedIn's legacy codes (`in` Indonesian, `iw`
Hebrew) since that's what the `lang` attribute uses.

## Structure

For sidebar filters, each key matches a popup checkbox `id`; its value is an **array of substrings**
of that section's on-screen title. An element matches if its text contains any
entry in the array (matched with `includes()`), so a section can have several
possible titles:

```json
{
  "hide-news": ["LinkedIn News"],
  "hide-premium": {
    "top": ["Retry Premium for", "Try Premium for"],
    "sidebar": ["Retry Premium for", "Try Premium for"]
  },
  "common": { "sidebar": "Sidebar" }
}
```

- `hide-premium` is nested because it has two targets (`top` nav prompt,
  `sidebar` card).
- `common` is not a hideable section: it holds reusable language strings that
  help locate elements — e.g. `common.sidebar` is the **aria-label** of the
  sidebar region, used to scope a search to that container (kept as a plain
  string since it's a selector, not a match list).
- An empty array (`[]`) means that language isn't translated yet.

English and Spanish have populated page dictionaries. Spanish also supplies
feed activity phrases, relative time units, promoted post/job labels, and
explicit Unfollow button label prefixes. Only add an Unfollow prefix if it
identifies an action to **stop** following, never a generic Follow button.
English defaults for those matchers remain in the feature code.

These are LinkedIn page labels, not extension UI translations. The latter live
in the native [English](../../_locales/en/messages.json) and
[Spanish](../../_locales/es/messages.json) message catalogs and are selected
by the browser. The two languages can differ.
