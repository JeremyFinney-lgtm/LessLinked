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
  POST_AUTHOR_SELECTOR,
  POST_CONTENT_SELECTOR,
  POST_SELECTOR,
  RECENT_OPTION_SELECTOR,
  VIDEO_KEYWORD,
  VIDEO_SELECTOR,
} from '../constants.js'
import {
  BLOCKED_REASON_SELECTOR,
  clearPostRevealHandler,
  escapeRegExp,
  FILTER_CLASSES,
  removeBlockedPostReasons,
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
const DOCUMENT_POSITION_FOLLOWING = 4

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
  const markupRules = []
  const authorRules = []
  const headerRules = []
  const textRules = []

  const addMarkupRule = (key, selector, fallbackKeyword) => {
    markupSelectors.push(selector)
    markupKeywords.push(fallbackKeyword)
    markupRules.push({ key, selector, fallbackKeyword })
  }

  const addAuthorRule = (key, selector, fallbackKeyword, pathPrefix) => {
    authorRules.push({ key, selector, fallbackKeyword, pathPrefix })
  }

  if (config['hide-carousels']) {
    addMarkupRule('hide-carousels', CAROUSEL_SELECTOR, CAROUSEL_KEYWORD)
  }
  if (config['hide-videos']) {
    addMarkupRule('hide-videos', VIDEO_SELECTOR, VIDEO_KEYWORD)
  }
  if (config['hide-images']) {
    addMarkupRule('hide-images', IMAGE_SELECTOR, IMAGE_KEYWORD)
  }
  if (config['hide-polls']) {
    addMarkupRule('hide-polls', POLLS_SELECTOR, POLLS_KEYWORD)
  }
  if (config['hide-links']) {
    addMarkupRule('hide-links', LINKS_SELECTOR, LINKS_KEYWORD)
  }
  if (config['hide-by-companies']) {
    addAuthorRule(
      'hide-by-companies',
      BY_COMPANIES_SELECTOR,
      BY_COMPANIES_KEYWORD,
      '/company/'
    )
  }
  if (config['hide-by-people']) {
    addAuthorRule(
      'hide-by-people',
      BY_PEOPLE_SELECTOR,
      BY_PEOPLE_KEYWORD,
      '/in/'
    )
  }

  const textFlags = translations?.feedActivity ? 'i' : ''
  for (const [key, words] of Object.entries(translations?.feedActivity || DEFAULT_FEED_ACTIVITY)) {
    if (!config[key]) continue
    const pattern = words.map((word) => escapeRegExp(word.trim())).join('|')
    if (key === 'hide-commented-on' || key === 'hide-followed') {
      headerKeywords.push(...words)
      headerRules.push({
        key,
        regex: new RegExp(
          `(?:^|\\s)(?:${pattern})(?=$|\\s|[.,!?:;।])`,
          'i'
        ),
      })
    } else {
      textKeywords.push(...words)
      textRules.push({ key, regex: new RegExp(pattern, textFlags) })
    }
  }
  const textPatterns = textKeywords.map(escapeRegExp)
  const age = agePattern(config['hide-by-age'], translations?.ageUnits, translations?.ageSuffixes)
  if (age) {
    textPatterns.push(age)
    textRules.push({ key: 'hide-by-age', regex: new RegExp(age, textFlags) })
  }
  const headerPattern = headerKeywords
    .map((word) => escapeRegExp(word.trim()))
    .join('|')
  const userKeywordFlags = config['feed-keywords-case-sensitive'] ? '' : 'i'

  const matchers = {
    userKeywords,
    markupRules,
    authorRules,
    headerRules,
    textRules,
    userKeywordRules: userKeywords.map((keyword) => ({
      keyword,
      regex: new RegExp(escapeRegExp(keyword), userKeywordFlags),
    })),
    markupKeywords: [...textKeywords, ...markupKeywords],
    markupSelector: markupSelectors.join(','),
    userKeywordRegex: buildAlternationRegex(userKeywords, userKeywordFlags),
    contentOnly: config['feed-keywords-content-only'],
    headerRegex: headerPattern
      ? new RegExp(`(?:^|\\s)(?:${headerPattern})(?=$|\\s|[.,!?:;।])`, 'i')
      : null,
    textRegex: textPatterns.length ? new RegExp(textPatterns.join('|'), textFlags) : null,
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

const getPostFilterText = (post) => {
  if (!post.classList?.contains(FILTER_CLASSES.reason)) {
    return post.textContent ?? ''
  }

  const overlay = post.querySelector?.(BLOCKED_REASON_SELECTOR)
  if (
    !overlay ||
    typeof document === 'undefined' ||
    typeof NodeFilter === 'undefined' ||
    typeof document.createTreeWalker !== 'function'
  ) {
    return post.textContent ?? ''
  }

  const parts = []
  const walker = document.createTreeWalker(
    post,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    {
      acceptNode: (node) => {
        if (node === overlay) return NodeFilter.FILTER_REJECT
        return node.nodeType === 3
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP
      },
    }
  )

  let node
  while ((node = walker.nextNode())) {
    parts.push(node.nodeValue)
  }

  return parts.join('')
}

const getActivityHeaderText = (post) => {
  const marker = post.querySelector?.(ACTIVITY_HEADER_SELECTOR)
  if (!marker) return ''
  // SDUI may mark only the actor link, with the verb in a sibling text node.
  const header = marker.closest('p') || marker
  const words = Array.from(header.childNodes, (node) =>
    node.nodeType === 8 ? '' : node.textContent
  )
  return words.join(' ').replace(/\s+/g, ' ')
}

const addFeedReason = (reasons, key, keyword) => {
  let reason = reasons.find((entry) => entry.key === key)
  if (!reason) {
    reason = { key, keywords: [] }
    reasons.push(reason)
  }

  if (keyword && !reason.keywords.includes(keyword)) {
    reason.keywords.push(keyword)
  }
}

const matchesMarkupRule = (post, rule) => {
  if (typeof post.querySelector === 'function') {
    return Boolean(post.querySelector(rule.selector))
  }

  // Fallback only for plain-object mocks without querySelector
  // eslint-disable-next-line no-restricted-properties
  const postHtml = post.outerHTML ?? ''
  return postHtml.includes(rule.fallbackKeyword)
}

const isLinkedInAuthorLink = (link, pathPrefix) => {
  const href = link?.getAttribute?.('href')
  if (!href) return false

  try {
    const url = new URL(href, 'https://www.linkedin.com')
    const hostname = url.hostname.toLowerCase()
    return (
      (hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')) &&
      url.pathname.toLowerCase().startsWith(pathPrefix)
    )
  } catch {
    return false
  }
}

const matchesAuthorRule = (post, rule, author, content) => {
  if (typeof post.querySelector !== 'function') {
    // Fallback only for plain-object mocks without querySelector
    // eslint-disable-next-line no-restricted-properties
    return (post.outerHTML ?? '').includes(rule.fallbackKeyword)
  }

  if (author) {
    return isLinkedInAuthorLink(author, rule.pathPrefix)
  }

  const candidate = post.querySelector(rule.selector)
  if (!candidate || !isLinkedInAuthorLink(candidate, rule.pathPrefix)) {
    return false
  }

  if (!content) return true
  if (typeof candidate.compareDocumentPosition !== 'function') return false

  return Boolean(
    candidate.compareDocumentPosition(content) & DOCUMENT_POSITION_FOLLOWING
  )
}

const matchFeedPost = (post, matchers, collectReasons = false) => {
  const reasons = []

  // Check DOM selectors directly instead of serializing post.outerHTML
  if (matchers.markupSelector) {
    let markupMatched = false
    if (typeof post.querySelector === 'function') {
      markupMatched = Boolean(post.querySelector(matchers.markupSelector))
    } else if (matchers.markupKeywords.length > 0) {
      // Fallback only for plain-object mocks without querySelector
      // eslint-disable-next-line no-restricted-properties
      const postHtml = post.outerHTML ?? ''
      markupMatched = matchers.markupKeywords.some((keyword) =>
        postHtml.includes(keyword)
      )
    }

    if (markupMatched) {
      if (!collectReasons) return true
      for (const rule of matchers.markupRules) {
        if (matchesMarkupRule(post, rule)) addFeedReason(reasons, rule.key)
      }
    }
  }

  if (matchers.authorRules.length) {
    const author = post.querySelector?.(POST_AUTHOR_SELECTOR)
    const content = author ? null : post.querySelector?.(POST_CONTENT_SELECTOR)

    for (const rule of matchers.authorRules) {
      if (!matchesAuthorRule(post, rule, author, content)) continue
      if (!collectReasons) return true
      addFeedReason(reasons, rule.key)
    }
  }

  if (matchers.headerRegex) {
    const headerText = getActivityHeaderText(post)
    if (matchers.headerRegex.test(headerText)) {
      if (!collectReasons) return true
      for (const rule of matchers.headerRules) {
        if (rule.regex.test(headerText)) addFeedReason(reasons, rule.key)
      }
    }
  }

  if (matchers.contentOnly && matchers.userKeywordRegex) {
    const contentText = getContentText(post)
    if (matchers.userKeywordRegex.test(contentText)) {
      if (!collectReasons) return true
      for (const rule of matchers.userKeywordRules) {
        if (rule.regex.test(contentText)) {
          addFeedReason(reasons, 'feed-keywords', rule.keyword)
        }
      }
    }
  }

  const wholePostKeywords = !matchers.contentOnly && matchers.userKeywordRegex
  if (wholePostKeywords || matchers.textRegex) {
    const postText = getPostFilterText(post)
    if (wholePostKeywords && wholePostKeywords.test(postText)) {
      if (!collectReasons) return true
      for (const rule of matchers.userKeywordRules) {
        if (rule.regex.test(postText)) {
          addFeedReason(reasons, 'feed-keywords', rule.keyword)
        }
      }
    }
    if (matchers.textRegex && matchers.textRegex.test(postText)) {
      if (!collectReasons) return true
      for (const rule of matchers.textRules) {
        if (rule.regex.test(postText)) addFeedReason(reasons, rule.key)
      }
    }
  }

  return collectReasons ? reasons : false
}

export const matchesFeedPost = (post, matchers) =>
  matchFeedPost(post, matchers)

export const getFeedMatchReasons = (post, matchers) =>
  matchFeedPost(post, matchers, true)

const evaluateFeedPost = (post, config, mode, matchers) => {
  if (!post || post.dataset?.hidden === 'shown') return

  const promoted = Boolean(config['hide-promoted'] && isPromotedPost(post, matchers.promotedLabels))
  const reasons =
    !promoted && mode === 'dim'
      ? getFeedMatchReasons(post, matchers)
      : []
  const matched =
    promoted ||
    (mode === 'dim' ? reasons.length > 0 : matchesFeedPost(post, matchers))

  if (matched) {
    hidePost(post, getFilterMode(promoted, mode), reasons)
  } else {
    clearPostRevealHandler(post)
    removeHideClasses(post)
    removeBlockedPostReasons(post)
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
