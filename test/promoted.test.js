/* global globalThis */

import assert from 'node:assert/strict'
import test from 'node:test'

import { getFilterMode, isPromotedPost } from '../src/features/promoted.js'

const makeElement = ({
  ariaLabel = null,
  children = [],
  textContent = '',
} = {}) => ({
  children,
  getAttribute: (name) => (name === 'aria-label' ? ariaLabel : null),
  textContent,
})

const makePost = ({ semantic = false, candidates = [] } = {}) => ({
  matches: () => semantic,
  querySelector: () => (semantic ? {} : null),
  querySelectorAll: () => candidates,
})

test('detects a promoted post from semantic markup', () => {
  assert.equal(isPromotedPost(makePost({ semantic: true })), true)
})

test('detects an exact promoted label', () => {
  const post = makePost({
    candidates: [makeElement({ textContent: '  Promoted  ' })],
  })

  assert.equal(isPromotedPost(post), true)
})

test('detects an exact promoted aria-label', () => {
  const post = makePost({
    candidates: [
      makeElement({
        ariaLabel: 'Sponsored post',
        children: [makeElement()],
      }),
    ],
  })

  assert.equal(isPromotedPost(post), true)
})

test('does not hide ordinary posts that mention promotion', () => {
  const post = makePost({
    candidates: [
      makeElement({
        textContent: 'We promoted a new engineering manager today.',
      }),
    ],
  })

  assert.equal(isPromotedPost(post), false)
})

test('detects promoted labels with nested markup', () => {
  const post = makePost({
    candidates: [
      makeElement({
        children: [makeElement()],
        textContent: 'Promoted',
      }),
    ],
  })

  assert.equal(isPromotedPost(post), true)
})

test('hard-hides promoted posts in gentle mode', () => {
  assert.equal(getFilterMode(true, 'dim'), 'hide')
})

test('preserves gentle mode for ordinary filtered posts', () => {
  assert.equal(getFilterMode(false, 'dim'), 'dim')
})

test('uses TreeWalker on DOM Nodes instead of broad div/span/p querySelectorAll', () => {
  const originalDocument = globalThis.document
  const originalNode = globalThis.Node
  const originalNodeFilter = globalThis.NodeFilter

  class FakeNode {}

  const parentSpan = { textContent: 'Promoted', parentElement: null }
  const textNodes = [
    { nodeValue: 'Long ordinary post body text that should be skipped quickly', parentElement: {} },
    { nodeValue: 'Pro', parentElement: parentSpan },
  ]
  const queriedSelectors = []

  const post = Object.assign(new FakeNode(), {
    matches: () => false,
    querySelector: () => null,
    querySelectorAll: (selector) => {
      queriedSelectors.push(selector)
      return []
    },
  })
  parentSpan.parentElement = post

  globalThis.Node = FakeNode
  globalThis.NodeFilter = { SHOW_TEXT: 4 }
  globalThis.document = {
    createTreeWalker: () => {
      let i = 0
      return { nextNode: () => textNodes[i++] || null }
    },
  }

  try {
    assert.equal(isPromotedPost(post), true)
    assert.deepEqual(queriedSelectors, ['[aria-label]'])
  } finally {
    globalThis.document = originalDocument
    globalThis.Node = originalNode
    globalThis.NodeFilter = originalNodeFilter
  }
})
