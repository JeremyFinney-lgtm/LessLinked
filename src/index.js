import { setupDeleteMessagesButton } from './features/message.js'
import doGenerals from './features/general.js'
import doFeed, { refreshFeed, refreshSort } from './features/feed.js'
import doMisc, { refreshMisc, unfollowAll } from './features/misc.js'
import doJobs, { refreshJobs } from './features/jobs.js'
import {
  BLOCKED_REASON_SELECTOR,
  getLocaleTranslations,
  shallowEqual,
  showToast,
} from './utils.js'
import {
  FEED_SELECTOR,
  FOLLOW_PAGE_URL,
  JOB_SELECTORS,
  POST_SELECTOR,
} from './constants.js'
import { isAuthorizedPath } from './routes.js'

const AUTHORIZED_URLS = ['/', '/feed/', '/jobs/', '/messaging/']
const JOB_SELECTOR = JOB_SELECTORS.join(',')

const SHARED_KEYS = ['main-toggle', 'gentle-mode']
const GENERAL_KEYS = ['wide-mode']
const FEED_KEYS = [
  'hide-whole-feed',
  'hide-by-age',
  'feed-keywords',
  'feed-keywords-case-sensitive',
  'feed-keywords-content-only',
  'hide-shared',
  'hide-videos',
  'hide-liked',
  'hide-suggested',
  'hide-other-reactions',
  'sort-by-recent',
  'hide-carousels',
  'hide-by-companies',
  'hide-by-people',
  'hide-commented-on',
  'hide-followed',
  'hide-images',
  'hide-links',
  'hide-polls',
  'hide-promoted',
  'disable-postcount-prompt',
]
const JOBS_KEYS = ['job-keywords', 'hide-promoted-jobs']
const MISC_KEYS = [
  'hide-premium',
  'hide-advertisements',
  'hide-promoted',
  'hide-follow-recommendations',
  'hide-news',
  'hide-games',
  'hide-notification-count',
  'hide-profile-counters',
  'hide-google-integration',
]

let oldConfig = {}
let translations
let translationsPromise = null
let currentConfig = null
let currentMode = 'hide'
let pendingConfigSync = false

const storage = chrome.storage.local

const hasAnyKeyChanged = (config, prevConfig, keys) =>
  keys.some((key) => config[key] !== prevConfig[key])

const ensureTranslations = () => {
  if (translations) return Promise.resolve(translations)
  if (!translationsPromise) {
    translationsPromise = getLocaleTranslations().then((loaded) => {
      translations = loaded
      return loaded
    })
  }
  return translationsPromise
}

// Main function
const doIt = async (config) => {
  if (!config || shallowEqual(oldConfig, config)) return

  const prevConfig = oldConfig
  const isInitialOrReset = Object.keys(prevConfig).length === 0
  const sharedChanged = hasAnyKeyChanged(config, prevConfig, SHARED_KEYS)

  // checks if filter needs updating, used below
  const checkNeedUpdate = (field, bool) => {
    const hasChanged =
      config[field] !== prevConfig[field] ||
      config['gentle-mode'] !== prevConfig['gentle-mode'] ||
      config['main-toggle'] !== prevConfig['main-toggle']

    return hasChanged && config[field] === bool
  }

  const mode = config['gentle-mode'] ? 'dim' : 'hide'
  const enabled = config['main-toggle']

  if (!translations) {
    await ensureTranslations()
  }

  if (
    isInitialOrReset ||
    sharedChanged ||
    hasAnyKeyChanged(config, prevConfig, GENERAL_KEYS)
  ) {
    doGenerals(checkNeedUpdate)
  }

  if (
    isInitialOrReset ||
    sharedChanged ||
    hasAnyKeyChanged(config, prevConfig, FEED_KEYS)
  ) {
    doFeed(checkNeedUpdate, enabled, mode, config, translations)
  }

  if (
    isInitialOrReset ||
    sharedChanged ||
    hasAnyKeyChanged(config, prevConfig, JOBS_KEYS)
  ) {
    doJobs(checkNeedUpdate, enabled, mode, config, translations)
  }

  if (
    isInitialOrReset ||
    sharedChanged ||
    hasAnyKeyChanged(config, prevConfig, MISC_KEYS)
  ) {
    doMisc(checkNeedUpdate, enabled, mode, translations, config)
  }

  oldConfig = config
  currentConfig = config
  currentMode = mode
}

const initialize = async () => {
  try {
    const [config] = await Promise.all([storage.get(), ensureTranslations()])
    currentConfig = config
    await doIt(config)
  } catch (error) {
    console.error('LessLinked: Failed to initialize:', error)
  }
}

// Merge incremental storage updates instead of re-reading storage on every toggle
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return

  if (!currentConfig) {
    if (document.visibilityState === 'hidden') {
      pendingConfigSync = true
      return
    }
    initialize()
    return
  }

  const nextConfig = { ...currentConfig }
  for (const [key, change] of Object.entries(changes)) {
    if (change.newValue === undefined) {
      delete nextConfig[key]
    } else {
      nextConfig[key] = change.newValue
    }
  }

  currentConfig = nextConfig

  if (document.visibilityState === 'hidden') {
    pendingConfigSync = true
    return
  }

  if (isAuthorizedPath(window.location.pathname, AUTHORIZED_URLS)) {
    doIt(currentConfig)
  }
})

let unfollowInFlight = false

chrome.runtime.onMessage.addListener((req, sender, sendResponse) => {
  if (!req || !req['unfollow-all']) return false

  // Only accept commands from this extension's UI/background pages, not web pages or content scripts
  if (sender?.id !== chrome.runtime.id || sender.tab) {
    sendResponse({ ok: false, message: chrome.i18n.getMessage('unauthorizedSender') })
    return false
  }

  if (!window.location.pathname.startsWith(FOLLOW_PAGE_URL)) {
    const message = chrome.i18n.getMessage('openFollowing')
    showToast(message)
    sendResponse({ ok: false, message })
    return false
  }

  if (unfollowInFlight) {
    const message = chrome.i18n.getMessage('unfollowRunning')
    sendResponse({ ok: false, message })
    return false
  }

  unfollowInFlight = true
  ;(async () => {
    try {
      const { unfollowPrefixes, unfollowSuffixes } = await ensureTranslations()
      const count = await unfollowAll({ unfollowPrefixes, unfollowSuffixes })
      const message = count > 1
        ? chrome.i18n.getMessage('unfollowMany', String(count))
        : chrome.i18n.getMessage(count === 1 ? 'unfollowOne' : 'unfollowNone')
      showToast(message)
      sendResponse({ ok: true, count, message })
    } catch (error) {
      console.error('LessLinked: Unfollow All failed:', error)
      sendResponse({ ok: false, message: chrome.i18n.getMessage('unfollowFailed') })
    } finally {
      unfollowInFlight = false
    }
  })()

  return true
})

let lastUrl = window.location.href
let refreshFrame = null
let observerActive = false
let pendingFeedFullScan = false
let pendingJobsFullScan = false
let pendingMiscRefresh = false
let pendingMessagingRefresh = false
const pendingDirtyPosts = new Set()
const pendingDirtyJobs = new Set()

const isExtensionNode = (node) =>
  node &&
  node.nodeType === 1 &&
  (node.id === 'lesslinked-toast' ||
    Boolean(node.dataset?.lesslinkedMessageAction) ||
    Boolean(node.closest?.(BLOCKED_REASON_SELECTOR)))

const collectDirtyElements = (node, selector, targetSet) => {
  if (!node || node.nodeType !== 1) return

  if (node.matches?.(selector)) {
    targetSet.add(node)
    return
  }

  const closestMatch = node.closest?.(selector)
  if (closestMatch) {
    targetSet.add(closestMatch)
    return
  }

  const descendants = node.querySelectorAll?.(selector)
  if (descendants && descendants.length > 0) {
    for (const el of descendants) {
      targetSet.add(el)
    }
  }
}

const syncObserverForCurrentRoute = () => {
  if (document.visibilityState === 'hidden') {
    stopDomObserver()
    return
  }

  const authorized = isAuthorizedPath(window.location.pathname, AUTHORIZED_URLS)

  // When Navigation API is available, disconnect the DOM observer on unauthorized routes
  if (!authorized && window.navigation) {
    stopDomObserver()
    return
  }

  startDomObserver()
}

const handleUrlChange = () => {
  lastUrl = window.location.href
  oldConfig = {}
  pendingDirtyPosts.clear()
  pendingDirtyJobs.clear()
  pendingFeedFullScan = true
  pendingJobsFullScan = true
  pendingMiscRefresh = true
  pendingMessagingRefresh = true

  syncObserverForCurrentRoute()

  if (!isAuthorizedPath(window.location.pathname, AUTHORIZED_URLS)) return

  if (currentConfig) {
    doIt(currentConfig)
  } else {
    initialize()
  }
}

const refreshCurrentPage = () => {
  if (window.location.href !== lastUrl) {
    handleUrlChange()
    return
  }

  const { pathname } = window.location
  if (!isAuthorizedPath(pathname, AUTHORIZED_URLS)) return

  if (pathname.startsWith('/feed/')) {
    if (pendingFeedFullScan) {
      pendingFeedFullScan = false
      pendingDirtyPosts.clear()
      refreshFeed()
    } else if (pendingDirtyPosts.size > 0) {
      const batch = new Set(pendingDirtyPosts)
      pendingDirtyPosts.clear()
      refreshFeed(batch)
    } else if (pendingMiscRefresh) {
      // Allow sort dropdown portals mounted outside the feed container to complete
      refreshSort()
    }
  } else {
    pendingFeedFullScan = false
    pendingDirtyPosts.clear()
  }

  if (pathname.startsWith('/jobs/')) {
    if (pendingJobsFullScan) {
      pendingJobsFullScan = false
      pendingDirtyJobs.clear()
      refreshJobs()
    } else if (pendingDirtyJobs.size > 0) {
      const batch = new Set(pendingDirtyJobs)
      pendingDirtyJobs.clear()
      refreshJobs(batch)
    }
  } else {
    pendingJobsFullScan = false
    pendingDirtyJobs.clear()
  }

  if (pendingMiscRefresh && currentConfig && translations) {
    pendingMiscRefresh = false
    refreshMisc(
      currentMode,
      translations,
      currentConfig,
      currentConfig['main-toggle']
    )
  }

  if (pendingMessagingRefresh && pathname.startsWith('/messaging/')) {
    pendingMessagingRefresh = false
    setupDeleteMessagesButton()
  }
}

const scheduleCurrentPageRefresh = () => {
  if (refreshFrame !== null) return

  refreshFrame = requestAnimationFrame(() => {
    refreshFrame = null
    refreshCurrentPage()
  })
}

const handleMutations = (mutations) => {
  if (window.location.href !== lastUrl) {
    scheduleCurrentPageRefresh()
    return
  }

  const { pathname } = window.location
  if (!isAuthorizedPath(pathname, AUTHORIZED_URLS)) return

  const onFeed = pathname.startsWith('/feed/')
  const onJobs = pathname.startsWith('/jobs/')
  const onMessaging = pathname.startsWith('/messaging/')
  const feed = onFeed ? document.querySelector(FEED_SELECTOR) : null

  let hasRelevantMutation = false

  for (const mutation of mutations) {
    const { target } = mutation
    if (isExtensionNode(target)) continue

    let allExtensionAdded = mutation.addedNodes.length > 0
    for (const added of mutation.addedNodes) {
      if (!isExtensionNode(added)) {
        allExtensionAdded = false
        break
      }
    }
    if (allExtensionAdded && mutation.removedNodes.length === 0) continue

    const targetInFeed = Boolean(feed && feed.contains(target))

    if (onFeed) {
      if (targetInFeed) {
        hasRelevantMutation = true
        const closestPost = target.closest?.(POST_SELECTOR)
        if (closestPost) {
          pendingDirtyPosts.add(closestPost)
        } else {
          for (const added of mutation.addedNodes) {
            if (!isExtensionNode(added)) {
              collectDirtyElements(added, POST_SELECTOR, pendingDirtyPosts)
            }
          }
        }
        // Mutations strictly inside the feed container do not affect header/sidebar misc widgets
        continue
      }

      for (const added of mutation.addedNodes) {
        if (
          added.nodeType === 1 &&
          (added.matches?.(FEED_SELECTOR) || added.querySelector?.(FEED_SELECTOR))
        ) {
          pendingFeedFullScan = true
          hasRelevantMutation = true
          break
        }
      }
    }

    if (onJobs) {
      const closestJob = target.closest?.(JOB_SELECTOR)
      if (closestJob) {
        pendingDirtyJobs.add(closestJob)
        hasRelevantMutation = true
      } else {
        for (const added of mutation.addedNodes) {
          if (!isExtensionNode(added)) {
            const beforeSize = pendingDirtyJobs.size
            collectDirtyElements(added, JOB_SELECTOR, pendingDirtyJobs)
            if (pendingDirtyJobs.size > beforeSize) {
              hasRelevantMutation = true
            }
          }
        }
      }
    }

    if (onMessaging) {
      pendingMessagingRefresh = true
      hasRelevantMutation = true
    }

    if (!targetInFeed) {
      pendingMiscRefresh = true
      hasRelevantMutation = true
    }
  }

  if (hasRelevantMutation) {
    scheduleCurrentPageRefresh()
  }
}

const domObserver = new MutationObserver(handleMutations)

const startDomObserver = () => {
  if (observerActive) return

  domObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
  })
  observerActive = true
  pendingFeedFullScan = true
  pendingJobsFullScan = true
  pendingMiscRefresh = true
  pendingMessagingRefresh = true
  scheduleCurrentPageRefresh()
}

const stopDomObserver = () => {
  if (observerActive) {
    domObserver.disconnect()
    observerActive = false
  }

  if (refreshFrame !== null) {
    cancelAnimationFrame(refreshFrame)
    refreshFrame = null
  }
}

if (isAuthorizedPath(window.location.pathname, AUTHORIZED_URLS)) {
  initialize()
}

syncObserverForCurrentRoute()

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    stopDomObserver()
  } else {
    if (pendingConfigSync) {
      pendingConfigSync = false
      if (isAuthorizedPath(window.location.pathname, AUTHORIZED_URLS)) {
        if (currentConfig) {
          doIt(currentConfig)
        } else {
          initialize()
        }
      }
    }
    syncObserverForCurrentRoute()
  }
})
window.addEventListener('pagehide', stopDomObserver)
window.addEventListener('pageshow', syncObserverForCurrentRoute)
window.addEventListener('popstate', scheduleCurrentPageRefresh)
window.navigation?.addEventListener('navigatesuccess', () => {
  if (window.location.href !== lastUrl) {
    handleUrlChange()
  }
})
