/* eslint-env node */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const outputZip = path.join(repoRoot, 'LessLinked.zip')

const EXCLUDED_RELATIVE_PATHS = new Set([
  'src/popup/popup.scss',
  'src/locales/README.md',
])

const collectFiles = (dir, baseDir) => {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/')
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, baseDir))
    } else if (!EXCLUDED_RELATIVE_PATHS.has(relPath)) {
      results.push(relPath)
    }
  }
  return results
}

if (fs.existsSync(outputZip)) {
  fs.rmSync(outputZip)
}

const files = [
  'manifest.json',
  ...collectFiles(path.join(repoRoot, 'src'), repoRoot),
  ...collectFiles(path.join(repoRoot, '_locales'), repoRoot),
]

if (process.platform === 'win32') {
  // Use .NET ZipFile with forward-slash entry names so Chrome/Firefox accept the archive
  const psScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$payload = [Console]::In.ReadToEnd() | ConvertFrom-Json
$zip = [System.IO.Compression.ZipFile]::Open($payload.outputZip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($rel in $payload.files) {
    $full = Join-Path $payload.repoRoot $rel
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $full, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}
`
  execFileSync('powershell', ['-NoProfile', '-Command', psScript], {
    input: JSON.stringify({ outputZip, repoRoot, files }),
    stdio: ['pipe', 'inherit', 'inherit'],
  })
} else {
  execFileSync(
    'zip',
    [
      '-r',
      outputZip,
      'manifest.json',
      'src',
      '_locales',
      '-x',
      'src/popup/popup.scss',
      '-x',
      'src/locales/README.md',
    ],
    { cwd: repoRoot, stdio: 'inherit' }
  )
}

const sizeKb = (fs.statSync(outputZip).size / 1024).toFixed(1)
console.log(`Packed ${files.length} files into LessLinked.zip (${sizeKb} KB)`)
