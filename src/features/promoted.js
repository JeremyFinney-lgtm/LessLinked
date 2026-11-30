import { PROMOTED_LABELS, PROMOTED_SELECTOR } from '../constants.js'

const labelMatchers = new WeakMap()

const normalizeLabel = (text, maxLength) => {
  if (!text) return ''

  const trimmed = text.trim()
  if (!trimmed || trimmed.length > maxLength * 2) return ''

  return trimmed.replace(/\s+/g, ' ').toLowerCase()
}

const getLabelMatcher = (labels) => {
  if (!labelMatchers.has(labels)) {
    const exact = new Set(labels)
    const maxLength = Math.max(...labels.map((label) => label.length))
    labelMatchers.set(labels, {
      exact,
      maxLength,
      isPromotedLabel: (text) => exact.has(normalizeLabel(text, maxLength)),
    })
  }
  return labelMatchers.get(labels)
}

export const isPromotedPost = (post, labels = PROMOTED_LABELS) => {
  if (post.matches?.(PROMOTED_SELECTOR) || post.querySelector?.(PROMOTED_SELECTOR)) {
    return true
  }

  const { exact, maxLength, isPromotedLabel } = getLabelMatcher(labels)
  if (isPromotedLabel(post.getAttribute?.('aria-label'))) return true

  if (
    typeof document !== 'undefined' &&
    typeof Node !== 'undefined' &&
    post instanceof Node &&
    typeof document.createTreeWalker === 'function'
  ) {
    const ariaElements = post.querySelectorAll('[aria-label]')
    for (const element of ariaElements) {
      if (isPromotedLabel(element.getAttribute('aria-label'))) return true
    }

    const walker = document.createTreeWalker(post, NodeFilter.SHOW_TEXT)
    const checkedAncestors = new Set()
    let textNode

    while ((textNode = walker.nextNode())) {
      const normalized = normalizeLabel(textNode.nodeValue, maxLength)
      if (!normalized) continue
      if (exact.has(normalized)) return true

      // Only inspect parent textContent when a short text node is a prefix of a promoted label (e.g. split spans)
      if (normalized.length < maxLength && labels.some((label) => label.startsWith(normalized))) {
        let ancestor = textNode.parentElement
        for (let depth = 0; depth < 2 && ancestor && ancestor !== post; depth++) {
          if (!checkedAncestors.has(ancestor)) {
            checkedAncestors.add(ancestor)
            if (isPromotedLabel(ancestor.textContent)) return true
          }
          ancestor = ancestor.parentElement
        }
      }
    }

    return false
  }

  const candidates = post.querySelectorAll('span, p, div, [aria-label]')

  for (const element of candidates) {
    const ariaLabel = element.getAttribute?.('aria-label')
    if (isPromotedLabel(ariaLabel)) return true
    if (isPromotedLabel(element.textContent)) return true
  }

  return false
}

export const getFilterMode = (promoted, mode) => (promoted ? 'hide' : mode)
