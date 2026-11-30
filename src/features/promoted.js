import { PROMOTED_LABELS, PROMOTED_SELECTOR } from '../constants.js'

const PROMOTED_LABEL_SET = new Set(PROMOTED_LABELS)
const MAX_PROMOTED_LABEL_LENGTH = Math.max(
  ...PROMOTED_LABELS.map((label) => label.length)
)

const normalizeLabel = (text) => {
  if (!text) return ''

  const trimmed = text.trim()
  if (!trimmed || trimmed.length > MAX_PROMOTED_LABEL_LENGTH * 2) return ''

  return trimmed.replace(/\s+/g, ' ').toLowerCase()
}

const isPromotedLabel = (text) => {
  const normalized = normalizeLabel(text)
  return normalized !== '' && PROMOTED_LABEL_SET.has(normalized)
}

const isPromotedPrefix = (normalized) =>
  normalized.length > 0 &&
  normalized.length < MAX_PROMOTED_LABEL_LENGTH &&
  PROMOTED_LABELS.some((label) => label.startsWith(normalized))

export const isPromotedPost = (post) => {
  if (post.matches?.(PROMOTED_SELECTOR) || post.querySelector?.(PROMOTED_SELECTOR)) {
    return true
  }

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
      const normalized = normalizeLabel(textNode.nodeValue)
      if (!normalized) continue
      if (PROMOTED_LABEL_SET.has(normalized)) return true

      // Only inspect parent textContent when a short text node is a prefix of a promoted label (e.g. split spans)
      if (isPromotedPrefix(normalized)) {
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
