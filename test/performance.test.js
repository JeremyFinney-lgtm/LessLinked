/* global globalThis */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { SUPPORTED_LOCALES } from '../src/constants.js'
import doJobs, { refreshJobs } from '../src/features/jobs.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const POPUP_CSS_MAX_BYTES = 120000
const JS_ONLY_POPUP_CLASSES = new Set(['content-tab', 'menu-item'])

test('popup.css stays compressed within the size budget and defines all popup classes', () => {
  const cssPath = path.join(repoRoot, 'src', 'popup', 'popup.css')
  const htmlPath = path.join(repoRoot, 'src', 'popup', 'popup.html')
  const jsPath = path.join(repoRoot, 'src', 'popup', 'popup.js')

  const css = fs.readFileSync(cssPath, 'utf8')
  const cssBytes = fs.statSync(cssPath).size
  assert.ok(
    cssBytes <= POPUP_CSS_MAX_BYTES,
    `popup.css is ${cssBytes} bytes (budget: <= ${POPUP_CSS_MAX_BYTES} bytes). Keep Bulma imports selective and compiled with --style=compressed.`
  )

  const html = fs.readFileSync(htmlPath, 'utf8')
  const js = fs.readFileSync(jsPath, 'utf8')

  const htmlClasses = Array.from(html.matchAll(/class="([^"]+)"/g)).flatMap(
    (match) => match[1].split(/\s+/)
  )
  const jsClasses = Array.from(
    js.matchAll(/classList\.(?:add|remove|toggle)\(([^)]+)\)/g)
  ).flatMap((match) =>
    Array.from(match[1].matchAll(/'([^']+)'/g)).map((m) => m[1])
  )

  const usedClasses = new Set([...htmlClasses, ...jsClasses].filter(Boolean))
  const missing = Array.from(usedClasses)
    .filter((cls) => !JS_ONLY_POPUP_CLASSES.has(cls))
    .filter((cls) => !css.includes(`.${cls}`))

  assert.deepEqual(missing, [])
})

test('SUPPORTED_LOCALES matches the JSON files in src/locales', () => {
  const localesDir = path.join(repoRoot, 'src', 'locales')
  const diskLocales = fs
    .readdirSync(localesDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .sort()

  assert.deepEqual(Array.from(SUPPORTED_LOCALES).sort(), diskLocales)
})

test('refreshJobs skips DOM queries when no job keywords or promoted-job filter are enabled', () => {
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window

  let queryCount = 0
  globalThis.window = { location: { pathname: '/jobs/search/' } }
  globalThis.document = {
    querySelectorAll: () => {
      queryCount++
      return []
    },
  }

  try {
    doJobs(() => false, true, 'hide', {
      'main-toggle': true,
      'job-keywords': '',
      'hide-promoted-jobs': false,
    })
    refreshJobs()
    assert.equal(queryCount, 0)
  } finally {
    globalThis.document = originalDocument
    globalThis.window = originalWindow
  }
})
