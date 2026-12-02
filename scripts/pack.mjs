/* eslint-env node */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { strToU8, zipSync } from 'fflate'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = process.argv[2] || path.join(root, 'dist')
const read = (name) => {
  const file = path.join(root, name)
  return name.endsWith('.png')
    ? fs.readFileSync(file)
    : strToU8(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'))
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')))
const prefix = `LessLinked-${manifest.version}`
const files = (names) => Object.fromEntries(names.map((n) => [n, read(n)]))
const matches = (pattern) =>
  fs.globSync(pattern, { cwd: root }).map((n) => n.split(path.sep).join('/'))

// Take the runtime entry points from the manifest, not from a recursive repo ZIP.
const runtime = files([
  ...Object.values(manifest.icons),
  ...manifest.content_scripts.flatMap(({ js, css }) => [...js, ...css]),
  ...manifest.web_accessible_resources.flatMap(({ resources }) =>
    resources.flatMap(matches)
  ),
  ...matches('_locales/*/messages.json'),
  manifest.background.service_worker,
  ...manifest.background.scripts,
  manifest.action.default_popup,
  'src/popup/popup.css',
  'src/popup/popup.js',
  'src/icons/info.svg',
  'src/lib/tagify.min.js',
  'LICENSE',
])

const notices = {}
for (const pkg of [
  '@yaireo/tagify',
  'bulma',
  'bulma-switch',
  '@creativebulma/bulma-divider',
]) {
  notices[`licenses/${pkg}/LICENSE`] = read(`node_modules/${pkg}/LICENSE`)
}

function writeZip(target, entries) {
  const ordered = Object.fromEntries(
    Object.keys(entries)
      .sort()
      .map((n) => [n, entries[n]])
  )
  const zip = zipSync(ordered, { level: 9, mtime: new Date(2000, 0, 1) })
  const name = `${prefix}-${target}.zip`
  fs.writeFileSync(path.join(output, name), zip)
  console.log(
    `${name}: ${Object.keys(ordered).length} files, ${zip.length} bytes`
  )
}

fs.mkdirSync(output, { recursive: true })
for (const target of ['chromium', 'edge', 'firefox']) {
  const variant = structuredClone(manifest)
  if (target === 'chromium' || target === 'edge') {
    delete variant.browser_specific_settings
    delete variant.background.scripts
    if (target === 'edge') {
      variant.name = 'LessLinked - Filter for LinkedIn'
    }
  } else {
    delete variant.background.service_worker
  }
  writeZip(target, {
    ...runtime,
    ...notices,
    'manifest.json': strToU8(JSON.stringify(variant, null, 2) + '\n'),
  })
}

const source = { ...runtime }
delete source['src/popup/popup.css']
delete source['src/lib/tagify.min.js']
writeZip('reviewer-source', {
  ...source,
  ...files([
    'manifest.json',
    'src/popup/popup.scss',
    'package.json',
    'yarn.lock',
    'scripts/pack.mjs',
    'README.md',
  ]),
})
