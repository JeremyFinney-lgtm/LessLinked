// Anonymized LinkedIn DOM fixtures for unit and contract tests.
// To fix a broken selector: paste the anonymized element structure here,
// add a failing test in test/, then update src/constants.js or src/features/.

export const createMockPost = ({
  textContent = '',
  matchedSelectors = [],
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
    querySelector: (selectorGroup) => (matchesAny(selectorGroup) ? {} : null),
    querySelectorAll: () => candidates,
  }
}

export const LINKEDIN_FIXTURES = {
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
      matchedSelectors: [
        'a[href^="https://www.linkedin.com/company/"]',
        '[data-view-name="feed-update-image"]',
      ],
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
