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
const firefoxVersionPattern =
  /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){0,3}$/

if (!firefoxVersionPattern.test(manifest.version)) {
  throw new Error(
    `manifest.version "${manifest.version}" is not a valid Firefox store version`
  )
}

const prefix = `LessLinked-${manifest.version}`
const settingsPage =
  manifest.action.default_popup || manifest.side_panel.default_path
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
  settingsPage,
  'src/popup/popup.css',
  'src/popup/popup.js',
  'src/service_worker_common.js',
  'src/icons/info.svg',
  'LICENSE',
])

const notices = {}
for (const pkg of [
  'bulma',
  'bulma-switch',
  '@creativebulma/bulma-divider',
]) {
  notices[`licenses/${pkg}/LICENSE`] = read(`node_modules/${pkg}/LICENSE`)
}

const orderedEntries = (entries) =>
  Object.fromEntries(
    Object.keys(entries)
      .sort()
      .map((n) => [n, entries[n]])
  )

function writePackageDirectory(target, entries) {
  const directory = path.join(output, `${prefix}-${target}`)
  fs.rmSync(directory, { recursive: true, force: true })
  fs.mkdirSync(directory, { recursive: true })

  for (const [name, contents] of Object.entries(orderedEntries(entries))) {
    const destination = path.join(directory, ...name.split('/'))
    fs.mkdirSync(path.dirname(destination), { recursive: true })
    fs.writeFileSync(destination, contents)
  }

  console.log(
    `${path.basename(directory)}/: ${Object.keys(entries).length} files`
  )
}

function writeZip(target, entries) {
  const ordered = orderedEntries(entries)
  const zip = zipSync(ordered, { level: 9, mtime: new Date(2000, 0, 1) })
  let name = `${prefix}-${target}.zip`
  const destination = path.join(output, name)

  try {
    fs.writeFileSync(destination, zip)
    fs.rmSync(path.join(output, `${prefix}-${target}-latest.zip`), {
      force: true,
    })
  } catch (error) {
    const lockedOnWindows =
      process.platform === 'win32' &&
      ['EACCES', 'EBUSY', 'EPERM', 'UNKNOWN'].includes(error.code) &&
      fs.existsSync(destination)
    if (!lockedOnWindows) throw error

    name = `${prefix}-${target}-latest.zip`
    fs.writeFileSync(path.join(output, name), zip)
    console.warn(
      `Could not replace locked ${path.basename(destination)}; wrote ${name} instead.`
    )
  }

  console.log(
    `${name}: ${Object.keys(ordered).length} files, ${zip.length} bytes`
  )
}

function writePackage(target, entries) {
  writePackageDirectory(target, entries)
  writeZip(target, entries)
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
    delete variant.side_panel
    variant.permissions = variant.permissions.filter(
      (permission) => permission !== 'sidePanel'
    )
    delete variant.action.default_popup
    variant.sidebar_action = {
      default_panel: settingsPage,
      default_title: 'LessLinked',
      open_at_install: false,
    }
  }
  const backgroundFiles =
    target === 'firefox'
      ? manifest.background.scripts
      : [manifest.background.service_worker]
  writePackage(target, {
    ...runtime,
    ...files(backgroundFiles),
    ...notices,
    'manifest.json': strToU8(JSON.stringify(variant, null, 2) + '\n'),
  })
}

const source = {
  ...runtime,
  ...files([
    manifest.background.service_worker,
    ...manifest.background.scripts,
  ]),
}
delete source['src/popup/popup.css']
writePackage('reviewer-source', {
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
