import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { getFeedMatchers, matchesFeedPost } from '../src/features/feed.js'
import { getJobKeywords } from '../src/features/jobs.js'
import { isPromotedPost } from '../src/features/promoted.js'
import { createMockPost, LINKEDIN_FIXTURES } from './fixtures/linkedin-dom.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const readRepoFile = (...segments) =>
  fs.readFileSync(path.join(repoRoot, ...segments), 'utf8')

test('browser catalogs translate every message, popup control and tooltip', () => {
  const manifest = JSON.parse(readRepoFile('manifest.json'))
  const popup = readRepoFile('src', 'popup', 'popup.html')
  const english = JSON.parse(readRepoFile('_locales', manifest.default_locale, 'messages.json'))
  const keys = Array.from(popup.matchAll(/data-i18n="([^"]+)"/g), (m) => m[1])
  for (const field of [manifest.name, manifest.description]) {
    keys.push(/^__MSG_(\w+)__$/.exec(field)[1])
  }
  for (const [, id] of popup.matchAll(/(?:data-tab|data-action|<label for|<input\s+id)="([^"]+)"/g)) {
    const key = id.replace(/-/g, '_')
    keys.push(`label_${key}`, `hint_${key}`)
  }
  for (const key of keys) {
    assert.ok(english[key]?.message, key)
  }
  for (const locale of ['en', 'es', 'pt_BR', 'fr', 'hi', 'de', 'id']) {
    const catalog = JSON.parse(readRepoFile('_locales', locale, 'messages.json'))
    assert.equal(catalog.uiLanguage.message, locale.replace('_', '-'))
    assert.deepEqual(Object.keys(catalog).sort(), Object.keys(english).sort(), locale)
    for (const [key, { message, placeholders }] of Object.entries(catalog)) {
      assert.ok(message.trim(), `${locale}: ${key}`)
      assert.deepEqual(message.match(/\$\w+\$/g), english[key].message.match(/\$\w+\$/g), `${locale}: ${key}`)
      for (const [name, { content }] of Object.entries(english[key].placeholders || {})) {
        assert.equal(placeholders?.[name]?.content, content, `${locale}: ${key}.${name}`)
      }
    }
  }
})

test('localized page filters recognize activity, age and sponsorship without matching ordinary prose', () => {
  for (const [locale, comment, recent, older, sponsored] of [
    ['pt', 'comentou', '1 sem', '2 semanas', 'Patrocinado'],
    ['fr', 'a commenté', '1 sem.', 'il y a 2 semaines', 'Sponsorisé'],
    ['hi', 'ने टिप्पणी की।', '१ सप्ताह पहले', '२० सप्ताह पहले', 'प्रायोजित'],
    ['de', 'hat dies kommentiert', '1 Wo.', 'vor 2 Wochen', 'Gesponsert'],
    ['in', 'mengomentari ini', '1 minggu yang lalu', '2 minggu yang lalu', 'Dipromosikan'],
  ]) {
    const dict = JSON.parse(readRepoFile('src', 'locales', `${locale}.json`))
    const config = { 'hide-commented-on': true, 'hide-by-age': 'week', 'hide-promoted-jobs': true }
    const matchers = getFeedMatchers(config, dict)
    const header = LINKEDIN_FIXTURES.activityPost(comment)
    assert.equal(matchesFeedPost(header, matchers), true, locale)
    assert.equal(matchesFeedPost(header, getFeedMatchers(config)), false, locale)
    assert.equal(matchesFeedPost(createMockPost({ textContent: comment }), matchers), false, locale)
    for (const [stamp, expected] of [[recent, false], [older, true]]) {
      assert.equal(matchesFeedPost(createMockPost({ textContent: `${stamp} •` }), matchers), expected, stamp)
    }
    assert.equal(isPromotedPost(createMockPost({ labels: [sponsored] }), matchers.promotedLabels), true, locale)
    assert.equal(isPromotedPost(createMockPost({ labels: [`Label: ${sponsored}`] }), matchers.promotedLabels), false, locale)
    assert.ok(getJobKeywords(config, dict.promotedJobLabels).includes(sponsored.toLowerCase()), locale)
  }
})

test('Spanish feed and job filters use the page dictionary, not the browser UI language', () => {
  const es = JSON.parse(readRepoFile('src', 'locales', 'es.json'))
  const config = { 'hide-liked': true, 'hide-by-age': 'week', 'hide-promoted-jobs': true }
  const spanish = getFeedMatchers(config, es)
  const english = getFeedMatchers(config)
  const liked = createMockPost({ textContent: 'A Ana le gusta esto' })
  assert.equal(matchesFeedPost(liked, spanish), true)
  assert.equal(matchesFeedPost(liked, english), false)
  for (const [timestamp, expected] of [['1 sem. •', false], ['2 semanas •', true], ['1 mes •', true], ['3 días •', false]]) {
    assert.equal(matchesFeedPost(createMockPost({ textContent: timestamp }), spanish), expected, timestamp)
  }
  const ad = createMockPost({ ariaLabels: ['Publicación patrocinada'] })
  assert.equal(isPromotedPost(ad, spanish.promotedLabels), true)
  assert.equal(isPromotedPost(ad, english.promotedLabels), false)
  assert.equal(isPromotedPost(createMockPost({ labels: ['Diseñamos una campaña de publicidad.'] }), spanish.promotedLabels), false)
  assert.ok(getJobKeywords(config, es.promotedJobLabels).includes('promocionado'))
  assert.ok(!getJobKeywords(config).includes('promocionado'))
})

test('every popup setting control has a default and a dispatch key', () => {
  const popupHtml = readRepoFile('src', 'popup', 'popup.html')
  const serviceWorker = readRepoFile('src', 'service_worker_common.js')
  const indexSource = readRepoFile('src', 'index.js')

  const controlIds = Array.from(
    popupHtml.matchAll(/<(?:input[^>]+type="checkbox"|select)[^>]*>/g)
  ).flatMap((match) =>
    Array.from(match[0].matchAll(/\bid="([^"]+)"/g)).map((id) => id[1])
  )
  const allSettingKeys = [...controlIds, 'feed-keywords', 'job-keywords']

  const defaultsBlock = serviceWorker.match(/const defaults = \{([\s\S]*?)\n\}/)
  assert.ok(
    defaultsBlock,
    'defaults object should exist in src/service_worker_common.js'
  )
  const defaultKeys = new Set(
    Array.from(defaultsBlock[1].matchAll(/'([^']+)':/g)).map((m) => m[1])
  )

  const indexKeyArrays = Array.from(
    indexSource.matchAll(
      /const (?:SHARED|GENERAL|FEED|JOBS|MISC)_KEYS = \[([\s\S]*?)\]/g
    )
  )
  const dispatchedKeys = new Set(
    indexKeyArrays.flatMap((block) =>
      Array.from(block[1].matchAll(/'([^']+)'/g)).map((m) => m[1])
    )
  )

  const missingDefaults = allSettingKeys.filter((key) => !defaultKeys.has(key))
  const missingDispatch = allSettingKeys.filter(
    (key) => !dispatchedKeys.has(key)
  )

  assert.deepEqual(
    missingDefaults,
    [],
    `Popup settings missing from service worker defaults: ${missingDefaults.join(', ')}`
  )
  assert.deepEqual(
    missingDispatch,
    [],
    `Popup settings missing from index.js *_KEYS dispatch arrays: ${missingDispatch.join(', ')}`
  )
})

test('manifest.json uses MV3 and every referenced file exists on disk', () => {
  const manifest = JSON.parse(readRepoFile('manifest.json'))
  assert.equal(manifest.manifest_version, 3)
  assert.match(
    manifest.version,
    /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){0,3}$/
  )

  const referencedPaths = [
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    manifest.action?.default_popup,
    manifest.side_panel?.default_path,
    manifest.background?.service_worker,
    ...(manifest.background?.scripts || []),
    ...(manifest.content_scripts || []).flatMap((cs) => [
      ...(cs.js || []),
      ...(cs.css || []),
    ]),
  ].filter(Boolean)

  const missingFiles = referencedPaths.filter(
    (relPath) => !fs.existsSync(path.join(repoRoot, relPath))
  )

  assert.deepEqual(
    missingFiles,
    [],
    `Files referenced in manifest.json do not exist: ${missingFiles.join(', ')}`
  )

  const webAccessibleResources = manifest.web_accessible_resources.flatMap(
    ({ resources }) => resources
  )
  assert.ok(
    webAccessibleResources.includes('src/icons/icon16.png'),
    'The content-script reason overlay icon must be web accessible'
  )

  assert.deepEqual(manifest.side_panel, {
    default_path: 'src/popup/popup.html',
  })
  assert.ok(manifest.permissions.includes('sidePanel'))
  assert.equal(manifest.action.default_popup, undefined)
  assert.match(
    readRepoFile('src', 'service_worker.js'),
    /chrome\.sidePanel\.open\(\{ windowId: tab\.windowId \}\)/
  )
  assert.match(
    readRepoFile('src', 'service_worker_firefox.js'),
    /globalThis\.browser\.sidebarAction\.toggle\(\)/
  )
  assert.match(
    readRepoFile('src', 'content', 'content.js'),
    /import\(chrome\.runtime\.getURL\('src\/index\.js'\)\)/
  )
})

test('popup Home shows the manifest build version', () => {
  const manifest = JSON.parse(readRepoFile('manifest.json'))
  const popupHtml = readRepoFile('src', 'popup', 'popup.html')
  const popupJs = readRepoFile('src', 'popup', 'popup.js')
  const popupScss = readRepoFile('src', 'popup', 'popup.scss')

  assert.equal(manifest.version, '2026.12.10')
  assert.match(popupHtml, /id="build-version"/)
  assert.match(popupHtml, /Build 2026\.12\.10/)
  assert.match(popupJs, /chrome\.runtime\.getManifest\(\)\.version/)
  assert.ok(
    popupHtml.indexOf('id="build-version"') >
      popupHtml.indexOf('class="ll-support-copy"')
  )
  assert.match(popupScss, /\.ll-build-version\s*\{[^}]*font-size:\s*1rem/)
})

test('feed author filter labels consistently say Hide', () => {
  const manifest = JSON.parse(readRepoFile('manifest.json'))
  const catalogs = [
    manifest.default_locale,
    'es',
    'pt_BR',
    'fr',
    'hi',
    'de',
    'id',
  ]

  for (const locale of catalogs) {
    const catalog = JSON.parse(readRepoFile('_locales', locale, 'messages.json'))
    for (const key of ['label_hide_by_people', 'label_hide_by_companies']) {
      assert.ok(catalog[key].message.trim(), `${locale}: ${key}`)
      assert.notEqual(
        catalog[key].message,
        {
          es: ['Personas', 'Empresas'],
          pt_BR: ['De pessoas', 'De empresas'],
          fr: ['Des particuliers', 'Des entreprises'],
          hi: ['व्यक्तियों की पोस्ट', 'कंपनियों की पोस्ट'],
          de: ['Von Personen', 'Von Unternehmen'],
          id: ['Dari perorangan', 'Dari perusahaan'],
        }[locale]?.[
          key === 'label_hide_by_people' ? 0 : 1
        ],
        `${locale}: ${key}`
      )
    }
  }
})

test('blocked-post logo uses an extension runtime URL', () => {
  const utils = readRepoFile('src', 'utils.js')
  const contentCss = readRepoFile('src', 'content', 'content.css')

  assert.match(
    utils,
    /chrome\.runtime\.getURL\('src\/icons\/icon16\.png'\)/
  )
  assert.doesNotMatch(
    contentCss,
    /lesslinked-blocked-reason__logo[\s\S]*?url\([^)]*icon16\.png/
  )
})

test('settings surface has a transparent background and no outer shadow', () => {
  const popupScss = readRepoFile('src', 'popup', 'popup.scss')

  assert.match(
    popupScss,
    /html,\s*body\s*\{[\s\S]*?background-color:\s*transparent !important;[\s\S]*?box-shadow:\s*none;/
  )
})

test('popup Home uses direct support links without an iframe or former fork credit', () => {
  const popupHtml = readRepoFile('src', 'popup', 'popup.html')

  assert.match(
    popupHtml,
    /href="https:\/\/github\.com\/JeremyFinney-lgtm\/LessLinked\/issues"[^>]*>/
  )
  assert.match(
    popupHtml,
    /href="https:\/\/github\.com\/sponsors\/JeremyFinney-lgtm\?frequency=one-time"/
  )
  for (const storeUrl of [
    'https://addons.mozilla.org/en-US/firefox/addon/lesslinked-filter-linkedin/reviews/',
    'https://microsoftedge.microsoft.com/addons/detail/lesslinked-filter-for-l/mbhkcnlidkejpelpiinofegpikdnhlke',
    'https://chromewebstore.google.com/detail/lesslinked-feed-filter-an/cdjjbfpgooafdbdekpempdbinbndnenc',
  ]) {
    assert.ok(popupHtml.includes(`href="${storeUrl}"`), storeUrl)
  }
  assert.doesNotMatch(
    popupHtml,
    /<iframe|njelich\/LinkOff|aboutFork|aboutAuthor|aboutLicense|sponsorPrompt|Liking this addon/
  )
})

test('popup.html obeys MV3 CSP (no inline scripts or inline event handlers)', () => {
  const popupHtml = readRepoFile('src', 'popup', 'popup.html')

  const scripts = Array.from(
    popupHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)
  )
  for (const [, attrs, body] of scripts) {
    assert.ok(
      /\bsrc\s*=/.test(attrs),
      `Inline <script> without src attribute is disallowed by MV3 CSP: <script${attrs}>`
    )
    assert.equal(
      body.trim(),
      '',
      'External <script> tag in popup.html must not contain inline code'
    )
  }

  const inlineHandlers = popupHtml.match(/\son[a-z]+\s*=/gi) || []
  assert.deepEqual(
    inlineHandlers,
    [],
    `Inline event handlers violate MV3 CSP: ${inlineHandlers.join(', ')}`
  )
})

test('anonymized LinkedIn DOM fixtures match feed and promoted filters as expected', () => {
  assert.equal(isPromotedPost(LINKEDIN_FIXTURES.ordinaryPost()), false)
  assert.equal(isPromotedPost(LINKEDIN_FIXTURES.promotedPostSemantic()), true)
  assert.equal(isPromotedPost(LINKEDIN_FIXTURES.promotedPostLabel()), true)

  const companyImageMatchers = getFeedMatchers({
    'hide-by-age': 'week',
    'hide-by-companies': true,
    'hide-images': true,
  })
  assert.equal(
    matchesFeedPost(LINKEDIN_FIXTURES.ordinaryPost(), companyImageMatchers),
    false
  )
  assert.equal(
    matchesFeedPost(LINKEDIN_FIXTURES.companyImagePost(), companyImageMatchers),
    true
  )

  const socialMatchers = getFeedMatchers({
    'hide-by-age': 'disabled',
    'hide-liked': true,
  })
  assert.equal(
    matchesFeedPost(LINKEDIN_FIXTURES.likedRepost(), socialMatchers),
    true
  )
})

test('feed keyword case and body scope are independent and off by default', () => {
  const post = LINKEDIN_FIXTURES.keywordPost()
  const matches = (keywords, options = {}) =>
    matchesFeedPost(
      post,
      getFeedMatchers({ 'feed-keywords': keywords, ...options })
    )
  const bodyOnly = { 'feed-keywords-content-only': true }
  const matchCase = { 'feed-keywords-case-sensitive': true }

  assert.equal(matches('hiring'), true)
  assert.equal(matches('hiring', matchCase), false)
  assert.equal(matches('Hiring', matchCase), true)
  assert.equal(matches('hiring, Like, see more', bodyOnly), false)
  assert.equal(matches('learning c++ today', bodyOnly), true)
  assert.equal(matches('c++', { ...bodyOnly, ...matchCase }), false)
  assert.equal(matches('c++, C++', { ...bodyOnly, ...matchCase }), true)
  assert.equal(matches('C.+', bodyOnly), false)

  const missingBody = createMockPost({
    textContent: 'C++',
    matchedSelectors: ['video'],
  })
  assert.equal(
    matchesFeedPost(
      missingBody,
      getFeedMatchers({ ...bodyOnly, 'feed-keywords': 'C++' })
    ),
    false
  )
  assert.equal(
    matchesFeedPost(
      missingBody,
      getFeedMatchers({ ...bodyOnly, 'hide-videos': true })
    ),
    true
  )
})

test('company author filters use author profile links, not company links in post content', () => {
  const matchers = getFeedMatchers({
    'hide-by-age': 'disabled',
    'hide-by-companies': true,
  })
  const authorSelector = 'a[data-view-name="actor-name"]'
  const bodySelector = 'p[data-view-name="feed-commentary"]'
  const companySelector = 'a[href*="/company/" i]'
  const personAuthor = {
    getAttribute: (name) =>
      name === 'href' ? 'https://www.linkedin.com/in/alex/' : null,
  }
  const companyAuthor = {
    getAttribute: (name) =>
      name === 'href' ? '/company/example-corp/' : null,
  }
  const body = {}
  const companyInBody = {
    getAttribute: (name) =>
      name === 'href' ? 'https://www.linkedin.com/company/mentioned/' : null,
    compareDocumentPosition: () => 2,
  }

  const authoredByCompany = createMockPost({
    elements: {
      [authorSelector]: companyAuthor,
      [bodySelector]: body,
    },
  })
  const mentionedCompany = createMockPost({
    elements: {
      [authorSelector]: personAuthor,
      [bodySelector]: body,
      [companySelector]: companyInBody,
    },
  })
  const legacyCompanyAuthor = createMockPost({
    elements: {
      [bodySelector]: body,
      [companySelector]: {
        ...companyAuthor,
        compareDocumentPosition: () => 4,
      },
    },
  })
  const externalCompanyLink = createMockPost({
    elements: {
      [authorSelector]: {
        getAttribute: (name) =>
          name === 'href' ? 'https://example.com/company/other/' : null,
      },
    },
  })

  assert.equal(matchesFeedPost(authoredByCompany, matchers), true)
  assert.equal(matchesFeedPost(mentionedCompany, matchers), false)
  assert.equal(matchesFeedPost(legacyCompanyAuthor, matchers), true)
  assert.equal(matchesFeedPost(externalCompanyLink, matchers), false)
})

test('connection filters match activity headers, not author badges, prose, or comments', () => {
  const commented = getFeedMatchers({ 'hide-commented-on': true })
  const followed = getFeedMatchers({ 'hide-followed': true })
  const post = LINKEDIN_FIXTURES.activityPost
  for (const activity of ['COMMENTED', 'commented\u00a0on this']) {
    assert.equal(matchesFeedPost(post(activity), commented), true)
    assert.equal(matchesFeedPost(post(activity), followed), false)
  }
  for (const activity of [
    'follows Alex',
    'is\u00a0following Alex',
    'followed Alex',
  ]) {
    assert.equal(matchesFeedPost(post(activity), followed), true)
    assert.equal(matchesFeedPost(post(activity), commented), false)
  }
  assert.equal(matchesFeedPost(post('Following'), followed), false)
  assert.equal(matchesFeedPost(post('unfollowed Alex'), followed), false)
  const ordinary = createMockPost({
    textContent:
      'Alex • Following. I commented on this after following the discussion. Sam follows Alex.',
  })
  assert.equal(matchesFeedPost(ordinary, commented), false)
  assert.equal(matchesFeedPost(ordinary, followed), false)

  const es = JSON.parse(readRepoFile('src', 'locales', 'es.json'))
  assert.equal(
    matchesFeedPost(
      post('ha comentado'),
      getFeedMatchers({ 'hide-commented-on': true }, es)
    ),
    true
  )
  assert.equal(
    matchesFeedPost(
      post('sigue a Alex'),
      getFeedMatchers({ 'hide-followed': true }, es)
    ),
    true
  )
})
