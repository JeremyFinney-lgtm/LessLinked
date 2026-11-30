'use strict'

// Prevent duplicate initialization (e.g. re-injection); avoids spawning extra contexts/workers
if (self.__lesslinkedInit) {
  // already initialized, do nothing
} else {
  self.__lesslinkedInit = true

  // Dynamically import the extension's main code as an ES module
  const src = chrome.runtime.getURL('src/index.js')

  import(src).catch((e) => {
    console.error('Failed to import LessLinked extension index.js:', e)
  })
}
