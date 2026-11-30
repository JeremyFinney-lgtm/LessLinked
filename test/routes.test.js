import assert from 'node:assert/strict'
import test from 'node:test'

import { isAuthorizedPath } from '../src/routes.js'

const authorizedPaths = ['/', '/feed/', '/jobs/', '/messaging/']

test('authorizes the current feed route', () => {
  assert.equal(isAuthorizedPath('/feed/foryou/', authorizedPaths), true)
})

test('authorizes nested pages for existing supported sections', () => {
  assert.equal(isAuthorizedPath('/jobs/search/', authorizedPaths), true)
  assert.equal(isAuthorizedPath('/messaging/thread/123/', authorizedPaths), true)
})

test('only authorizes the root when it exactly matches', () => {
  assert.equal(isAuthorizedPath('/', authorizedPaths), true)
  assert.equal(isAuthorizedPath('/in/example/', authorizedPaths), false)
})

test('rejects paths with a similar prefix outside a section', () => {
  assert.equal(isAuthorizedPath('/feedly/', authorizedPaths), false)
})
