import { JOB_SELECTORS } from '../constants.js'
import {
  addFilterClasses,
  escapeRegExp,
  parseKeywords,
  removeHideClasses,
  resetJobs,
} from '../utils.js'

const JOB_SELECTOR = JOB_SELECTORS.join(',')

let currentConfig
let currentMode = 'hide'
let cachedConfig = null
let cachedMatcher = null
let hasHiddenJobs = false
const evaluatedJobs = new WeakMap()

export const getJobKeywords = (config) => {
  const jobKeywords = parseKeywords(config['job-keywords']).map((keyword) =>
    keyword.toLowerCase()
  )

  if (config['hide-promoted-jobs']) {
    jobKeywords.push('promoted')
  }

  return jobKeywords
}

const getJobMatcher = (config) => {
  if (config && config === cachedConfig && cachedMatcher) {
    return cachedMatcher
  }

  const keywords = getJobKeywords(config)
  const regex = keywords.length
    ? new RegExp(keywords.map(escapeRegExp).join('|'), 'i')
    : null
  const matcher = { keywords, regex }

  if (config) {
    cachedConfig = config
    cachedMatcher = matcher
  }

  return matcher
}

const evaluateJobCard = (card, config, mode, regex) => {
  const text = card.textContent ?? ''
  if (regex.test(text)) {
    addFilterClasses(card, mode)
    hasHiddenJobs = true
  } else {
    removeHideClasses(card)
  }

  evaluatedJobs.set(card, { config, mode })
}

const applyJobFilters = (config, mode, incremental = false, dirtyJobs = null) => {
  if (!window.location.pathname.startsWith('/jobs/')) return

  const { regex } = getJobMatcher(config)

  if (!regex) {
    if (hasHiddenJobs) {
      resetJobs()
      hasHiddenJobs = false
    }
    return
  }

  if (incremental && dirtyJobs && dirtyJobs.size > 0) {
    for (const card of dirtyJobs) {
      if (!card.isConnected) continue
      evaluateJobCard(card, config, mode, regex)
    }
    return
  }

  const cards = document.querySelectorAll(JOB_SELECTOR)

  for (const card of cards) {
    if (incremental) {
      const prev = evaluatedJobs.get(card)
      if (prev && prev.config === config && prev.mode === mode) continue
    }
    evaluateJobCard(card, config, mode, regex)
  }
}

const resetAll = () => {
  hasHiddenJobs = false
  resetJobs()
}

export const refreshJobs = (dirtyJobs = null) => {
  if (!currentConfig?.['main-toggle']) return

  applyJobFilters(currentConfig, currentMode, true, dirtyJobs)
}

export default (_checkNeedUpdate, enabled, mode, config) => {
  currentConfig = config
  currentMode = mode

  if (!enabled) {
    resetAll()
    return
  }

  applyJobFilters(config, mode, false)
}
