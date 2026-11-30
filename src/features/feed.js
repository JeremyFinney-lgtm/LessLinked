import {
  ACTIVITY_HEADER_SELECTOR,
  BY_COMPANIES_KEYWORD,
  BY_COMPANIES_SELECTOR,
  BY_PEOPLE_KEYWORD,
  BY_PEOPLE_SELECTOR,
  CAROUSEL_KEYWORD,
  CAROUSEL_SELECTOR,
  DEFAULT_FEED_ACTIVITY,
  DROPDOWN_TRIGGER_SELECTOR,
  FEED_SELECTOR,
  IMAGE_KEYWORD,
  IMAGE_SELECTOR,
  LINKS_KEYWORD,
  LINKS_SELECTOR,
  POLLS_KEYWORD,
  POLLS_SELECTOR,
  POST_CONTENT_SELECTOR,
  POST_SELECTOR,
  RECENT_OPTION_SELECTOR,
  VIDEO_KEYWORD,
  VIDEO_SELECTOR,
} from '../constants.js'
import {
  clearPostRevealHandler,
  escapeRegExp,
  FILTER_CLASSES,
  hidePost,
  parseKeywords,
  removeHideClasses,
  resetBlockedPosts,
  resetShownPosts,
  showToast,
  yieldToMain,
} from '../utils.js'
import { getFilterMode, isPromotedPost } from './promoted.js'

const MAX_SORT_PENDING_ATTEMPTS = 20
const LONG_TASK_BUDGET_MS = 50

let postCountPrompted = false
let currentConfig
let currentTranslations
let currentMode = 'hide'
let sortAttemptedUrl = null
let sortPending = false
let sortPendingAttempts = 0
let cachedMatchersConfig = null
let cachedTranslations
let cachedMatchers = null
let feedRunId = 0
const evaluatedPosts = new WeakMap()

const defaultAgeUnits = { hour: ['h'], day: ['d'], week: ['w'], month: ['mo'], year: ['y'] }
const agePattern = (age, units = defaultAgeUnits, suffixes = []) => {
  const keys = Object.keys(defaultAgeUnits)
  const start = keys.indexOf(age)
  if (start === -1) return ''
  const patterns = keys.slice(start).map((key, index) => {
    // At the selected unit, one is the boundary; all larger units qualify.
    const number = index === 0 ? '(?:[2-9२-९]|[1-9१-९][0-9०-९]+)' : '[1-9१-९][0-9०-९]*'
    return `${number}\\s*(?:${units[key].map(escapeRegExp).join('|')})`
  })
  const suffix = suffixes.length ? `(?:\\s+(?:${suffixes.map(escapeRegExp).join('|')}))?` : ''
  return `(?:^|[^0-9०-९])(?:${patterns.join('|')})\\.?${suffix}\\s*[•·]`
}

const buildAlternationRegex = (terms, flags = '') => {
  if (!terms.length) return null
  return new RegExp(terms.map(escapeRegExp).join('|'), flags)
}

export const getFeedMatchers = (config, translations) => {
  if (config === cachedMatchersConfig && translations === cachedTranslations && cachedMatchers) {
    return cachedMatchers
  }

  const userKeywords = parseKeywords(config['feed-keywords'])
  const headerKeywords = []
  const textKeywords = []
  const markupSelectors = []
  const markupKeywords = []

  if (config['hide-carousels']) {
    markupSelectors.push(CAROUSEL_SELECTOR)
    markupKeywords.push(CAROUSEL_KEYWORD)
  }
  if (config['hide-videos']) {
    markupSelectors.push(VIDEO_SELECTOR)
    markupKeywords.push(VIDEO_KEYWORD)
  }
  if (config['hide-images']) {
    markupSelectors.push(IMAGE_SELECTOR)
    markupKeywords.push(IMAGE_KEYWORD)
  }
  if (config['hide-polls']) {
    markupSelectors.push(POLLS_SELECTOR)
    markupKeywords.push(POLLS_KEYWORD)
  }
  if (config['hide-links']) {
    markupSelectors.push(LINKS_SELECTOR)
    markupKeywords.push(LINKS_KEYWORD)
  }
  if (config['hide-by-companies']) {
    markupSelectors.push(BY_COMPANIES_SELECTOR)
    markupKeywords.push(BY_COMPANIES_KEYWORD)
  }
  if (config['hide-by-people']) {
    markupSelectors.push(BY_PEOPLE_SELECTOR)
    markupKeywords.push(BY_PEOPLE_KEYWORD)
  }

  for (const [key, words] of Object.entries(translations?.feedActivity || DEFAULT_FEED_ACTIVITY)) {
    if (!config[key]) continue
    if (key === 'hide-commented-on' || key === 'hide-followed') {
      headerKeywords.push(...words)
    } else {
      textKeywords.push(...words)
    }
  }
  const textPatterns = textKeywords.map(escapeRegExp)
  const age = agePattern(config['hide-by-age'], translations?.ageUnits, translations?.ageSuffixes)
  if (age) textPatterns.push(age)
  const headerPattern = headerKeywords
    .map((word) => escapeRegExp(word.trim()))
    .join('|')

  const matchers = {
    userKeywords,
    markupKeywords: [...textKeywords, ...markupKeywords],
    markupSelector: markupSelectors.join(','),
    userKeywordRegex: buildAlternationRegex(
      userKeywords,
      config['feed-keywords-case-sensitive'] ? '' : 'i'
    ),
    contentOnly: config['feed-keywords-content-only'],
    headerRegex: headerPattern
      ? new RegExp(`(?:^|\\s)(?:${headerPattern})(?=$|\\s|[.,!?:;।])`, 'i')
      : null,
    textRegex: textPatterns.length ? new RegExp(textPatterns.join('|'), translations?.feedActivity ? 'i' : '') : null,
    promotedLabels: translations?.promotedLabels,
  }

  if (config) {
    cachedMatchersConfig = config
    cachedTranslations = translations
    cachedMatchers = matchers
  }

  return matchers
}

// Read authored text and inline links, not LinkedIn's embedded "see more" button.
const getContentText = (post) => {
  const body = post.querySelector?.(POST_CONTENT_SELECTOR)
  if (!body) return ''

  const parts = []
  const readNode = (node) => {
    if (node.nodeType === 3) {
      parts.push(node.nodeValue)
    } else if (node.nodeType === 1 && !node.matches('button, [role="button"]')) {
      if (node.tagName === 'BR') parts.push(' ')
      else node.childNodes.forEach(readNode)
    }
  }
  readNode(body)
  return parts.join('')
}

const matchesActivityHeader = (post, regex) => {
  const marker = post.querySelector?.(ACTIVITY_HEADER_SELECTOR)
  if (!marker) return false
  // SDUI may mark only the actor link, with the verb in a sibling text node.
  const header = marker.closest('p') || marker
  const words = Array.from(header.childNodes, (node) =>
    node.nodeType === 8 ? '' : node.textContent
  )
  return regex.test(words.join(' ').replace(/\s+/g, ' '))
}

export const matchesFeedPost = (post, matchers) => {
  // Check DOM selectors directly instead of serializing post.outerHTML
  if (matchers.markupSelector) {
    if (typeof post.querySelector === 'function') {
      if (post.querySelector(matchers.markupSelector)) return true
    } else if (matchers.markupKeywords.length > 0) {
      // Fallback only for plain-object mocks without querySelector
      // eslint-disable-next-line no-restricted-properties
      const postHtml = post.outerHTML ?? ''
      if (matchers.markupKeywords.some((keyword) => postHtml.includes(keyword))) {
        return true
      }
    }
  }

  if (matchers.headerRegex && matchesActivityHeader(post, matchers.headerRegex)) {
    return true
  }

  if (
    matchers.contentOnly &&
    matchers.userKeywordRegex?.test(getContentText(post))
  ) {
    return true
  }

  const wholePostKeywords = !matchers.contentOnly && matchers.userKeywordRegex
  if (wholePostKeywords || matchers.textRegex) {
    const postText = post.textContent ?? ''
    if (wholePostKeywords && wholePostKeywords.test(postText)) {
      return true
    }
    if (matchers.textRegex && matchers.textRegex.test(postText)) {
      return true
    }
  }

  return false
}

const evaluateFeedPost = (post, config, mode, matchers) => {
  if (!post || post.dataset?.hidden === 'shown') return

  const promoted = Boolean(config['hide-promoted'] && isPromotedPost(post, matchers.promotedLabels))
  const matched = promoted || matchesFeedPost(post, matchers)

  if (matched) {
    hidePost(post, getFilterMode(promoted, mode))
  } else {
    clearPostRevealHandler(post)
    removeHideClasses(post)
    if (post.dataset.hidden !== 'false') {
      post.dataset.hidden = false
    }
  }

  evaluatedPosts.set(post, { config, mode })
}

const checkPostCountPrompt = (postsCount, config, mode) => {
  if (
    postsCount <= 5 &&
    mode !== 'dim' &&
    !config['disable-postcount-prompt'] &&
    !postCountPrompted
  ) {
    postCountPrompted = true
    showToast(chrome.i18n.getMessage('postCountPrompt'))
  }
}

const applyFeedFilters = async (
  config,
  mode,
  incremental = false,
  dirtyPosts = null
) => {
  if (!window.location.pathname.startsWith('/feed/')) return

  const matchers = getFeedMatchers(config, currentTranslations)

  if (incremental && dirtyPosts && dirtyPosts.size > 0) {
    for (const post of dirtyPosts) {
      if (!post.isConnected || post.dataset?.hidden === 'shown') continue
      evaluateFeedPost(post, config, mode, matchers)
    }

    if (
      !postCountPrompted &&
      mode !== 'dim' &&
      !config['disable-postcount-prompt']
    ) {
      const postsCount = document.querySelectorAll(POST_SELECTOR).length
      checkPostCountPrompt(postsCount, config, mode)
    }
    return
  }

  const posts = Array.from(document.querySelectorAll(POST_SELECTOR))
  checkPostCountPrompt(posts.length, config, mode)

  if (incremental) {
    for (const post of posts) {
      if (post.dataset.hidden === 'shown') continue
      const prev = evaluatedPosts.get(post)
      if (prev && prev.config === config && prev.mode === mode) continue
      evaluateFeedPost(post, config, mode, matchers)
    }
    return
  }

  const runId = ++feedRunId
  let deadline = performance.now() + LONG_TASK_BUDGET_MS

  for (const post of posts) {
    if (runId !== feedRunId) return
    if (post.dataset.hidden === 'shown') continue

    evaluateFeedPost(post, config, mode, matchers)

    if (performance.now() >= deadline) {
      await yieldToMain()
      if (runId !== feedRunId) return
      deadline = performance.now() + LONG_TASK_BUDGET_MS
    }
  }
}

const refreshSortByRecent = (enabled) => {
  if (!enabled || !window.location.pathname.startsWith('/feed/')) {
    sortAttemptedUrl = null
    sortPending = false
    sortPendingAttempts = 0
    return
  }

  const currentUrl = window.location.href
  if (sortAttemptedUrl !== null && !currentUrl.startsWith(sortAttemptedUrl)) {
    sortAttemptedUrl = null
    sortPending = false
    sortPendingAttempts = 0
  }

  if (sortAttemptedUrl === currentUrl && !sortPending) return

  const recentOption = document.querySelector(RECENT_OPTION_SELECTOR)
  if (recentOption) {
    recentOption.click()
    sortAttemptedUrl = currentUrl
    sortPending = false
    sortPendingAttempts = 0
    return
  }

  if (sortPending) {
    sortPendingAttempts++
    if (sortPendingAttempts >= MAX_SORT_PENDING_ATTEMPTS) {
      sortAttemptedUrl = currentUrl
      sortPending = false
      sortPendingAttempts = 0
    }
    return
  }

  const dropdownTrigger = document.querySelector(DROPDOWN_TRIGGER_SELECTOR)
  if (!dropdownTrigger) return

  dropdownTrigger.click()
  sortPending = true
  sortPendingAttempts = 0
}

const toggleFeed = (shown) => {
  if (!window.location.pathname.startsWith('/feed/')) return

  const feed = document.querySelector(FEED_SELECTOR)
  if (!feed) return

  if (shown) {
    if (feed.classList.contains(FILTER_CLASSES.hide)) {
      feed.classList.remove(FILTER_CLASSES.hide)
    }
  } else if (!feed.classList.contains(FILTER_CLASSES.hide)) {
    feed.classList.add(FILTER_CLASSES.hide)
  }
}

const handleToggledOff = () => {
  feedRunId++
  toggleFeed(true)

  resetBlockedPosts()
  resetShownPosts()
}

const handleHideWholeFeed = () => {
  feedRunId++
  toggleFeed(false)
  resetBlockedPosts()
}

const handleFilterFeed = (mode, config) => {
  toggleFeed(true)
  applyFeedFilters(config, mode, false)
}

export const refreshSort = () => {
  if (!currentConfig?.['main-toggle'] || currentConfig['hide-whole-feed']) return
  refreshSortByRecent(currentConfig['sort-by-recent'])
}

export const refreshFeed = (dirtyPosts = null) => {
  if (!currentConfig) return

  const enabled = currentConfig['main-toggle']
  if (!enabled) return

  if (currentConfig['hide-whole-feed']) {
    toggleFeed(false)
    return
  }

  refreshSortByRecent(currentConfig['sort-by-recent'])
  applyFeedFilters(currentConfig, currentMode, true, dirtyPosts)
}

export default (_checkNeedUpdate, enabled, mode, config, translations) => {
  currentConfig = config
  currentTranslations = translations
  currentMode = mode

  if (!enabled) {
    handleToggledOff()
    return
  }

  if (config['hide-whole-feed']) {
    handleHideWholeFeed()
    return
  }

  handleFilterFeed(mode, config)
}
