const LINKEDIN_ORIGINS = [
  'https://www.linkedin.com/*',
  'https://linkedin.com/*',
]

const PREVIEW_STORAGE_KEY = 'lesslinked-preview-settings'

const hasExtensionStorage = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.local)

const readStorage = async (keys) => {
  if (hasExtensionStorage()) {
    return (await chrome.storage.local.get(keys)) || {}
  }

  try {
    return JSON.parse(localStorage.getItem(PREVIEW_STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

const writeStorage = async (patch) => {
  if (hasExtensionStorage()) {
    await chrome.storage.local.set(patch)
    return
  }

  const current = await readStorage()
  localStorage.setItem(
    PREVIEW_STORAGE_KEY,
    JSON.stringify({ ...current, ...patch })
  )
}

const localizePopup = () => {
  if (typeof chrome === 'undefined' || !chrome.i18n) return
  const { getMessage } = chrome.i18n
  document.documentElement.lang = getMessage('uiLanguage')
  document.querySelector('nav.tabs').setAttribute('aria-label', getMessage('sections'))
  document.querySelector('.ll-brand-logo').alt = getMessage('logo')

  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = getMessage(el.dataset.i18n)
  }
  for (const item of document.querySelectorAll('.menu-item[data-description]')) {
    const control = item.querySelector('input, select, button, a')
    const key = (item.dataset.tab || control.id).replace(/-/g, '_')
    item.dataset.description = getMessage(`hint_${key}`)
    const label = item.querySelector('label, button, a')
    if (label) {
      label.textContent = getMessage(`label_${key}`)
    } else {
      control.setAttribute('aria-label', getMessage(`label_${key}`))
      control.placeholder = getMessage('addKeywords')
    }
  }
}

const setBuildVersion = () => {
  const buildVersion = document.getElementById('build-version')
  if (!buildVersion) return
  if (
    typeof chrome === 'undefined' ||
    !chrome.runtime ||
    typeof chrome.runtime.getManifest !== 'function'
  ) {
    return
  }

  const manifestVersion = chrome.runtime.getManifest().version
  if (manifestVersion) {
    buildVersion.textContent = `Build ${manifestVersion}`
  }
}

const setActionStatus = (message, isError = false) => {
  const statusEl = document.getElementById('action-status')
  if (!statusEl) return

  statusEl.textContent = message
  statusEl.classList.remove('is-hidden', 'is-danger', 'is-success')
  statusEl.classList.add(isError ? 'is-danger' : 'is-success')
}

const createTooltipController = () => {
  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover')
  const itemToTooltip = new WeakMap()
  const initializedContainers = new WeakSet()
  let nextTooltipIndex = 0
  let activeTooltip = null
  let activeItem = null
  let showTimer = null
  let hideTimer = null

  const clearTimers = () => {
    if (showTimer !== null) {
      clearTimeout(showTimer)
      showTimer = null
    }
    if (hideTimer !== null) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
  }

  const hideTooltip = (tooltip) => {
    if (!tooltip) return
    if (supportsPopover) {
      try {
        if (tooltip.matches(':popover-open')) {
          tooltip.hidePopover()
        }
      } catch {
        // Ignore if already closed
      }
    } else {
      tooltip.hidden = true
    }
    if (activeTooltip === tooltip) {
      activeTooltip = null
      activeItem = null
    }
  }

  const showTooltip = (tooltip, item) => {
    if (activeTooltip && activeTooltip !== tooltip) {
      hideTooltip(activeTooltip)
    }

    if (supportsPopover) {
      try {
        if (!tooltip.matches(':popover-open')) {
          tooltip.showPopover()
        }
      } catch {
        // Ignore if popover cannot open
      }
    } else {
      tooltip.hidden = false
    }
    activeTooltip = tooltip
    activeItem = item
  }

  const scheduleShow = (tooltip, item) => {
    clearTimers()
    const delay = activeTooltip ? 0 : 180
    showTimer = setTimeout(() => {
      showTimer = null
      showTooltip(tooltip, item)
    }, delay)
  }

  const scheduleHide = (tooltip) => {
    clearTimers()
    hideTimer = setTimeout(() => {
      hideTimer = null
      hideTooltip(tooltip)
    }, 120)
  }

  // Fallback for browsers where popover="hint" degrades to "manual"
  if (supportsPopover) {
    const probe = document.createElement('div')
    probe.setAttribute('popover', 'hint')
    if (probe.popover !== 'hint') {
      document.addEventListener(
        'beforetoggle',
        (event) => {
          const target = event.target
          if (
            event.newState === 'open' &&
            target instanceof HTMLElement &&
            target.getAttribute('popover') === 'hint'
          ) {
            target.setAttribute('popover', 'auto')
          }
        },
        true
      )
    }
  }

  // Use delegated events instead of per-item listeners across all 36 options
  document.addEventListener('pointerover', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return

    if (activeTooltip && activeTooltip.contains(target)) {
      clearTimers()
      return
    }

    const item = target.closest('.menu-item[data-description]')
    if (!item || item === activeItem) return

    const tooltip = itemToTooltip.get(item)
    if (tooltip) {
      scheduleShow(tooltip, item)
    }
  })

  document.addEventListener('pointerout', (event) => {
    const target = event.target
    const related = event.relatedTarget
    if (!(target instanceof Element)) return

    const tooltipEl = target.closest('.ll-tooltip')
    if (tooltipEl) {
      if (
        !(related instanceof Node) ||
        (!tooltipEl.contains(related) && !activeItem?.contains(related))
      ) {
        scheduleHide(tooltipEl)
      }
      return
    }

    const item = target.closest('.menu-item[data-description]')
    if (!item) return
    const tooltip = itemToTooltip.get(item)
    if (!tooltip) return

    if (
      !(related instanceof Node) ||
      (!item.contains(related) && !tooltip.contains(related))
    ) {
      scheduleHide(tooltip)
    }
  })

  document.addEventListener('focusin', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return

    const item = target.closest('.menu-item[data-description]')
    if (!item) return

    const tooltip = itemToTooltip.get(item)
    if (tooltip) {
      scheduleShow(tooltip, item)
    }
  })

  document.addEventListener('focusout', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return

    const item = target.closest('.menu-item[data-description]')
    if (!item) return

    if (event.relatedTarget instanceof Node && item.contains(event.relatedTarget)) {
      return
    }

    const tooltip = itemToTooltip.get(item)
    if (tooltip) {
      scheduleHide(tooltip)
    }
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && activeTooltip) {
      clearTimers()
      hideTooltip(activeTooltip)
    }
  })

  const ensureTooltipsForContainer = (container) => {
    if (!container || initializedContainers.has(container)) return
    initializedContainers.add(container)

    const items = container.querySelectorAll('.menu-item[data-description]')
    if (!items.length) return

    const fragment = document.createDocumentFragment()

    for (const item of items) {
      if (itemToTooltip.has(item)) continue
      const description = item.dataset.description?.trim()
      if (!description) continue

      const index = nextTooltipIndex++
      const tipId = `ll-tip-${index}`
      const anchorName = `--ll-anchor-${index}`
      item.style.setProperty('anchor-name', anchorName)

      const tooltip = document.createElement('div')
      tooltip.id = tipId
      tooltip.className = 'll-tooltip'
      tooltip.setAttribute('role', 'tooltip')
      tooltip.setAttribute('popover', 'hint')
      tooltip.style.setProperty('position-anchor', anchorName)
      if (!supportsPopover) {
        tooltip.hidden = true
      }

      const content = document.createElement('div')
      content.className = 'll-tooltip-content'
      content.textContent = description
      tooltip.appendChild(content)
      fragment.appendChild(tooltip)
      itemToTooltip.set(item, tooltip)

      // Wire aria-describedby upfront for browse-mode screen readers
      const control = item.querySelector('input, select, button, a')
      if (control && !control.hasAttribute('aria-describedby')) {
        control.setAttribute('aria-describedby', tipId)
      }
      if (
        control &&
        (control.tagName === 'A' || control.tagName === 'BUTTON') &&
        !control.hasAttribute('interestfor')
      ) {
        control.setAttribute('interestfor', tipId)
      }
    }

    document.body.appendChild(fragment)
  }

  const hideActive = () => {
    clearTimers()
    if (activeTooltip) {
      hideTooltip(activeTooltip)
    }
  }

  return { ensureTooltipsForContainer, hideActive }
}

const initTabs = (onTabSelected) => {
  const panels = Array.from(document.getElementsByClassName('content-tab'))
  const tabs = Array.from(document.getElementsByClassName('tab'))

  const selectTab = (tabName) => {
    let activePanel = null

    for (const panel of panels) {
      const isActive = panel.id === tabName
      panel.style.display = isActive ? 'block' : 'none'
      if (isActive) activePanel = panel
    }

    for (const tab of tabs) {
      const isSelected = tab.dataset.tab === tabName
      tab.classList.toggle('is-active', isSelected)
      const link = tab.querySelector('a')
      if (link) {
        link.setAttribute('aria-selected', String(isSelected))
      }
    }

    onTabSelected?.(tabName, activePanel)
  }

  for (const tab of tabs) {
    tab.addEventListener('click', (event) => {
      event.preventDefault()
      selectTab(tab.dataset.tab)
    })
  }

  if (tabs[0]) {
    selectTab(tabs[0].dataset.tab)
  }
}

const initHostPermissions = async () => {
  const banner = document.getElementById('host-permission-banner')
  const grantButton = document.getElementById('grant-host-permission')
  if (
    !banner ||
    !grantButton ||
    typeof chrome === 'undefined' ||
    !chrome.permissions?.contains
  ) {
    return
  }

  try {
    const granted = await chrome.permissions.contains({
      origins: LINKEDIN_ORIGINS,
    })
    banner.classList.toggle('is-hidden', granted)
  } catch (error) {
    console.error('LessLinked: Failed to check host permissions:', error)
    return
  }

  grantButton.addEventListener('click', async () => {
    try {
      // Invoke permissions.request before any await to preserve the user gesture.
      const granted = await chrome.permissions.request({
        origins: LINKEDIN_ORIGINS,
      })
      if (granted) {
        banner.classList.add('is-hidden')
      }
    } catch (error) {
      console.error('LessLinked: Failed to request host permissions:', error)
    }
  })
}

const getKeywords = (value, caseSensitive) => {
  const seen = new Set()
  const keywords = []

  for (const rawKeyword of String(value || '').split(',')) {
    const keyword = rawKeyword.trim()
    const comparisonKey = caseSensitive ? keyword : keyword.toLocaleLowerCase()
    if (!keyword || seen.has(comparisonKey)) continue
    seen.add(comparisonKey)
    keywords.push(keyword)
  }

  return keywords
}

const initKeywordField = (selector, storageKey, initialValue) => {
  const input = document.querySelector(selector)
  if (!input) return

  const caseSensitive = storageKey === 'feed-keywords'
  let keywords = getKeywords(initialValue, caseSensitive)
  const editor = document.createElement('div')
  const keywordList = document.createElement('div')
  const entry = document.createElement('input')
  const removeLabel =
    typeof chrome !== 'undefined' && chrome.i18n
      ? chrome.i18n.getMessage('removeKeyword')
      : 'Remove keyword'

  editor.className = 'll-keyword-editor'
  keywordList.className = 'll-keyword-list'
  entry.className = 'll-keyword-entry'
  entry.type = 'text'
  entry.id = `${input.id}-entry`
  entry.placeholder = input.placeholder
  entry.autocomplete = 'off'
  entry.setAttribute('aria-label', input.getAttribute('aria-label') || '')
  if (input.hasAttribute('aria-describedby')) {
    entry.setAttribute(
      'aria-describedby',
      input.getAttribute('aria-describedby')
    )
  }
  editor.append(keywordList, entry)
  input.insertAdjacentElement('afterend', editor)
  input.hidden = true

  const renderKeywords = () => {
    const fragment = document.createDocumentFragment()

    for (const keyword of keywords) {
      const chip = document.createElement('span')
      const text = document.createElement('span')
      const remove = document.createElement('button')

      chip.className = 'll-keyword-chip'
      text.textContent = keyword
      remove.className = 'll-keyword-remove'
      remove.type = 'button'
      remove.textContent = '\u00d7'
      remove.setAttribute('aria-label', `${removeLabel}: ${keyword}`)
      remove.addEventListener('click', () => {
        keywords = keywords.filter((item) => item !== keyword)
        saveKeywords()
        entry.focus()
      })
      chip.append(text, remove)
      fragment.appendChild(chip)
    }

    keywordList.replaceChildren(fragment)
  }

  const saveKeywords = () => {
    input.value = keywords.join(', ')
    renderKeywords()
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const addKeywords = (value) => {
    const nextKeywords = getKeywords(value, caseSensitive)
    const seen = new Set(
      keywords.map((keyword) =>
        caseSensitive ? keyword : keyword.toLocaleLowerCase()
      )
    )
    const additions = nextKeywords.filter((keyword) => {
      const comparisonKey = caseSensitive
        ? keyword
        : keyword.toLocaleLowerCase()
      if (seen.has(comparisonKey)) return false
      seen.add(comparisonKey)
      return true
    })

    entry.value = ''
    if (additions.length === 0) return
    keywords.push(...additions)
    saveKeywords()
  }

  input.value = keywords.join(', ')
  renderKeywords()
  entry.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addKeywords(entry.value)
    } else if (
      event.key === 'Backspace' &&
      entry.value === '' &&
      keywords.length > 0
    ) {
      keywords.pop()
      saveKeywords()
    }
  })
  entry.addEventListener('blur', () => {
    addKeywords(entry.value)
  })
  input.addEventListener('change', async () => {
    try {
      await writeStorage({ [storageKey]: input.value })
    } catch (error) {
      console.error(`LessLinked: Failed to save ${storageKey}:`, error)
    }
  })
}

const initActionButtons = () => {
  const buttons = document.querySelectorAll('button[data-action]')

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      const actionId = button.dataset.action

      if (typeof chrome === 'undefined' || !chrome.tabs?.query) {
        setActionStatus(
          'Preview mode: load this extension in Chrome or Firefox on LinkedIn to run actions.',
          true
        )
        return
      }

      try {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        })

        if (!tab?.id) {
          setActionStatus(chrome.i18n.getMessage('noActiveTab'), true)
          return
        }

        const response = await chrome.tabs.sendMessage(tab.id, {
          [actionId]: true,
        })

        if (response?.message) {
          setActionStatus(response.message, !response.ok)
        }
      } catch {
        setActionStatus(
          chrome.i18n.getMessage('refreshLinkedIn'),
          true
        )
      }
    })
  }
}

const initPopup = async () => {
  localizePopup()
  setBuildVersion()
  const tooltips = createTooltipController()
  const nav = document.querySelector('nav.tabs')
  tooltips.ensureTooltipsForContainer(nav)

  const initializedKeywordTabs = new Set()
  let stored = {}
  let storageLoaded = false
  let activeTabName = 'Home'

  const ensureKeywordFieldForTab = (tabName) => {
    if (!storageLoaded || initializedKeywordTabs.has(tabName)) return

    if (tabName === 'Feed') {
      initializedKeywordTabs.add('Feed')
      initKeywordField(
        'input[id=hide-by-keywords]',
        'feed-keywords',
        stored['feed-keywords']
      )
    } else if (tabName === 'Jobs') {
      initializedKeywordTabs.add('Jobs')
      initKeywordField(
        'input[id=hide-by-job-keywords]',
        'job-keywords',
        stored['job-keywords']
      )
    }
  }

  initTabs((tabName, activePanel) => {
    activeTabName = tabName
    tooltips.hideActive()
    tooltips.ensureTooltipsForContainer(activePanel)
    ensureKeywordFieldForTab(tabName)
  })
  initActionButtons()

  const checkboxes = Array.from(
    new Set(
      [
        ...Array.from(document.getElementsByClassName('switch')),
        document.getElementById('main-toggle'),
      ].filter(Boolean)
    )
  )

  const selects = Array.from(document.querySelectorAll('select'))

  const keys = [
    ...checkboxes.map((el) => el.id),
    ...selects.map((el) => el.id),
    'feed-keywords',
    'job-keywords',
  ]

  const [, loadedStorage] = await Promise.all([
    initHostPermissions(),
    readStorage(keys).catch((error) => {
      console.error('LessLinked: Failed to load settings:', error)
      return {}
    }),
  ])

  stored = loadedStorage || {}
  storageLoaded = true

  for (const checkbox of checkboxes) {
    if (stored[checkbox.id] !== undefined) {
      checkbox.checked = Boolean(stored[checkbox.id])
    }

    checkbox.addEventListener('change', async (event) => {
      try {
        await writeStorage({ [checkbox.id]: event.target.checked })
      } catch (error) {
        console.error(`LessLinked: Failed to save ${checkbox.id}:`, error)
      }
    })
  }

  for (const select of selects) {
    select.value = stored[select.id] || 'disabled'

    select.addEventListener('change', async (event) => {
      try {
        await writeStorage({ [select.id]: event.target.value })
      } catch (error) {
        console.error(`LessLinked: Failed to save ${select.id}:`, error)
      }
    })
  }

  ensureKeywordFieldForTab(activeTabName)
}

document.addEventListener('DOMContentLoaded', initPopup)
