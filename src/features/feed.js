import {
  BY_COMPANIES_KEYWORD,
  BY_COMPANIES_SELECTOR,
  BY_PEOPLE_KEYWORD,
  BY_PEOPLE_SELECTOR,
  CAROUSEL_KEYWORD,
  CAROUSEL_SELECTOR,
  COMMENTED_ON_KEYWORD,
  DROPDOWN_TRIGGER_SELECTOR,
  FEED_SELECTOR,
  FOLLOWED_KEYWORD,
  IMAGE_KEYWORD,
  IMAGE_SELECTOR,
  LIKED_KEYWORDS,
  LINKS_KEYWORD,
  LINKS_SELECTOR,
  OTHER_REACTIONS_KEYWORDS,
  POLLS_KEYWORD,
  POLLS_SELECTOR,
  POST_SELECTOR,
  RECENT_OPTION_SELECTOR,
  SHARED_KEYWORD,
  SUGGESTED_KEYWORD,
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
let currentMode = 'hide'
let sortAttemptedUrl = null
let sortPending = false
let sortPendingAttempts = 0
let cachedMatchersConfig = null
let cachedMatchers = null
let feedRunId = 0
const evaluatedPosts = new WeakMap()

const handleAgeFiltering = (keywords, age) => {
  const ageKeywords = {
    hour: 'h •',
    day: 'd •',
    week: 'w •',
    month: 'mo •',
    year: 'y •',
  }

  const hideByHour = (shouldLoop = true) => {
    if (shouldLoop) {
      for (let x = 2; x <= 24; x++) {
        keywords.push(`${x}${ageKeywords.hour}`)
      }
    } else {
      keywords.push(`${ageKeywords.hour}`)
    }

    hideByDay(false)
  }

  const hideByDay = (shouldLoop) => {
    if (shouldLoop) {
      for (let x = 2; x <= 30; x++) {
        keywords.push(`${x}${ageKeywords.day}`)
      }
    } else {
      keywords.push(`${ageKeywords.day}`)
    }

    hideByWeek(false)
  }

  const hideByWeek = (shouldLoop) => {
    if (shouldLoop) {
      for (let x = 2; x <= 4; x++) {
        keywords.push(`${x}${ageKeywords.week}`)
      }
    } else {
      keywords.push(`${ageKeywords.week}`)
    }

    hideByMonth(false)
  }

  const hideByMonth = (shouldLoop) => {
    if (shouldLoop) {
      for (let x = 2; x <= 12; x++) {
        keywords.push(`${x}${ageKeywords.month}`)
      }
    } else {
      keywords.push(`${ageKeywords.month}`)
    }
    hideByYear(false)
  }

  const hideByYear = (shouldLoop) => {
    if (shouldLoop) {
      for (let x = 2; x <= 5; x++) {
        keywords.push(`${x}${ageKeywords.year}`)
      }
    } else {
      keywords.push(`${ageKeywords.year}`)
    }
  }

  switch (age) {
    case 'hour':
      hideByHour(true)
      break

    case 'day':
      hideByDay(true)
      break

    case 'week':
      hideByWeek(true)
      break

    case 'month':
      hideByMonth(true)
      break

    case 'year':
      hideByYear(true)
      break
  }
}

const buildAlternationRegex = (terms, flags = '') => {
  if (!terms.length) return null
  return new RegExp(terms.map(escapeRegExp).join('|'), flags)
}

export const getFeedMatchers = (config) => {
  if (config && config === cachedMatchersConfig && cachedMatchers) {
    return cachedMatchers
  }

  const userKeywords = parseKeywords(config['feed-keywords']).map((keyword) =>
    keyword.toLowerCase()
  )
  const textKeywords = []
  const markupSelectors = []
  const markupKeywords = []

  const hideByAge = config['hide-by-age']

  if (hideByAge && hideByAge !== 'disabled') {
    handleAgeFiltering(textKeywords, hideByAge)
  }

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

  if (config['hide-shared']) textKeywords.push(SHARED_KEYWORD)
  if (config['hide-followed']) textKeywords.push(FOLLOWED_KEYWORD)
  if (config['hide-liked']) textKeywords.push(...LIKED_KEYWORDS)
  if (config['hide-other-reactions']) {
    textKeywords.push(...OTHER_REACTIONS_KEYWORDS)
  }
  if (config['hide-commented-on']) textKeywords.push(COMMENTED_ON_KEYWORD)
  if (config['hide-suggested']) textKeywords.push(SUGGESTED_KEYWORD)

  const matchers = {
    userKeywords,
    markupKeywords: [...textKeywords, ...markupKeywords],
    markupSelector: markupSelectors.join(','),
    userKeywordRegex: buildAlternationRegex(userKeywords, 'i'),
    textRegex: buildAlternationRegex(textKeywords),
  }

  if (config) {
    cachedMatchersConfig = config
    cachedMatchers = matchers
  }

  return matchers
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

  if (matchers.userKeywordRegex || matchers.textRegex) {
    const postText = post.textContent ?? ''
    if (matchers.userKeywordRegex && matchers.userKeywordRegex.test(postText)) {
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

  const promoted = Boolean(config['hide-promoted'] && isPromotedPost(post))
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
    showToast(
      'Scroll down to start blocking posts (LinkedIn needs at least 10 loaded to load new ones).\n\nTo disable this notice, enable "Hide low-post scroll reminder" under Feed in LessLinked settings.'
    )
  }
}

const applyFeedFilters = async (
  config,
  mode,
  incremental = false,
  dirtyPosts = null
) => {
  if (!window.location.pathname.startsWith('/feed/')) return

  const matchers = getFeedMatchers(config)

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

export default (_checkNeedUpdate, enabled, mode, config) => {
  currentConfig = config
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
