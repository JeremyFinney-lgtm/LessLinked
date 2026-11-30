import {
  ADVERTISEMENT_CONTAINER_SELECTOR,
  FEED_RAIL_SELECTOR,
  FEED_SELECTOR,
  GAMES_MODULE_SELECTOR,
  GAMES_SECTION_SELECTOR,
  GOOGLE_INTEGRATION_SELECTOR,
  NEWS_MODULE_SELECTOR,
  NOTIFICATION_COUNT_SELECTOR,
  UNFOLLOW_ALL_BUTTON_SELECTOR,
} from '../constants.js'
import {
  addFilterClasses,
  findElementsByTextGroups,
  getAncestorAtIndex,
  hideBySelector,
  hideParentBySelector,
  removeHideClasses,
  showBySelector,
  showParentBySelector,
  hideAncestorIndexByTextContent,
  showAncestorIndexByTextContent,
} from '../utils.js'

export const PREMIUM_TOP_ANCESTOR_DEPTH = 4
const PREMIUM_SIDEBAR_ANCESTOR_DEPTH = 9

const hasFeedSidebar = () => {
  if (typeof window === 'undefined' || !window.location?.pathname) return true
  const { pathname } = window.location
  return pathname === '/' || pathname.startsWith('/feed/')
}

const showAdvertisement = () => {
  showParentBySelector(ADVERTISEMENT_CONTAINER_SELECTOR)
}

const showNotifications = () => {
  showBySelector(NOTIFICATION_COUNT_SELECTOR)
}

const refreshGames = (translations, hide) => {
  const hiddenClass = 'lesslinked-hide-games'
  const stale = new Set(document.querySelectorAll(`.${hiddenClass}`))

  if (hide) {
    const sidebarLabel = translations.common?.sidebar
    const rails = sidebarLabel
      ? `${FEED_RAIL_SELECTOR}, [aria-label="${CSS.escape(sidebarLabel)}"]`
      : FEED_RAIL_SELECTOR
    const titles = translations['hide-games'] || []
    for (const rail of document.querySelectorAll(rails)) {
      if (rail.closest(FEED_SELECTOR) || rail.parentElement?.closest(rails)) continue
      const cards = new Set(rail.querySelectorAll(GAMES_MODULE_SELECTOR))
      const [group] = findElementsByTextGroups([{ texts: titles }], rail)
      for (const title of group?.elements || []) {
        if (!titles.includes(title.textContent.trim())) continue
        // Stop at the smallest games-only wrapper, not the surrounding News card.
        let card = title.parentElement
        while (card && card !== rail && !card.matches(NEWS_MODULE_SELECTOR)) {
          if (card.matches(GAMES_SECTION_SELECTOR)) {
            cards.add(card)
            break
          }
          card = card.parentElement
        }
      }
      for (const card of cards) {
        if (!card.classList.contains(hiddenClass)) card.classList.add(hiddenClass)
        stale.delete(card)
      }
    }
  }

  for (const card of stale) card.classList.remove(hiddenClass)
}

const getSidebarContainer = (sidebarLabel) => {
  if (typeof sidebarLabel !== 'string' || sidebarLabel === '') return null

  const candidates = document.querySelectorAll('[aria-label]')
  if (!candidates) return null

  for (const el of candidates) {
    if (el.getAttribute?.('aria-label') === sidebarLabel) {
      return el
    }
  }

  return null
}

const showPremium = (translations, includeSidebar = true) => {
  showAncestorIndexByTextContent(
    translations['hide-premium'].top,
    PREMIUM_TOP_ANCESTOR_DEPTH,
    'header'
  )
  if (includeSidebar) {
    const sidebarContainer = getSidebarContainer(translations.common?.sidebar)
    if (sidebarContainer) {
      showAncestorIndexByTextContent(
        translations['hide-premium'].sidebar,
        PREMIUM_SIDEBAR_ANCESTOR_DEPTH,
        sidebarContainer
      )
    }
  }
}

const applyBodyTextGroups = (groups) => {
  if (!groups.length) return

  const results = findElementsByTextGroups(groups)
  for (const result of results) {
    for (const el of result.elements) {
      const ancestor = getAncestorAtIndex(el, result.depth)
      if (!ancestor) continue

      if (result.action === 'hide') {
        addFilterClasses(ancestor, result.mode, false)
      } else {
        removeHideClasses(ancestor)
      }
    }
  }
}

const showAll = (translations) => {
  const onFeedSidebar = hasFeedSidebar()

  if (onFeedSidebar) {
    applyBodyTextGroups([
      {
        texts: translations['hide-follow-recommendations'],
        depth: 2,
        action: 'show',
      },
      { texts: translations['hide-news'], depth: 4, action: 'show' },
      {
        texts: translations['hide-profile-counters'],
        depth: 7,
        action: 'show',
      },
    ])
  }

  showPremium(translations, onFeedSidebar)
  showNotifications()
  showAdvertisement()
}

export const refreshMisc = (
  mode,
  translations,
  config,
  enabled,
  syncDisabled = false
) => {
  if (!translations || !config) return

  const onFeedSidebar = hasFeedSidebar()
  const hideGames = enabled && onFeedSidebar && config['hide-games']
  if (hideGames || syncDisabled) refreshGames(translations, hideGames)

  if (!enabled) {
    if (syncDisabled) showAll(translations)
    return
  }

  // Batch body-level text searches into a single TreeWalker traversal (feed/home routes only)
  if (onFeedSidebar) {
    const bodyGroups = []

    if (config['hide-follow-recommendations']) {
      bodyGroups.push({
        texts: translations['hide-follow-recommendations'],
        depth: 2,
        action: 'hide',
        mode,
      })
    } else if (syncDisabled) {
      bodyGroups.push({
        texts: translations['hide-follow-recommendations'],
        depth: 2,
        action: 'show',
      })
    }

    if (config['hide-news']) {
      bodyGroups.push({
        texts: translations['hide-news'],
        depth: 4,
        action: 'hide',
        mode,
      })
    } else if (syncDisabled) {
      bodyGroups.push({
        texts: translations['hide-news'],
        depth: 4,
        action: 'show',
      })
    }

    if (config['hide-profile-counters']) {
      bodyGroups.push({
        texts: translations['hide-profile-counters'],
        depth: 7,
        action: 'hide',
        mode,
      })
    } else if (syncDisabled) {
      bodyGroups.push({
        texts: translations['hide-profile-counters'],
        depth: 7,
        action: 'show',
      })
    }

    applyBodyTextGroups(bodyGroups)
  }

  if (config['hide-premium']) {
    hideAncestorIndexByTextContent(
      translations['hide-premium'].top,
      PREMIUM_TOP_ANCESTOR_DEPTH,
      mode,
      false,
      'header'
    )
    if (onFeedSidebar) {
      const sidebarContainer = getSidebarContainer(translations.common?.sidebar)
      if (sidebarContainer) {
        hideAncestorIndexByTextContent(
          translations['hide-premium'].sidebar,
          PREMIUM_SIDEBAR_ANCESTOR_DEPTH,
          mode,
          false,
          sidebarContainer
        )
      }
    }
  } else if (syncDisabled) {
    showPremium(translations, onFeedSidebar)
  }

  if (config['hide-notification-count']) {
    hideBySelector(NOTIFICATION_COUNT_SELECTOR, 'hide', false)
  } else if (syncDisabled) {
    showNotifications()
  }

  if (config['hide-advertisements'] || config['hide-promoted']) {
    const advertisementMode = config['hide-promoted'] ? 'hide' : mode
    hideParentBySelector(
      ADVERTISEMENT_CONTAINER_SELECTOR,
      advertisementMode,
      false
    )
  } else if (syncDisabled) {
    showAdvertisement()
  }

  if (config['hide-google-integration']) {
    document.querySelector(GOOGLE_INTEGRATION_SELECTOR)?.remove()
  }
}

export const unfollowAll = async ({
  maxPasses = 50,
  clickDelayMs = 100,
  scrollDelayMs = 1000,
  unfollowPrefixes = [],
  unfollowSuffixes = [],
} = {}) => {
  const clicked = new WeakSet()
  let unfollowedCount = 0
  const selector = [
    ...unfollowPrefixes.map((prefix) => `button[aria-label^="${CSS.escape(prefix)}" i]`),
    ...unfollowSuffixes.map((suffix) => `button[aria-label$="${CSS.escape(suffix)}" i]`),
  ].join(',') || UNFOLLOW_ALL_BUTTON_SELECTOR

  for (let pass = 0; pass < maxPasses; pass++) {
    const buttons = Array.from(
      document.querySelectorAll(selector) || []
    ).filter((button) => !clicked.has(button))

    if (!buttons.length) break

    for (const button of buttons) {
      clicked.add(button)
      if (typeof button.scrollIntoView === 'function') {
        button.scrollIntoView({ block: 'center' })
      } else {
        window.scrollTo(0, (button.offsetTop || 0) - 260)
      }
      button.click()
      unfollowedCount++

      if (clickDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, clickDelayMs))
      }
    }

    window.scrollTo(0, document.body?.scrollHeight || 0)

    if (scrollDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, scrollDelayMs))
    }
  }

  return unfollowedCount
}

export default (_checkNeedUpdate, enabled, mode, translations, config) => {
  refreshMisc(mode, translations, config, enabled, true)
}
