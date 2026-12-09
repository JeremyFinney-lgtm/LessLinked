import { initializeStorage } from './service_worker_common.js'

chrome.runtime.onInstalled.addListener(() => {
  initializeStorage()
})
chrome.runtime.onStartup.addListener(() => {
  initializeStorage()
})

if (chrome.action?.onClicked && chrome.sidePanel?.open) {
  chrome.action.onClicked.addListener(async (tab) => {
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
