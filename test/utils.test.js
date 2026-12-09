/* global globalThis */

import assert from 'node:assert/strict'
import test from 'node:test'

import {
  FILTER_CLASSES,
  addFilterClasses,
  createBlockedReasonActionRegistry,
  findElementsByTextGroups,
  getDisabledFilterValue,
  getFilterClass,
  getAncestorAtIndex,
  getLocaleTranslations,
  hidePost,
  hideParentBySelector,
  parseKeywords,
  removeKeywordFromList,
  removeHideClasses,
  showParentBySelector,
} from '../src/utils.js'
import {
  getFeedMatchers,
  getFeedMatchReasons,
  matchesFeedPost,
} from '../src/features/feed.js'
import { refreshMisc, unfollowAll } from '../src/features/misc.js'
import { FEED_RAIL_SELECTOR, GAMES_MODULE_SELECTOR } from '../src/constants.js'

test('walks to an existing ancestor', () => {
  const root = {}
  const child = { parentElement: root }

  assert.equal(getAncestorAtIndex(child, 1), root)
})

test('returns null after a detached ancestor', () => {
  const child = { parentElement: null }

  assert.equal(getAncestorAtIndex(child, 1), null)
  assert.equal(getAncestorAtIndex(child, 2), null)
})

test('ignores a detached element while changing hide classes', () => {
  assert.doesNotThrow(() => removeHideClasses(null))
})

test('maps filter modes to namespaced CSS classes', () => {
  assert.equal(getFilterClass('hide'), FILTER_CLASSES.hide)
  assert.equal(getFilterClass('dim'), FILTER_CLASSES.dim)
})

test('never applies a filter class to the page root', () => {
  const originalDocument = globalThis.document
  const classes = new Set([FILTER_CLASSES.hide])
  const root = {
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
  }

  globalThis.document = { body: {}, documentElement: root }

  try {
    addFilterClasses(root, 'hide')
    assert.equal(classes.has(FILTER_CLASSES.hide), false)
  } finally {
    globalThis.document = originalDocument
  }
})

test('parent helpers tolerate an element removed before mutation', () => {
  const detached = { innerHTML: '', parentElement: null }
  const originalDocument = globalThis.document

  globalThis.document = {
    querySelectorAll: () => [detached],
  }

  try {
    assert.doesNotThrow(() => hideParentBySelector('iframe', 'hide'))
    assert.doesNotThrow(() => showParentBySelector('iframe'))
  } finally {
    globalThis.document = originalDocument
  }
})

test('hiding a post preserves an existing onclick property', () => {
  const classes = new Set()
  const listeners = new Map()
  const existingOnclick = () => {}
  const post = {
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
    },
    dataset: {},
    onclick: existingOnclick,
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: (name) => listeners.delete(name),
  }

  hidePost(post, 'hide')

  assert.equal(post.onclick, existingOnclick)
  assert.equal(classes.has(FILTER_CLASSES.hide), true)
  assert.equal(listeners.has('click'), true)
})

test('parseKeywords trims Tagify comma-space lists and tolerates missing values', () => {
  assert.deepEqual(parseKeywords('alpha, beta , , gamma'), [
    'alpha',
    'beta',
    'gamma',
  ])
  assert.deepEqual(parseKeywords(''), [])
  assert.deepEqual(parseKeywords(undefined), [])
})

test('blocked-post reasons include every setting and matched keyword', () => {
  const matchers = getFeedMatchers({
    'feed-keywords': 'Hiring, C++',
    'hide-by-age': 'disabled',
    'hide-liked': true,
    'hide-videos': true,
  })
  const post = {
    textContent: 'Sam likes this. We are Hiring C++ developers.',
    querySelector: (selector) =>
      selector.includes('[data-view-name*="video"') ? {} : null,
  }

  assert.deepEqual(getFeedMatchReasons(post, matchers), [
    { key: 'hide-videos', keywords: [] },
    { key: 'feed-keywords', keywords: ['Hiring', 'C++'] },
    { key: 'hide-liked', keywords: [] },
  ])
})

test('blocked-post text excludes the rendered reason overlay', () => {
  const originalDocument = globalThis.document
  const originalNodeFilter = globalThis.NodeFilter
  const overlay = { nodeType: 1 }
  const authoredText = {
    nodeType: 3,
    nodeValue: 'Regular engineering update.',
  }
  const post = {
    classList: {
      contains: (name) => name === FILTER_CLASSES.reason,
    },
    querySelector: (selector) =>
      selector === '[data-lesslinked-blocked-reason]' ? overlay : null,
    textContent:
      'Regular engineering update. Matched keyword: Hiring Remove "Hiring"',
  }

  globalThis.NodeFilter = {
    SHOW_ELEMENT: 1,
    SHOW_TEXT: 4,
    FILTER_ACCEPT: 1,
    FILTER_REJECT: 2,
    FILTER_SKIP: 3,
  }
  globalThis.document = {
    createTreeWalker: (_root, _whatToShow, filter) => {
      assert.equal(filter.acceptNode(overlay), globalThis.NodeFilter.FILTER_REJECT)
      let done = false
      return {
        nextNode: () => {
          if (done) return null
          done = true
          return authoredText
        },
      }
    },
  }

  try {
    const matchers = getFeedMatchers({
      'feed-keywords': 'Hiring',
      'hide-by-age': 'disabled',
    })
    assert.deepEqual(getFeedMatchReasons(post, matchers), [])
  } finally {
    globalThis.document = originalDocument
    globalThis.NodeFilter = originalNodeFilter
  }
})

test('blocked-post actions disable filters and remove only the selected keyword', () => {
  assert.equal(getDisabledFilterValue('hide-videos'), false)
  assert.equal(getDisabledFilterValue('hide-by-age'), 'disabled')
  assert.equal(getDisabledFilterValue('feed-keywords'), '')
  assert.equal(
    removeKeywordFromList('Hiring, C++, JavaScript', 'C++'),
    'Hiring, JavaScript'
  )
  assert.equal(
    removeKeywordFromList('Hiring, hiring', 'hiring'),
    'Hiring'
  )
  assert.throws(
    () => getDisabledFilterValue('main-toggle'),
    /unsupported blocked-post setting/
  )
})

test('blocked-post action registry rejects forged and synthetic clicks', () => {
  const registry = createBlockedReasonActionRegistry()
  const overlay = {}
  const registeredButton = {
    disabled: false,
    closest: (selector) =>
      selector === '[data-lesslinked-blocked-reason]' ? overlay : null,
  }
  const forgedButton = {
    disabled: false,
    closest: (selector) =>
      selector === '[data-lesslinked-blocked-reason]' ? overlay : null,
  }
  const event = (button, isTrusted) => ({
    isTrusted,
    target: {
      closest: () => button,
    },
  })

  registry.register(registeredButton, {
    action: 'disable',
    key: 'hide-videos',
  })

  assert.deepEqual(registry.resolve(event(registeredButton, true)), {
    button: registeredButton,
    action: 'disable',
    key: 'hide-videos',
  })
  assert.equal(registry.resolve(event(registeredButton, false)), null)
  assert.equal(registry.resolve(event(forgedButton, true)), null)
})

test('matchesFeedPost matches trimmed user keywords case-insensitively on text only', () => {
  const matchers = getFeedMatchers({
    'feed-keywords': 'hiring, div',
    'hide-by-age': 'disabled',
  })

  const postWithHtmlTagOnly = {
    textContent: 'Regular engineering update',
    outerHTML: '<div class="post">Regular engineering update</div>',
  }
  const postWithKeyword = {
    textContent: 'We are HIRING engineers',
    outerHTML: '<div class="post">We are HIRING engineers</div>',
  }

  assert.equal(matchesFeedPost(postWithHtmlTagOnly, matchers), false)
  assert.equal(matchesFeedPost(postWithKeyword, matchers), true)
})

test('refreshMisc restores top premium element at the same ancestor depth it hid', () => {
  const originalDocument = globalThis.document
  const originalNodeFilter = globalThis.NodeFilter

  const makeNode = (parentElement = null) => {
    const classes = new Set()
    return {
      parentElement,
      classes,
      classList: {
        add: (...names) => names.forEach((name) => classes.add(name)),
        remove: (...names) => names.forEach((name) => classes.delete(name)),
      },
    }
  }

  const root = makeNode(null)
  const level4 = makeNode(root)
  const level3 = makeNode(level4)
  const level2 = makeNode(level3)
  const level1 = makeNode(level2)
  const span = makeNode(level1)
  const textNode = { nodeValue: 'Try Premium', parentElement: span }

  globalThis.NodeFilter = {
    SHOW_TEXT: 4,
    FILTER_ACCEPT: 1,
    FILTER_REJECT: 2,
  }
  globalThis.document = {
    body: root,
    documentElement: root,
    querySelector: (selector) => (selector === 'header' ? root : null),
    querySelectorAll: () => [],
    createTreeWalker: () => {
      let done = false
      return {
        nextNode: () => {
          if (done) return null
          done = true
          return textNode
        },
      }
    },
  }

  const translations = {
    common: { sidebar: 'Sidebar' },
    'hide-premium': { top: 'Try Premium', sidebar: 'Upgrade' },
    'hide-follow-recommendations': 'Add to your feed',
    'hide-news': 'LinkedIn News',
    'hide-profile-counters': 'Profile viewers',
  }

  try {
    refreshMisc('hide', translations, { 'hide-premium': true }, true, true)
    assert.equal(level4.classes.has(FILTER_CLASSES.hide), true)

    refreshMisc('hide', translations, { 'hide-premium': false }, true, true)
    assert.equal(level4.classes.has(FILTER_CLASSES.hide), false)
  } finally {
    globalThis.document = originalDocument
    globalThis.NodeFilter = originalNodeFilter
  }
})

test('sidebar games added after load are hidden in gentle mode and restored independently', () => {
  const originalDocument = globalThis.document
  const classes = new Set(['lesslinked-dim'])
  const card = {
    classList: {
      contains: (name) => classes.has(name),
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
    },
  }
  const modules = []
  const rail = {
    closest: () => null,
    querySelectorAll: (selector) => selector === GAMES_MODULE_SELECTOR ? modules : [],
  }
  globalThis.document = {
    querySelector: () => null,
    querySelectorAll: (selector) => {
      if (selector === FEED_RAIL_SELECTOR) return [rail]
      if (selector === '.lesslinked-hide-games' && classes.has(selector.slice(1))) return [card]
      return []
    },
  }
  const translations = { 'hide-premium': {} }
  const config = { 'hide-games': true }
  try {
    refreshMisc('dim', translations, config, true)
    modules.push(card)
    refreshMisc('dim', translations, config, true)
    assert.ok(classes.has('lesslinked-hide-games'))

    refreshMisc('dim', translations, { 'hide-games': false }, true, true)
    assert.deepEqual([...classes], ['lesslinked-dim'])
    refreshMisc('dim', translations, config, true)
    refreshMisc('dim', translations, config, false, true)
    assert.deepEqual([...classes], ['lesslinked-dim'])
  } finally {
    globalThis.document = originalDocument
  }
})

test('unfollowAll stops without infinite recursion when buttons stay in the DOM', async () => {
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window
  let clicks = 0
  const stickyButton = {
    offsetTop: 300,
    click: () => {
      clicks++
    },
  }

  globalThis.window = { scrollTo: () => {} }
  globalThis.document = {
    body: { scrollHeight: 500 },
    querySelectorAll: () => [stickyButton],
  }

  try {
    const count = await unfollowAll({
      maxPasses: 5,
      clickDelayMs: 0,
      scrollDelayMs: 0,
    })
    assert.equal(count, 1)
    assert.equal(clicks, 1)
  } finally {
    globalThis.document = originalDocument
    globalThis.window = originalWindow
  }
})

test('addFilterClasses and removeHideClasses avoid redundant DOM class mutations', () => {
  const classes = new Set([FILTER_CLASSES.hide, FILTER_CLASSES.icon])
  let mutations = 0
  const el = {
    classList: {
      contains: (name) => classes.has(name),
      add: (...names) => {
        mutations++
        names.forEach((name) => classes.add(name))
      },
      remove: (...names) => {
        mutations++
        names.forEach((name) => classes.delete(name))
      },
    },
  }

  addFilterClasses(el, 'hide', true)
  assert.equal(mutations, 0)

  addFilterClasses(el, 'dim', false)
  assert.equal(classes.has(FILTER_CLASSES.dim), true)
  assert.equal(classes.has(FILTER_CLASSES.hide), false)
  assert.equal(classes.has(FILTER_CLASSES.icon), false)

  mutations = 0
  removeHideClasses(el)
  assert.equal(mutations, 1)

  mutations = 0
  removeHideClasses(el)
  assert.equal(mutations, 0)
})

test('getLocaleTranslations resolves regional and legacy page tags and rejects invalid paths', async () => {
  const originalDocument = globalThis.document
  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  const requestedUrls = []

  globalThis.document = {
    documentElement: { lang: '../../manifest' },
  }
  globalThis.chrome = {
    runtime: {
      getURL: (path) => `moz-extension://test/${path}`,
    },
  }
  globalThis.fetch = async (url) => {
    requestedUrls.push(url)
    return {
      ok: true,
      json: async () => ({ common: { sidebar: 'Sidebar' } }),
    }
  }

  try {
    const result = await getLocaleTranslations()
    assert.deepEqual(requestedUrls, [
      'moz-extension://test/src/locales/en.json',
    ])
    assert.equal(result.common.sidebar, 'Sidebar')
    for (const [lang, file] of [
      ['es-MX', 'es'], ['pt-BR', 'pt'], ['fr-CA', 'fr'], ['hi-IN', 'hi'],
      ['de-CH', 'de'], ['id-ID', 'in'], ['in-ID', 'in'],
    ]) {
      globalThis.document.documentElement.lang = lang
      await getLocaleTranslations()
      assert.equal(requestedUrls.at(-1), `moz-extension://test/src/locales/${file}.json`, lang)
    }
  } finally {
    globalThis.document = originalDocument
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('refreshMisc safely matches sidebar aria-label containing CSS metacharacters', () => {
  const originalDocument = globalThis.document
  const originalNodeFilter = globalThis.NodeFilter
  const selectorsQueried = []

  const sidebarEl = {
    getAttribute: (name) =>
      name === 'aria-label' ? 'Sidebar "quoted"]' : null,
  }

  globalThis.NodeFilter = {
    SHOW_TEXT: 4,
    FILTER_ACCEPT: 1,
    FILTER_REJECT: 2,
  }
  globalThis.document = {
    body: {},
    documentElement: {},
    querySelector: (selector) => {
      selectorsQueried.push(selector)
      return null
    },
    querySelectorAll: (selector) => {
      selectorsQueried.push(selector)
      return selector === '[aria-label]' ? [sidebarEl] : []
    },
    createTreeWalker: () => ({ nextNode: () => null }),
  }

  const translations = {
    common: { sidebar: 'Sidebar "quoted"]' },
    'hide-premium': { top: ['Try Premium'], sidebar: ['Upgrade'] },
    'hide-follow-recommendations': [],
    'hide-news': [],
    'hide-profile-counters': [],
  }

  try {
    assert.doesNotThrow(() =>
      refreshMisc('hide', translations, { 'hide-premium': true }, true, true)
    )
    assert.equal(
      selectorsQueried.some((s) => s.includes('quoted')),
      false
    )
  } finally {
    globalThis.document = originalDocument
    globalThis.NodeFilter = originalNodeFilter
  }
})

test('findElementsByTextGroups rejects the feed container element to prune its subtree', () => {
  const originalDocument = globalThis.document
  const originalNodeFilter = globalThis.NodeFilter

  const feedEl = { nodeType: 1, tagName: 'DIV' }
  const sidebarSpan = { nodeType: 1, tagName: 'SPAN' }
  const sidebarText = {
    nodeType: 3,
    nodeValue: 'Add to your feed',
    parentElement: sidebarSpan,
  }

  let capturedWhatToShow = 0
  let feedDecision = null

  globalThis.NodeFilter = {
    SHOW_ELEMENT: 1,
    SHOW_TEXT: 4,
    FILTER_ACCEPT: 1,
    FILTER_REJECT: 2,
    FILTER_SKIP: 3,
  }
  globalThis.document = {
    body: { nodeType: 1, tagName: 'BODY' },
    querySelector: () => feedEl,
    createTreeWalker: (_root, whatToShow, filter) => {
      capturedWhatToShow = whatToShow
      feedDecision = filter.acceptNode(feedEl)
      let done = false
      return {
        nextNode: () => {
          if (done) return null
          done = true
          return sidebarText
        },
      }
    },
  }

  try {
    const results = findElementsByTextGroups([
      { key: 'follows', texts: ['Add to your feed'] },
      { key: 'news', texts: ['Linkedin News'] },
    ])

    assert.equal(
      capturedWhatToShow,
      globalThis.NodeFilter.SHOW_ELEMENT | globalThis.NodeFilter.SHOW_TEXT
    )
    assert.equal(feedDecision, globalThis.NodeFilter.FILTER_REJECT)
    assert.deepEqual(results[0].elements, [sidebarSpan])
    assert.deepEqual(results[1].elements, [])
  } finally {
    globalThis.document = originalDocument
    globalThis.NodeFilter = originalNodeFilter
  }
})

test('matchesFeedPost uses querySelector without serializing outerHTML on DOM posts', () => {
  const config = {
    'hide-by-age': 'week',
    'hide-images': true,
    'hide-liked': true,
  }
  const matchers = getFeedMatchers(config)
  assert.equal(getFeedMatchers(config), matchers)

  const post = {
    textContent: 'Regular update 1h •',
    querySelector: (selector) =>
      selector.includes('feed-update-image') ? {} : null,
    get outerHTML() {
      throw new Error('outerHTML should not be accessed when querySelector exists')
    },
  }

  assert.equal(matchesFeedPost(post, matchers), true)

  const nonMatchingPost = {
    textContent: 'Regular update 1h •',
    querySelector: () => null,
    get outerHTML() {
      throw new Error('outerHTML should not be accessed when querySelector exists')
    },
  }

  assert.equal(matchesFeedPost(nonMatchingPost, matchers), false)
})

test('refreshMisc batches body TreeWalkers into a single pass and skips feed-sidebar walks on messaging', () => {
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window
  const originalNodeFilter = globalThis.NodeFilter

  let bodyWalks = 0

  globalThis.NodeFilter = {
    SHOW_ELEMENT: 1,
    SHOW_TEXT: 4,
    FILTER_ACCEPT: 1,
    FILTER_REJECT: 2,
    FILTER_SKIP: 3,
  }
  globalThis.document = {
    body: { nodeType: 1, tagName: 'BODY' },
    querySelector: () => null,
    querySelectorAll: () => [],
    createTreeWalker: (root) => {
      if (root === globalThis.document.body) bodyWalks++
      return { nextNode: () => null }
    },
  }

  const translations = {
    common: { sidebar: 'Sidebar' },
    'hide-premium': { top: ['Try Premium'], sidebar: ['Upgrade'] },
    'hide-follow-recommendations': ['Add to your feed'],
    'hide-news': ['Linkedin News'],
    'hide-profile-counters': ['Profile viewers'],
  }
  const config = {
    'hide-follow-recommendations': true,
    'hide-news': true,
    'hide-profile-counters': true,
    'hide-premium': true,
  }

  try {
    globalThis.window = { location: { pathname: '/feed/' } }
    refreshMisc('hide', translations, config, true, false)
    assert.equal(bodyWalks, 1)

    bodyWalks = 0
    globalThis.window = { location: { pathname: '/messaging/thread/1/' } }
    refreshMisc('hide', translations, config, true, false)
    assert.equal(bodyWalks, 0)
  } finally {
    globalThis.document = originalDocument
    globalThis.window = originalWindow
    globalThis.NodeFilter = originalNodeFilter
  }
})
