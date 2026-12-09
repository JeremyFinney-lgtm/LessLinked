'use strict'

// Prevent duplicate initialization (e.g. re-injection); avoids spawning extra contexts/workers
if (self.__lesslinkedInit) {
  // already initialized, do nothing
} else {
  self.__lesslinkedInit = true

  ;(async () => {
    try {
      await import(chrome.runtime.getURL('src/index.js'))
    } catch (error) {
      console.error('Failed to import LessLinked extension index.js:', error)
    }
  })()
}
