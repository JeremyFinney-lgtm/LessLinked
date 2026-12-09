/* global globalThis */

const defaults = {
  // Generals
  'gentle-mode': true,
  'main-toggle': true,
  'wide-mode': false,
  // Feed
  'hide-whole-feed': false,
  'hide-by-age': 'week',
  'feed-keywords': '',
  'feed-keywords-case-sensitive': false,
  'feed-keywords-content-only': false,
  'hide-shared': false,
  'hide-videos': false,
  'hide-liked': true,
  'hide-suggested': true,
  'hide-other-reactions': false,
  'sort-by-recent': true,
  'hide-carousels': false,
  'hide-by-companies': true,
  'hide-by-people': false,
  'hide-commented-on': false,
  'hide-followed': true,
  'hide-images': false,
  'hide-links': false,
  'hide-polls': true,
  'hide-promoted': true,
  // Misc
  'disable-postcount-prompt': false,
  'hide-premium': true,
  'hide-advertisements': true,
  'hide-follow-recommendations': true,
  'hide-news': false,
  'hide-games': true,
  'hide-notification-count': false,
  'hide-profile-counters': false,
  'hide-google-integration': false,
  // Jobs
  'job-keywords': '',
  'hide-promoted-jobs': false,
}

const initializeStorage = async () => {
  try {
    const stored = await chrome.storage.local.get(Object.keys(defaults))
    const missingDefaults = Object.fromEntries(
      Object.entries(defaults).filter(([key]) => stored[key] === undefined)
    )

    if (Object.keys(missingDefaults).length > 0) {
      await chrome.storage.local.set(missingDefaults)
    }
  } catch (error) {
    console.error('LessLinked: Failed to initialize storage defaults:', error)
  }
}

chrome.runtime.onInstalled.addListener(() => {
  initializeStorage()
})
chrome.runtime.onStartup.addListener(() => {
  initializeStorage()
})

if (
  chrome.action?.onClicked &&
  (chrome.sidePanel?.open || globalThis.browser?.sidebarAction?.toggle)
) {
  chrome.action.onClicked.addListener(async (tab) => {
    if (globalThis.browser?.sidebarAction?.toggle) {
      try {
        await globalThis.browser.sidebarAction.toggle()
      } catch (error) {
        console.error('LessLinked: Failed to toggle Firefox sidebar:', error)
      }
      return
    }

    if (!Number.isInteger(tab?.windowId)) {
      console.error('LessLinked: Cannot open side panel without a window.')
      return
    }

    try {
      await chrome.sidePanel.open({ windowId: tab.windowId })
    } catch (error) {
      console.error('LessLinked: Failed to open side panel:', error)
    }
  })
}
