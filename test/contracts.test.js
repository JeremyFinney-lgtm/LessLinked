import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { getFeedMatchers, matchesFeedPost } from '../src/features/feed.js'
import { isPromotedPost } from '../src/features/promoted.js'
import { LINKEDIN_FIXTURES } from './fixtures/linkedin-dom.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const readRepoFile = (...segments) =>
  fs.readFileSync(path.join(repoRoot, ...segments), 'utf8')

test('every popup setting control has a default in service_worker.js and a dispatch key in index.js', () => {
  const popupHtml = readRepoFile('src', 'popup', 'popup.html')
  const serviceWorker = readRepoFile('src', 'service_worker.js')
  const indexSource = readRepoFile('src', 'index.js')

  const controlIds = Array.from(
    popupHtml.matchAll(/<(?:input[^>]+type="checkbox"|select)[^>]*>/g)
  ).flatMap((match) =>
    Array.from(match[0].matchAll(/\bid="([^"]+)"/g)).map((id) => id[1])
  )
  const allSettingKeys = [...controlIds, 'feed-keywords', 'job-keywords']

  const defaultsBlock = serviceWorker.match(/const defaults = \{([\s\S]*?)\n\}/)
  assert.ok(defaultsBlock, 'defaults object should exist in src/service_worker.js')
  const defaultKeys = new Set(
    Array.from(defaultsBlock[1].matchAll(/'([^']+)':/g)).map((m) => m[1])
  )

  const indexKeyArrays = Array.from(
    indexSource.matchAll(
      /const (?:SHARED|GENERAL|FEED|JOBS|MISC)_KEYS = \[([\s\S]*?)\]/g
    )
  )
  const dispatchedKeys = new Set(
    indexKeyArrays.flatMap((block) =>
      Array.from(block[1].matchAll(/'([^']+)'/g)).map((m) => m[1])
    )
  )

  const missingDefaults = allSettingKeys.filter((key) => !defaultKeys.has(key))
  const missingDispatch = allSettingKeys.filter(
    (key) => !dispatchedKeys.has(key)
  )

  assert.deepEqual(
    missingDefaults,
    [],
    `Popup settings missing from service_worker.js defaults: ${missingDefaults.join(', ')}`
  )
  assert.deepEqual(
    missingDispatch,
    [],
    `Popup settings missing from index.js *_KEYS dispatch arrays: ${missingDispatch.join(', ')}`
  )
})

test('manifest.json uses MV3 and every referenced file exists on disk', () => {
  const manifest = JSON.parse(readRepoFile('manifest.json'))
  assert.equal(manifest.manifest_version, 3)

  const referencedPaths = [
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    manifest.action?.default_popup,
    manifest.background?.service_worker,
    ...(manifest.background?.scripts || []),
    ...(manifest.content_scripts || []).flatMap((cs) => [
      ...(cs.js || []),
      ...(cs.css || []),
    ]),
  ].filter(Boolean)

  const missingFiles = referencedPaths.filter(
    (relPath) => !fs.existsSync(path.join(repoRoot, relPath))
  )

  assert.deepEqual(
    missingFiles,
    [],
    `Files referenced in manifest.json do not exist: ${missingFiles.join(', ')}`
  )
})

test('popup.html obeys MV3 CSP (no inline scripts or inline event handlers)', () => {
  const popupHtml = readRepoFile('src', 'popup', 'popup.html')

  const scripts = Array.from(
    popupHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)
  )
  for (const [, attrs, body] of scripts) {
    assert.ok(
      /\bsrc\s*=/.test(attrs),
      `Inline <script> without src attribute is disallowed by MV3 CSP: <script${attrs}>`
    )
    assert.equal(
      body.trim(),
      '',
      'External <script> tag in popup.html must not contain inline code'
    )
  }

  const inlineHandlers = popupHtml.match(/\son[a-z]+\s*=/gi) || []
  assert.deepEqual(
    inlineHandlers,
    [],
    `Inline event handlers violate MV3 CSP: ${inlineHandlers.join(', ')}`
  )
})

test('anonymized LinkedIn DOM fixtures match feed and promoted filters as expected', () => {
  assert.equal(isPromotedPost(LINKEDIN_FIXTURES.ordinaryPost()), false)
  assert.equal(isPromotedPost(LINKEDIN_FIXTURES.promotedPostSemantic()), true)
  assert.equal(isPromotedPost(LINKEDIN_FIXTURES.promotedPostLabel()), true)

  const companyImageMatchers = getFeedMatchers({
    'hide-by-age': 'week',
    'hide-by-companies': true,
    'hide-images': true,
  })
  assert.equal(
    matchesFeedPost(LINKEDIN_FIXTURES.ordinaryPost(), companyImageMatchers),
    false
  )
  assert.equal(
    matchesFeedPost(LINKEDIN_FIXTURES.companyImagePost(), companyImageMatchers),
    true
  )

  const socialMatchers = getFeedMatchers({
    'hide-by-age': 'disabled',
    'hide-liked': true,
  })
  assert.equal(
    matchesFeedPost(LINKEDIN_FIXTURES.likedRepost(), socialMatchers),
    true
  )
})
