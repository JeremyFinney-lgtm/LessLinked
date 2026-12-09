/* global globalThis */

import { initializeStorage } from './service_worker_common.js'

chrome.runtime.onInstalled.addListener(() => {
  initializeStorage()
})
chrome.runtime.onStartup.addListener(() => {
  initializeStorage()
})

if (
  chrome.action?.onClicked &&
  globalThis.browser?.sidebarAction?.toggle
) {
  chrome.action.onClicked.addListener(async () => {
    try {
      await globalThis.browser.sidebarAction.toggle()
    } catch (error) {
      console.error('LessLinked: Failed to toggle Firefox sidebar:', error)
    }
  })
}
