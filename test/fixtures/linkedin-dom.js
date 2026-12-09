// Anonymized LinkedIn DOM fixtures for unit and contract tests.
// To fix a broken selector: paste the anonymized element structure here,
// add a failing test in test/, then update src/constants.js or src/features/.

import { POST_AUTHOR_SELECTOR } from '../../src/constants.js'

export const createMockPost = ({
  textContent = '',
  matchedSelectors = [],
  elements = {},
  ariaLabels = [],
  labels = [],
} = {}) => {
  const selectorSet = new Set(matchedSelectors)
  const matchesAny = (selectorGroup) =>
    selectorGroup
      .split(',')
      .map((s) => s.trim())
      .some((sel) => selectorSet.has(sel))

  const candidates = [
    ...ariaLabels.map((ariaLabel) => ({
      getAttribute: (name) => (name === 'aria-label' ? ariaLabel : null),
      textContent: '',
    })),
    ...labels.map((label) => ({
      getAttribute: () => null,
      textContent: label,
    })),
  ]

  return {
    textContent,
    matches: (selectorGroup) => matchesAny(selectorGroup),
    querySelector: (selectorGroup) =>
      selectorGroup.split(',').map((s) => elements[s.trim()]).find(Boolean) ||
      (matchesAny(selectorGroup) ? {} : null),
    querySelectorAll: () => candidates,
  }
}

const text = (value) => ({ nodeType: 3, nodeValue: value, textContent: value })
const element = (tagName, ...childNodes) => ({
  nodeType: 1,
  tagName,
  childNodes,
  matches: (selectors) => selectors.split(', ').includes(tagName.toLowerCase()),
})

export const LINKEDIN_FIXTURES = {
  keywordPost: () =>
    createMockPost({
      textContent: 'Hiring Manager • Learning C++ today …see more Like',
      elements: {
        'p[data-view-name="feed-commentary"]': element(
          'P',
          text('Learning '),
          element('A', text('C++')),
          element('BR'),
          text('today'),
          element('BUTTON', text('…see more'))
        ),
      },
    }),

  activityPost: (activity) => {
    const header = {
      childNodes: [text('Sam'), { nodeType: 8, textContent: '' }, text(activity)],
    }
    return createMockPost({
      textContent: `Sam${activity} Alex • Following`,
      elements: {
        '[data-view-name="feed-header-text"]': { closest: () => header },
      },
    })
  },

  ordinaryPost: () =>
    createMockPost({
      textContent:
        'Alex Rivera • 1st  2h •  Sharing our notes on speeding up CI builds.',
      matchedSelectors: ['a[href^="https://www.linkedin.com/in/"]'],
      labels: ['Alex Rivera', '2h •'],
    }),

  promotedPostSemantic: () =>
    createMockPost({
      textContent: 'Acme Cloud  Promoted  Scale your workloads faster.',
      matchedSelectors: ['[data-promoted]'],
      labels: ['Acme Cloud', 'Promoted'],
    }),

  promotedPostLabel: () =>
    createMockPost({
      textContent: 'Acme Cloud  Promoted  Scale your workloads faster.',
      labels: ['Acme Cloud', '  Promoted  '],
    }),

  companyImagePost: () =>
    createMockPost({
      textContent: 'Example Corp  3w •  Quarterly product update',
      elements: {
        [POST_AUTHOR_SELECTOR.split(',')[0].trim()]: {
          getAttribute: (name) =>
            name === 'href' ? '/company/example-corp/' : null,
        },
      },
      matchedSelectors: ['[data-view-name="feed-update-image"]'],
      labels: ['Example Corp', '3w •'],
    }),

  likedRepost: () =>
    createMockPost({
      textContent:
        'Sam Lee likes this  Jordan Kim reposted this  1d •  Great writeup!',
      matchedSelectors: ['a[href^="https://www.linkedin.com/in/"]'],
      labels: ['Sam Lee likes this'],
    }),
}
