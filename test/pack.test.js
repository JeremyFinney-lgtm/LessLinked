import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'

const root = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')))

test('store ZIPs isolate browser manifests and reviewer-only build inputs', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lesslinked-pack-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(
    path.join(dir, `LessLinked-${manifest.version}-firefox-latest.zip`),
    'stale'
  )
  execFileSync(process.execPath, [path.join(root, 'scripts', 'pack.mjs'), dir])
  assert.equal(
    fs.existsSync(
      path.join(dir, `LessLinked-${manifest.version}-firefox-latest.zip`)
    ),
    false
  )
  const read = (target) =>
    unzipSync(
      fs.readFileSync(
        path.join(dir, `LessLinked-${manifest.version}-${target}.zip`)
      )
    )
  const chromium = read('chromium')
  const edge = read('edge')
  const firefox = read('firefox')
  const source = read('reviewer-source')
  const c = JSON.parse(strFromU8(chromium['manifest.json']))
  const e = JSON.parse(strFromU8(edge['manifest.json']))
  const f = JSON.parse(strFromU8(firefox['manifest.json']))
  assert.equal(c.name, manifest.name)
  assert.equal(c.browser_specific_settings, undefined)
  assert.deepEqual(c.background, {
    service_worker: manifest.background.service_worker,
    type: 'module',
  })
  assert.deepEqual(c.side_panel, manifest.side_panel)
  assert.ok(c.permissions.includes('sidePanel'))
  assert.equal(c.action.default_popup, undefined)
  assert.equal(e.name, 'LessLinked - Filter for LinkedIn')
  assert.equal(e.browser_specific_settings, undefined)
  assert.deepEqual(e.background, {
    service_worker: manifest.background.service_worker,
    type: 'module',
  })
  assert.equal(f.name, manifest.name)
  assert.deepEqual(f.background, {
    scripts: manifest.background.scripts,
    type: 'module',
  })
  assert.deepEqual(
    f.browser_specific_settings,
    manifest.browser_specific_settings
  )
  assert.equal(f.side_panel, undefined)
  assert.equal(f.permissions.includes('sidePanel'), false)
  assert.equal(f.action.default_popup, undefined)
  assert.deepEqual(f.sidebar_action, {
    default_panel: manifest.side_panel.default_path,
    default_title: 'LessLinked',
    open_at_install: false,
  })
  assert.deepEqual(Object.keys(chromium), Object.keys(edge))
  assert.deepEqual(Object.keys(chromium), Object.keys(firefox))
  for (const name of Object.keys(chromium)) {
    assert.match(
      name,
      /^(?:manifest\.json$|LICENSE$|licenses\/|_locales\/[^/]+\/messages\.json$|src\/.+\.(?:js|css|html|json|svg|png)$)/
    )
    if (name !== 'manifest.json') {
      assert.deepEqual(chromium[name], edge[name], name)
      assert.deepEqual(chromium[name], firefox[name], name)
    }
  }
  for (const name of ['src/lib/tagify.min.js', 'src/popup/popup.css']) {
    assert.ok(chromium[name], name)
    assert.equal(source[name], undefined, name)
  }
  for (const name of [
    'yarn.lock',
    'scripts/pack.mjs',
    'src/popup/popup.scss',
    'package.json',
  ]) {
    assert.ok(source[name], name)
    assert.equal(chromium[name], undefined, name)
  }

  for (const target of ['chromium', 'edge', 'firefox', 'reviewer-source']) {
    const packageDir = path.join(
      dir,
      `LessLinked-${manifest.version}-${target}`
    )
    assert.ok(fs.statSync(packageDir).isDirectory(), target)
    const unpackedManifest = JSON.parse(
      fs.readFileSync(path.join(packageDir, 'manifest.json'), 'utf8')
    )
    assert.equal(unpackedManifest.version, manifest.version, target)
  }
})
