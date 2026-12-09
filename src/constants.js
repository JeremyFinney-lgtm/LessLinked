// Job selectors
export const JOB_SELECTORS = ['.job-card-container', 'div[data-job-id]']

// Feed selectors
export const FEED_SELECTOR =
  "[componentkey='container-update-list_mainFeed-lazy-container']"

export const POST_SELECTOR = `${FEED_SELECTOR} > div[data-lazy-mount-id] > div[data-display-contents="true"] > div`

export const POST_CONTENT_SELECTOR = [
  'p[data-view-name="feed-commentary"]',
  '[role="listitem"] > [data-display-contents="true"] > div > p > [data-testid="expandable-text-box"]',
  '.update-components-text',
  '.feed-shared-update-v2__description',
].join(',')

export const POST_AUTHOR_SELECTOR = [
  'a[data-view-name="actor-name"]',
  '.update-components-actor__container-link',
  '.feed-shared-actor__container-link',
  '.feed-shared-actor__name',
].join(',')

export const ACTIVITY_HEADER_SELECTOR =
  '[data-view-name="feed-header-text"], .update-components-header__text-view, .feed-shared-header__text-view'

export const DROPDOWN_TRIGGER_SELECTOR =
  'div[data-view-name="feed-nav-feed-sort-toggle"]'

export const RECENT_OPTION_SELECTOR =
  'div[data-view-name="feed-sort-view-set-recent"]'

export const WIDE_MODE_SELECTOR = 'main > div'

export const PREMIUM_NAV_UPSELL_SELECTOR =
  '[data-view-name="premium-nav-upsell-text"]'

export const PREMIUM_IDENTITY_UPSELL_SELECTOR =
  '[data-view-name="identity-module-upsell"]'

export const VIDEO_KEYWORD = 'video'
export const IMAGE_KEYWORD = 'data-view-name="feed-update-image"'
export const CAROUSEL_KEYWORD = 'data-view-name="feed-document-container"'
export const POLLS_KEYWORD = 'poll'
export const LINKS_KEYWORD = 'https://lnkd.in/'
export const VIDEO_SELECTOR = 'video, [data-view-name*="video" i], [class*="video"]'
export const IMAGE_SELECTOR = '[data-view-name="feed-update-image"]'
export const CAROUSEL_SELECTOR = '[data-view-name="feed-document-container"]'
export const POLLS_SELECTOR = [
  '[data-view-name*="poll" i]', '[class*="poll"]', '[aria-label*="poll" i]', '[aria-label*="encuesta" i]',
  ...['enquete', 'sondage', 'umfrage', 'पोल', 'मतदान'].map((label) => `[aria-label~="${label}" i]`),
  '[aria-label*="jajak pendapat" i]',
].join(',')
export const LINKS_SELECTOR = 'a[href^="https://lnkd.in/"]'
export const BY_COMPANIES_SELECTOR = 'a[href*="/company/" i]'
export const BY_PEOPLE_SELECTOR = 'a[href*="/in/" i]'
export const PROMOTED_SELECTORS = [
  '[data-view-name*="feed-promot" i]',
  '[data-view-name*="feed-sponsor" i]',
  '[componentkey*="promot" i]',
  '[componentkey*="sponsor" i]',
  '[data-ad-id]',
  '[data-promoted]',
  '[data-sponsored]',
]
export const PROMOTED_SELECTOR = PROMOTED_SELECTORS.join(',')

export const PROMOTED_LABELS = [
  'promoted',
  'promoted post',
  'sponsored',
  'sponsored post',
]
export const DEFAULT_FEED_ACTIVITY = {
  'hide-shared': ['reposted'],
  'hide-followed': [
    'follows',
    'followed',
    'is following',
    'are following',
    'others follow',
    'started following',
  ],
  'hide-liked': ['likes this', 'like this'],
  'hide-other-reactions': [
    'loves this',
    'finds this insightful',
    'celebrates this',
    'is curious about this',
    'supports this',
    'finds this funny',
  ],
  'hide-commented-on': ['commented'],
  'hide-suggested': ['Suggested'],
}
export const BY_COMPANIES_KEYWORD = '/company/'
export const BY_PEOPLE_KEYWORD = '/in/'

// Visibility selectors
export const PRISTINE_SELECTOR = ':not([data-hidden])'
export const VISIBLE_SELECTOR = '[data-hidden=false]'
export const BLOCKED_SELECTOR = '[data-hidden=true]'

// Misc selectors
export const FOLLOWS_SELECTOR = '[data-view-name="edge-creation-follow-action"]'

export const ADVERTISEMENT_CONTAINER_SELECTOR = [
  'iframe[componentkey*="feed_ad" i]',
  'iframe[data-view-name*="advertisement" i]',
  'iframe[aria-label*="advertisement" i]',
  'iframe[title*="advertisement" i]',
  'iframe[aria-label*="publicidad" i]',
  'iframe[title*="publicidad" i]',
  ...['publicidade', 'publicité', 'werbung', 'विज्ञापन', 'iklan'].flatMap((label) => [
    `iframe[aria-label~="${label}" i]`, `iframe[title~="${label}" i]`,
  ]),
]

export const PROFILE_COUNTERS_SELECTOR =
  "[data-view-name^='home-nav-left-rail-growth-widgets']"

export const NOTIFICATION_COUNT_SELECTOR =
  "[data-view-name='navigation-notifications'] > span > svg + span"

export const NEWS_MODULE_SELECTOR = '[data-view-name="news-module"]'

export const FEED_RAIL_SELECTOR =
  `aside, [role="complementary"], .scaffold-layout__aside, ${NEWS_MODULE_SELECTOR}`
export const GAMES_MODULE_SELECTOR =
  '[data-view-name="games-module"], .news-module__puzzle-section'
const gameLink = 'a:is([href^="/games/"], [href^="https://www.linkedin.com/games/"], [href^="https://linkedin.com/games/"])'
export const GAMES_SECTION_SELECTOR =
  `:is(div, section, article):has(${gameLink}):not(:has(a[href]:not(${gameLink})))`

export const PREMIUM_UPSELL_CARD_SELECTOR =
  '[data-view-name="premium-upsell-card"]'

export const FOLLOW_PAGE_URL = '/mynetwork/network-manager/people-follow'

export const UNFOLLOW_ALL_BUTTON_SELECTOR =
  'button[aria-label^="Click to stop"]'

export const GOOGLE_INTEGRATION_SELECTOR = '.google-auth-button'

export const DEFAULT_LOCALE = 'en'

export const SUPPORTED_LOCALES = new Set([
  'ar',
  'bn',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es',
  'fa',
  'fi',
  'fr',
  'hi',
  'hu',
  'in',
  'it',
  'iw',
  'ja',
  'ko',
  'mr',
  'ms',
  'nl',
  'no',
  'pa',
  'pl',
  'pt',
  'ro',
  'ru',
  'sv',
  'te',
  'th',
  'tl',
  'tr',
  'uk',
  'vi',
  'zh',
])
