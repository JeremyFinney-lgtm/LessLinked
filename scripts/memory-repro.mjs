/* eslint-env node */

import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const HELP = `Usage:
  npm run memory-test -- --label=<run-name> [options]

Options:
  --browser-url=<url>       Chrome DevTools endpoint. Default: http://127.0.0.1:9222
  --cycles=<number>         Number of scroll/load cycles. Default: 15
  --extension-id=<id>       Optional extension service worker ID for SW metrics.
  --label=<text>            Required run label, such as lesslinked-off-ublock-on.
  --load-wait-ms=<number>   Wait after each Load more click. Default: 3000
  --max-wheel-events=<n>    Maximum wheel events while finding the button. Default: 80
  --output=<directory>      Output directory. Default: .memory-tests/<label>-<time>
  --tab-url=<text>          LinkedIn target URL substring. Default: /feed/
  --wheel-delay-ms=<number> Delay between wheel events. Default: 80
  --wheel-delta=<number>    Vertical wheel delta. Default: 100
  --wheel-events=<number>   Wheel events before each click. Default: 34
  --no-snapshot             Skip final heap snapshots.
  --help                    Show this help.

Launch Chrome with a dedicated, signed-in non-default profile:
  chrome.exe --remote-debugging-port=9222 --remote-allow-origins=* --user-data-dir="<profile-path>" https://www.linkedin.com/feed/foryou/
`

function parseArgs(argv) {
  const options = {
    browserUrl: 'http://127.0.0.1:9222',
    cycles: 15,
    extensionId: '',
    label: '',
    loadWaitMs: 3000,
    maxWheelEvents: 80,
    output: '',
    snapshot: true,
    tabUrl: '/feed/',
    wheelDelayMs: 80,
    wheelDelta: 100,
    wheelEvents: 34,
  }
  const names = {
    'browser-url': 'browserUrl',
    cycles: 'cycles',
    'extension-id': 'extensionId',
    label: 'label',
    'load-wait-ms': 'loadWaitMs',
    'max-wheel-events': 'maxWheelEvents',
    output: 'output',
    'tab-url': 'tabUrl',
    'wheel-delay-ms': 'wheelDelayMs',
    'wheel-delta': 'wheelDelta',
    'wheel-events': 'wheelEvents',
  }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--help') {
      options.help = true
      continue
    }
    if (argument === '--no-snapshot') {
      options.snapshot = false
      continue
    }

    const [key, inlineValue] = argument.replace(/^--/, '').split(/=(.*)/s)
    if (!Object.hasOwn(names, key)) {
      throw new Error(`Unknown option: ${argument}`)
    }
    const value = inlineValue ?? argv[(index += 1)]
    if (value === undefined) {
      throw new Error(`Missing value for --${key}`)
    }
    const target = names[key]
    options[target] =
      /^(cycles|loadWaitMs|maxWheelEvents|wheelDelayMs|wheelDelta|wheelEvents)$/.test(
        target
      )
        ? Number(value)
        : value
  }

  return options
}

function assertOptions(options) {
  if (!options.label) {
    throw new Error('--label is required')
  }
  for (const [name, minimum] of [
    ['cycles', 1],
    ['loadWaitMs', 0],
    ['maxWheelEvents', 1],
    ['wheelDelayMs', 0],
    ['wheelDelta', 1],
    ['wheelEvents', 1],
  ]) {
    if (!Number.isFinite(options[name]) || options[name] < minimum) {
      throw new Error(`--${name} must be at least ${minimum}`)
    }
  }
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function safePathPart(value) {
  return value
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}

function timestampForPath() {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

class CdpClient {
  constructor(webSocketUrl) {
    this.webSocketUrl = webSocketUrl
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()
    this.socket = null
  }

  async connect() {
    this.socket = new WebSocket(this.webSocketUrl)
    await new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true })
      this.socket.addEventListener('error', reject, { once: true })
    })
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id) {
        const request = this.pending.get(message.id)
        if (!request) return
        this.pending.delete(message.id)
        if (message.error) {
          request.reject(
            new Error(
              `CDP ${request.method} failed: ${message.error.message} (${message.error.code})`
            )
          )
        } else {
          request.resolve(message.result)
        }
        return
      }
      for (const listener of this.listeners.get(message.method) || []) {
        listener(message.params || {})
      }
    })
    this.socket.addEventListener('close', () => {
      for (const request of this.pending.values()) {
        request.reject(new Error(`CDP closed during ${request.method}`))
      }
      this.pending.clear()
    })
  }

  call(method, params = {}) {
    const id = this.nextId
    this.nextId += 1
    return new Promise((resolve, reject) => {
      this.pending.set(id, { method, reject, resolve })
      this.socket.send(JSON.stringify({ id, method, params }))
    })
  }

  on(method, listener) {
    const listeners = this.listeners.get(method) || new Set()
    listeners.add(listener)
    this.listeners.set(method, listeners)
    return () => listeners.delete(listener)
  }

  close() {
    this.socket?.close()
  }
}

async function listTargets(browserUrl) {
  const response = await fetch(`${browserUrl.replace(/\/$/, '')}/json/list`)
  if (!response.ok) {
    throw new Error(`Chrome target list returned HTTP ${response.status}`)
  }
  return response.json()
}

async function connectTarget(target) {
  if (!target.webSocketDebuggerUrl) {
    throw new Error(`Target ${target.title || target.id} has no debugger URL`)
  }
  const client = new CdpClient(target.webSocketDebuggerUrl)
  await client.connect()
  return client
}

async function evaluate(client, expression) {
  const result = await client.call('Runtime.evaluate', {
    expression,
    returnByValue: true,
    userGesture: true,
  })
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text || 'Page evaluation failed')
  }
  return result.result.value
}

function processMemory() {
  if (process.platform === 'win32') {
    const command = `
$processes = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | ForEach-Object {
  [pscustomobject]@{
    privateBytes = [int64]$_.PrivatePageCount
    workingSetBytes = [int64]$_.WorkingSetSize
  }
})
[pscustomobject]@{
  privateBytes = [int64](($processes | Measure-Object privateBytes -Sum).Sum)
  processCount = $processes.Count
  workingSetBytes = [int64](($processes | Measure-Object workingSetBytes -Sum).Sum)
} | ConvertTo-Json -Compress
`
    return JSON.parse(
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', command],
        {
          encoding: 'utf8',
          windowsHide: true,
        }
      )
    )
  }

  const output = execFileSync(
    'ps',
    ['-C', 'chrome', '-C', 'chromium', '-o', 'rss='],
    { encoding: 'utf8' }
  )
  const values = output.trim().split(/\s+/).filter(Boolean).map(Number)
  return {
    privateBytes: null,
    processCount: values.length,
    workingSetBytes: values.reduce((total, value) => total + value, 0) * 1024,
  }
}

const PAGE_STATE_EXPRESSION = `(() => {
  const cleanText = (value) =>
    (value || '').replace(/\\\\s+/g, ' ').trim()
  const buttons = Array.from(
    document.querySelectorAll("button, [role='button']")
  )
  const loadButtons = buttons.filter((element) => {
    const text = cleanText(
      element.textContent || element.getAttribute('aria-label')
    )
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return (
      text.toLowerCase() === 'load more' &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      rect.width > 0 &&
      rect.height > 0
    )
  })
  const inViewport = loadButtons.find((button) => {
    const rect = button.getBoundingClientRect()
    return rect.bottom > 0 && rect.top < window.innerHeight
  })
  const anchor = inViewport || loadButtons[0]
  const rect = anchor?.getBoundingClientRect()
  return {
    documentElements: document.querySelectorAll('*').length,
    hiddenLessLinked: document.querySelectorAll(
      '.lesslinked-hide, .lesslinked-hide-games'
    ).length,
    dimmedLessLinked: document.querySelectorAll('.lesslinked-dim').length,
    loadMoreVisible: Boolean(inViewport),
    loadMoreX: rect
      ? Math.round(rect.left + rect.width / 2)
      : Math.round(window.innerWidth / 2),
    scrollHeight: document.documentElement.scrollHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    title: document.title,
    url: location.href,
    viewportHeight: window.innerHeight,
    viewportWidth: window.innerWidth,
  }
})()`

const CLICK_LOAD_MORE_EXPRESSION = `(() => {
  const cleanText = (value) =>
    (value || '').replace(/\\\\s+/g, ' ').trim().toLowerCase()
  const buttons = Array.from(
    document.querySelectorAll("button, [role='button']")
  ).filter((element) => {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return (
      cleanText(element.textContent || element.getAttribute('aria-label')) ===
        'load more' &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight
    )
  })
  if (buttons.length === 0) return { clicked: false }
  const button = buttons[0]
  const rect = button.getBoundingClientRect()
  button.click()
  return {
    clicked: true,
    tagName: button.tagName.toLowerCase(),
    text: cleanText(button.textContent),
    x: Math.round(rect.left + rect.width / 2),
    y: Math.round(rect.top + rect.height / 2),
  }
})()`

async function collectMetrics(client) {
  const performance = await client.call('Performance.getMetrics')
  const metrics = Object.fromEntries(
    performance.metrics.map(({ name, value }) => [name, value])
  )
  let domCounters = null
  try {
    domCounters = await client.call('Memory.getDOMCounters')
  } catch (error) {
    domCounters = { error: error.message }
  }
  const page = await evaluate(client, PAGE_STATE_EXPRESSION)
  return { domCounters, metrics, page }
}

async function collectOptionalServiceWorkerMetrics(browserUrl, extensionId) {
  if (!extensionId) return null
  let client = null
  try {
    const targets = await listTargets(browserUrl)
    const target = targets.find(
      (candidate) =>
        candidate.type === 'service_worker' &&
        candidate.url.startsWith(`chrome-extension://${extensionId}/`)
    )
    if (!target) {
      return { error: `No active service worker for extension ${extensionId}` }
    }

    client = await connectTarget(target)
    await client.call('Performance.enable')
    const result = await client.call('Performance.getMetrics')
    return Object.fromEntries(
      result.metrics.map(({ name, value }) => [name, value])
    )
  } catch (error) {
    return { error: error.message }
  } finally {
    client?.close()
  }
}

async function forceGarbageCollection(client) {
  try {
    await client.call('HeapProfiler.enable')
    await client.call('HeapProfiler.collectGarbage')
    return { available: true }
  } catch (error) {
    return { available: false, error: error.message }
  }
}

async function takeHeapSnapshot(client, outputPath) {
  await client.call('HeapProfiler.enable')
  const chunks = []
  const removeListener = client.on(
    'HeapProfiler.addHeapSnapshotChunk',
    ({ chunk }) => chunks.push(chunk)
  )
  try {
    await client.call('HeapProfiler.takeHeapSnapshot', {
      captureNumericValue: true,
      reportProgress: false,
    })
  } finally {
    removeListener()
  }
  writeFileSync(outputPath, chunks.join(''))
}

function csvValue(value) {
  if (value === undefined || value === null) return ''
  const text = String(value)
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

const CSV_COLUMNS = [
  'recordedAt',
  'label',
  'cycle',
  'privateBytes',
  'workingSetBytes',
  'processCount',
  'JSHeapUsedSize',
  'JSHeapTotalSize',
  'Nodes',
  'JSEventListeners',
  'Documents',
  'documentElements',
  'hiddenLessLinked',
  'dimmedLessLinked',
  'loadMoreVisible',
  'gcAvailable',
  'gcError',
  'serviceWorkerHeapUsedSize',
  'serviceWorkerError',
  'clickedText',
  'clickX',
  'clickY',
]

async function dispatchWheel(client, state, options) {
  await client.call('Input.dispatchMouseEvent', {
    button: 'none',
    buttons: 0,
    deltaX: 0,
    deltaY: options.wheelDelta,
    type: 'mouseWheel',
    x: state.loadMoreX,
    y: Math.round(state.viewportHeight * 0.45),
  })
}

async function scrollToLoadMore(client, options) {
  let totalWheelEvents = 0
  let state = await evaluate(client, PAGE_STATE_EXPRESSION)

  for (let index = 0; index < options.wheelEvents; index += 1) {
    await dispatchWheel(client, state, options)
    totalWheelEvents += 1
    if (options.wheelDelayMs > 0) {
      await sleep(options.wheelDelayMs)
    }
    state = await evaluate(client, PAGE_STATE_EXPRESSION)
  }

  while (!state.loadMoreVisible && totalWheelEvents < options.maxWheelEvents) {
    await dispatchWheel(client, state, options)
    totalWheelEvents += 1
    if (options.wheelDelayMs > 0) {
      await sleep(options.wheelDelayMs)
    }
    state = await evaluate(client, PAGE_STATE_EXPRESSION)
  }

  if (!state.loadMoreVisible) {
    throw new Error(
      `Load more was not visible after ${totalWheelEvents} wheel events`
    )
  }
  return { state, totalWheelEvents }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(HELP)
    return
  }
  assertOptions(options)

  const output =
    options.output ||
    path.resolve(
      '.memory-tests',
      `${safePathPart(options.label)}-${timestampForPath()}`
    )
  mkdirSync(output, { recursive: true })
  const csvPath = path.join(output, 'metrics.csv')
  const summaryPath = path.join(output, 'summary.json')
  writeFileSync(csvPath, `${CSV_COLUMNS.join(',')}\n`)

  const targets = await listTargets(options.browserUrl)
  const target = targets.find(
    (candidate) =>
      candidate.type === 'page' && candidate.url.includes(options.tabUrl)
  )
  if (!target) {
    throw new Error(
      `No page target matched --tab-url="${options.tabUrl}". Open the signed-in LinkedIn feed first.`
    )
  }

  const client = await connectTarget(target)
  const samples = []
  const failures = []
  let latestClick = null

  try {
    await client.call('Performance.enable')

    const sample = async (cycle) => {
      const gc = await forceGarbageCollection(client)
      const page = await collectMetrics(client)
      const serviceWorker = await collectOptionalServiceWorkerMetrics(
        options.browserUrl,
        options.extensionId
      )
      const memory = processMemory()
      const row = {
        recordedAt: new Date().toISOString(),
        label: options.label,
        cycle,
        ...memory,
        JSHeapUsedSize: page.metrics.JSHeapUsedSize,
        JSHeapTotalSize: page.metrics.JSHeapTotalSize,
        Nodes: page.metrics.Nodes,
        JSEventListeners: page.metrics.JSEventListeners,
        Documents: page.metrics.Documents,
        documentElements: page.page.documentElements,
        hiddenLessLinked: page.page.hiddenLessLinked,
        dimmedLessLinked: page.page.dimmedLessLinked,
        loadMoreVisible: page.page.loadMoreVisible,
        gcAvailable: gc.available,
        gcError: gc.error || '',
        serviceWorkerHeapUsedSize: serviceWorker?.JSHeapUsedSize || '',
        serviceWorkerError: serviceWorker?.error || '',
        clickedText: latestClick?.text || '',
        clickX: latestClick?.x ?? '',
        clickY: latestClick?.y ?? '',
      }
      samples.push(row)
      appendFileSync(
        csvPath,
        `${CSV_COLUMNS.map((column) => csvValue(row[column])).join(',')}\n`
      )
      return row
    }

    const baseline = await sample(0)
    console.log(
      `Baseline: private=${Math.round(
        baseline.privateBytes / 1024 / 1024
      )} MB, heap=${Math.round(baseline.JSHeapUsedSize / 1024 / 1024)} MB`
    )

    for (let cycle = 1; cycle <= options.cycles; cycle += 1) {
      const { state, totalWheelEvents } = await scrollToLoadMore(
        client,
        options
      )
      latestClick = await evaluate(client, CLICK_LOAD_MORE_EXPRESSION)
      if (!latestClick.clicked) {
        throw new Error(
          `Exact Load more button disappeared after ${totalWheelEvents} wheel events`
        )
      }
      console.log(
        `Cycle ${cycle}/${options.cycles}: clicked "${latestClick.text}" after ${totalWheelEvents} wheel events at ${latestClick.x},${latestClick.y}; page ${state.title}`
      )
      await sleep(options.loadWaitMs)
      await sample(cycle)
    }

    const snapshots = {}
    if (options.snapshot) {
      const pageSnapshotPath = path.join(output, 'final-page.heapsnapshot')
      try {
        await takeHeapSnapshot(client, pageSnapshotPath)
        snapshots.page = pageSnapshotPath
      } catch (error) {
        const failure = {
          error: error.message,
          snapshot: 'page',
        }
        failures.push(failure)
        console.error(`Page heap snapshot failed: ${error.message}`)
      }

      if (options.extensionId) {
        const targetsAfterRun = await listTargets(options.browserUrl)
        const serviceWorkerTarget = targetsAfterRun.find(
          (candidate) =>
            candidate.type === 'service_worker' &&
            candidate.url.startsWith(
              `chrome-extension://${options.extensionId}/`
            )
        )
        if (serviceWorkerTarget) {
          const serviceWorkerClient = await connectTarget(serviceWorkerTarget)
          const serviceWorkerSnapshotPath = path.join(
            output,
            'final-service-worker.heapsnapshot'
          )
          try {
            await takeHeapSnapshot(
              serviceWorkerClient,
              serviceWorkerSnapshotPath
            )
            snapshots.serviceWorker = serviceWorkerSnapshotPath
          } catch (error) {
            const failure = {
              error: error.message,
              snapshot: 'service-worker',
            }
            failures.push(failure)
            console.error(
              `Service worker heap snapshot failed: ${error.message}`
            )
          } finally {
            serviceWorkerClient.close()
          }
        } else {
          failures.push({
            error: `No active service worker for extension ${options.extensionId}`,
            snapshot: 'service-worker',
          })
        }
      }
    }

    const final = samples[samples.length - 1]
    const summary = {
      browserUrl: options.browserUrl,
      chrome: {
        privateBytesGrowth: final.privateBytes - baseline.privateBytes,
        workingSetBytesGrowth: final.workingSetBytes - baseline.workingSetBytes,
      },
      cycles: options.cycles,
      extensionId: options.extensionId || null,
      failures,
      final,
      gcAvailable: samples.every((entry) => entry.gcAvailable),
      jsHeapGrowth: final.JSHeapUsedSize - baseline.JSHeapUsedSize,
      label: options.label,
      nodeGrowth: final.Nodes - baseline.Nodes,
      output,
      snapshots,
      targetUrl: target.url,
    }
    writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`)
    console.log(`Results: ${csvPath}`)
    console.log(`Summary: ${summaryPath}`)
    console.log(
      `Growth: private=${Math.round(
        summary.chrome.privateBytesGrowth / 1024 / 1024
      )} MB, heap=${Math.round(summary.jsHeapGrowth / 1024 / 1024)} MB, nodes=${
        summary.nodeGrowth
      }`
    )
  } finally {
    client.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
