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
let currentPromotedLabels
let currentMode = 'hide'
let cachedConfig = null
let cachedPromotedLabels
let cachedMatcher = null
let hasHiddenJobs = false
const evaluatedJobs = new WeakMap()

export const getJobKeywords = (config, promotedLabels = ['promoted']) => {
  const jobKeywords = parseKeywords(config['job-keywords']).map((keyword) =>
    keyword.toLowerCase()
  )

  if (config['hide-promoted-jobs']) {
    jobKeywords.push(...promotedLabels)
  }

  return jobKeywords
}

const getJobMatcher = (config) => {
  if (config && config === cachedConfig && cachedPromotedLabels === currentPromotedLabels && cachedMatcher) {
    return cachedMatcher
  }

  const keywords = getJobKeywords(config, currentPromotedLabels)
  const regex = keywords.length
    ? new RegExp(keywords.map(escapeRegExp).join('|'), 'i')
    : null
  const matcher = { keywords, regex }

  if (config) {
    cachedConfig = config
    cachedPromotedLabels = currentPromotedLabels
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

export default (_checkNeedUpdate, enabled, mode, config, translations) => {
  currentConfig = config
  currentPromotedLabels = translations?.promotedJobLabels
  currentMode = mode

  if (!enabled) {
    resetAll()
    return
  }

  applyJobFilters(config, mode, false)
}
