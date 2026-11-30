import {
  BLOCKED_SELECTOR,
  DEFAULT_LOCALE,
  FEED_SELECTOR,
  JOB_SELECTORS,
  POST_SELECTOR,
  PRISTINE_SELECTOR,
  SUPPORTED_LOCALES,
  VISIBLE_SELECTOR,
} from './constants.js'

export const FILTER_CLASSES = {
  hide: 'lesslinked-hide',
  dim: 'lesslinked-dim',
  icon: 'lesslinked-show-icon',
}

export const getFilterClass = (mode) =>
  mode === 'hide' ? FILTER_CLASSES.hide : FILTER_CLASSES.dim

const isPageRoot = (element) => {
  if (typeof document === 'undefined') return false

  return (
    element === document.documentElement ||
    element === document.body ||
    element?.id === 'root'
  )
}

export const addFilterClasses = (element, mode, showIcon = true) => {
  if (!element) return

  if (isPageRoot(element)) {
    removeHideClasses(element)
    return
  }

  const targetClass = getFilterClass(mode)
  const otherClass =
    mode === 'hide' ? FILTER_CLASSES.dim : FILTER_CLASSES.hide
  const { classList } = element

  // Avoid redundant remove/add DOM mutations when classes already match
  if (typeof classList.contains === 'function') {
    if (classList.contains(otherClass)) classList.remove(otherClass)
    if (!classList.contains(targetClass)) classList.add(targetClass)

    const hasIcon = classList.contains(FILTER_CLASSES.icon)
    if (showIcon && !hasIcon) {
      classList.add(FILTER_CLASSES.icon)
    } else if (!showIcon && hasIcon) {
      classList.remove(FILTER_CLASSES.icon)
    }
    return
  }

  removeHideClasses(element)
  classList.add(targetClass)

  if (showIcon) classList.add(FILTER_CLASSES.icon)
}

export const removeHideClasses = (element) => {
  if (!element) return

  const { classList } = element
  if (
    typeof classList.contains === 'function' &&
    !classList.contains(FILTER_CLASSES.hide) &&
    !classList.contains(FILTER_CLASSES.dim) &&
    !classList.contains(FILTER_CLASSES.icon)
  ) {
    return
  }

  classList.remove(
    FILTER_CLASSES.hide,
    FILTER_CLASSES.dim,
    FILTER_CLASSES.icon
  )
}

export const getAncestorAtIndex = (element, index) => {
  let ancestor = element

  for (let i = 1; i <= index; i++) {
    ancestor = ancestor?.parentElement
    if (!ancestor) return null
  }

  return ancestor
}

export const hideBySelector = (selectors, mode, showIcon = true) => {
  const selector = Array.isArray(selectors) ? selectors.join(',') : selectors

  const elements = document.querySelectorAll(selector)

  for (let el of elements) addFilterClasses(el, mode, showIcon)
}

export const showBySelector = (selectors) => {
  const selector = Array.isArray(selectors) ? selectors.join(',') : selectors

  const elements = document.querySelectorAll(selector)

  for (let el of elements) removeHideClasses(el)
}

export const hideParentBySelector = (
  selectors,
  mode,
  showIcon = true
) => {
  const selector = Array.isArray(selectors) ? selectors.join(',') : selectors

  const elements = document.querySelectorAll(selector)

  for (let el of elements) {
    const parent = el.parentElement
    if (!parent) continue

    addFilterClasses(parent, mode, showIcon)
  }
}

export const showParentBySelector = (selectors) => {
  const selector = Array.isArray(selectors) ? selectors.join(',') : selectors

  const elements = document.querySelectorAll(selector)

  for (let el of elements) removeHideClasses(el.parentElement)
}

export const hideAncestorIndexBySelector = (
  selectors,
  index,
  mode,
  showIcon = true
) => {
  const selector = Array.isArray(selectors) ? selectors.join(',') : selectors

  const elements = document.querySelectorAll(selector)

  for (let el of elements) {
    const ancestor = getAncestorAtIndex(el, index)
    if (!ancestor) continue

    addFilterClasses(ancestor, mode, showIcon)
  }
}

export const showAncestorIndexBySelector = (selectors, index) => {
  const selector = Array.isArray(selectors) ? selectors.join(',') : selectors

  const elements = document.querySelectorAll(selector)

  for (let el of elements) {
    const ancestor = getAncestorAtIndex(el, index)
    if (!ancestor) continue

    removeHideClasses(ancestor)
  }
}

const SKIPPED_WALKER_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG'])

export const findElementsByTextGroups = (groups, containerSelector) => {
  const normalizedGroups = groups
    .map((group) => ({
      ...group,
      texts: (Array.isArray(group.texts) ? group.texts : [group.texts]).filter(
        Boolean
      ),
      matches: new Set(),
    }))
    .filter((group) => group.texts.length > 0)

  if (!normalizedGroups.length) return []

  const root =
    typeof containerSelector === 'string'
      ? document.querySelector(containerSelector)
      : containerSelector || document.body

  if (!root) return normalizedGroups.map((group) => ({ ...group, elements: [] }))

  const feed = containerSelector ? null : document.querySelector(FEED_SELECTOR)
  // Include SHOW_ELEMENT so returning FILTER_REJECT on the feed container prunes its entire subtree
  const whatToShow = NodeFilter.SHOW_ELEMENT
    ? NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
    : NodeFilter.SHOW_TEXT

  const walker = document.createTreeWalker(root, whatToShow, {
    acceptNode: (node) => {
      if (node.nodeType === 1) {
        if (node === feed || SKIPPED_WALKER_TAGS.has(node.tagName)) {
          return NodeFilter.FILTER_REJECT
        }
        return NodeFilter.FILTER_SKIP
      }

      if (!node.nodeValue || !node.nodeValue.trim()) {
        return NodeFilter.FILTER_SKIP
      }

      return NodeFilter.FILTER_ACCEPT
    },
  })

  let node
  while ((node = walker.nextNode())) {
    const value = node.nodeValue
    const parent = node.parentElement
    if (!parent) continue

    for (const group of normalizedGroups) {
      if (group.texts.some((text) => value.includes(text))) {
        group.matches.add(parent)
      }
    }
  }

  return normalizedGroups.map((group) => ({
    ...group,
    elements: Array.from(group.matches),
  }))
}

const findElementsByTextContent = (textContents, containerSelector) => {
  const results = findElementsByTextGroups(
    [{ texts: textContents }],
    containerSelector
  )
  return results[0]?.elements || []
}

export const hideAncestorIndexByTextContent = (
  textContent,
  index,
  mode,
  showIcon = true,
  containerSelector
) => {
  const elements = findElementsByTextContent(textContent, containerSelector)

  for (let el of elements) {
    const ancestor = getAncestorAtIndex(el, index)
    if (!ancestor) continue

    addFilterClasses(ancestor, mode, showIcon)
  }
}

export const showAncestorIndexByTextContent = (
  textContent,
  index,
  containerSelector
) => {
  const elements = findElementsByTextContent(textContent, containerSelector)

  for (let el of elements) {
    const ancestor = getAncestorAtIndex(el, index)
    if (!ancestor) continue

    removeHideClasses(ancestor)
  }
}

export const getCustomSelector = (selectors, type) => {
  let result = []

  const arr = Array.isArray(selectors) ? selectors : [selectors]

  switch (type) {
    case 'all':
      result = arr
      break
    case 'blocked':
      result = arr.map((selector) => `${selector}${BLOCKED_SELECTOR}`)
      break
    case 'shown':
      result = arr.map((selector) => `${selector}${VISIBLE_SELECTOR}`)
      break
    case 'pristine':
      result = arr.map(
        (selector) =>
          `${selector}${VISIBLE_SELECTOR},${selector}${PRISTINE_SELECTOR}`
      )
      break
  }

  return result.join(',')
}

const revealHandlers = new WeakMap()

export const clearPostRevealHandler = (post) => {
  const handler = revealHandlers.get(post)
  if (!handler) return

  post.removeEventListener('click', handler)
  revealHandlers.delete(post)
}

export const hidePost = (post, mode) => {
  addFilterClasses(post, mode)

  if (!revealHandlers.has(post)) {
    const reveal = () => {
      removeHideClasses(post)
      post.dataset.hidden = 'shown'
      revealHandlers.delete(post)
    }

    revealHandlers.set(post, reveal)
    post.addEventListener('click', reveal, { once: true })
  }

  // Add attribute to track already hidden posts
  post.dataset.hidden = true
}

export const resetShownPosts = () => {
  const posts = document.querySelectorAll(
    getCustomSelector(POST_SELECTOR, 'shown')
  )

  posts.forEach((post) => {
    clearPostRevealHandler(post)
    removeHideClasses(post)
    delete post.dataset.hidden
  })
}

export const resetBlockedPosts = () => {
  const posts = document.querySelectorAll(
    getCustomSelector(POST_SELECTOR, 'blocked')
  )

  posts.forEach((post) => {
    clearPostRevealHandler(post)
    removeHideClasses(post)
    delete post.dataset.hidden
  })
}

export const resetJobs = () => {
  const posts = document.querySelectorAll(getCustomSelector(JOB_SELECTORS, 'all'))

  posts.forEach((post) => {
    clearPostRevealHandler(post)
    removeHideClasses(post)
    delete post.dataset.hidden
  })
}

export const parseKeywords = (raw) => {
  if (typeof raw !== 'string') return []

  return raw
    .split(',')
    .map((keyword) => keyword.trim())
    .filter(Boolean)
}

let activeToastTimer = null

export const showToast = (message, durationMs = 6000) => {
  if (typeof document === 'undefined' || !document.body) return

  let toast = document.getElementById('lesslinked-toast')
  if (!toast) {
    toast = document.createElement('div')
    toast.id = 'lesslinked-toast'
    toast.className = 'lesslinked-toast'
    toast.setAttribute('role', 'status')
    toast.setAttribute('aria-live', 'polite')
    toast.addEventListener('click', () => {
      toast.remove()
      if (activeToastTimer !== null) {
        clearTimeout(activeToastTimer)
        activeToastTimer = null
      }
    })
    document.body.appendChild(toast)
  }

  toast.textContent = message

  if (activeToastTimer !== null) {
    clearTimeout(activeToastTimer)
  }

  activeToastTimer = setTimeout(() => {
    toast.remove()
    activeToastTimer = null
  }, durationMs)
}

export const hideAncestorByChildSelector = (
  childSelector,
  ancestorSelector,
  mode,
  showIcon = true
) => {
  const selector = Array.isArray(childSelector)
    ? childSelector.join(',')
    : childSelector

  const elements = document.querySelectorAll(selector)

  for (let el of elements) {
    const parent = el.closest(ancestorSelector)

    if (!parent) continue

    addFilterClasses(parent, mode, showIcon)

    parent.dataset.hidden = true
  }
}

export const showAncestorByChildSelector = (
  childSelector,
  ancestorSelector
) => {
  const elements = document.querySelectorAll(childSelector)
  for (let el of elements) {
    const ancestor = el.closest(ancestorSelector)

    if (!ancestor) continue

    removeHideClasses(ancestor)

    ancestor.dataset.hidden = false
  }
}

const loadLocale = async (locale) => {
  const url = chrome.runtime.getURL(`src/locales/${locale}.json`)

  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`LessLinked: no locale file for "${locale}"`)
  }

  const data = await response.json()
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error(`LessLinked: invalid locale payload for "${locale}"`)
  }

  return data
}

export const escapeRegExp = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const yieldToMain = () => {
  if (
    typeof self !== 'undefined' &&
    self.scheduler &&
    typeof self.scheduler.yield === 'function'
  ) {
    return self.scheduler.yield()
  }

  return new Promise((resolve) => setTimeout(resolve, 0))
}

export const getLocaleTranslations = async () => {
  const lang = document.documentElement.lang || DEFAULT_LOCALE

  const baseLanguage = lang.toLowerCase().split('-')[0]
  const locale = baseLanguage === 'id' ? 'in' : baseLanguage

  if (!SUPPORTED_LOCALES.has(locale)) {
    return loadLocale(DEFAULT_LOCALE)
  }

  try {
    return await loadLocale(locale)
  } catch {
    return loadLocale(DEFAULT_LOCALE)
  }
}

export const shallowEqual = (obj1, obj2) => {
  if (obj1 === obj2) return true

  const keys1 = Object.keys(obj1)
  const keys2 = Object.keys(obj2)

  if (keys1.length !== keys2.length) return false

  for (const key of keys1) {
    if (!Object.prototype.hasOwnProperty.call(obj2, key)) return false
    if (obj1[key] !== obj2[key]) return false
  }

  return true
}
