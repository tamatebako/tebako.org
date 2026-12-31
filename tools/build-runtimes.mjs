// build-runtimes.mjs — regenerate src/data/runtimes.json from the official
// aggregate registry (tebako-packages/registry's tpkg-registry.yaml) and
// the published runtime release cards.
//
// The /runtimes/ page renders this checked-in file; the build never
// fetches. For every runtime payload the tool derives the newest
// published version line per flavor (plain, -jit, -ft), one cell per
// platform triplet, and reads each cell's capability declaration from
// the release's `<stem>.manifest.json` release card (the same card the
// runtime coverage matrix reads). A missing, legacy, or malformed card
// degrades that cell to an unbadged state with a named note — a card
// fetch never fails the run. A missing or malformed registry fails
// closed and leaves the committed file untouched.
//
// Usage:
//   node tools/build-runtimes.mjs            # regenerate + write
//   node tools/build-runtimes.mjs --check    # drift gate: exit 1 if the
//                                           # committed file != fresh run
// Env:
//   RUNTIMES_REGISTRY_URL  registry override (tests, mirrors)
//   RUNTIMES_OUT           output path override (tests)
//   RUNTIMES_CARDS=0       skip the release-card fetch (no capabilities)

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.RUNTIMES_OUT
  ? resolve(process.env.RUNTIMES_OUT)
  : join(ROOT, 'src', 'data', 'runtimes.json')
const DEFAULT_REGISTRY_URL =
  'https://raw.githubusercontent.com/tebako-packages/registry/main/tpkg-registry.yaml'

// The canonical platform axis and its display order — the vcpkg-form
// triplet, the release-asset suffix, and the label the matrix header
// renders. The page renders the axis the data carries; this list is the
// generator's own ordering.
const TRIPLETS = [
  ['aarch64-macos', 'macos-arm64'],
  ['x86_64-macos', 'macos-x86_64'],
  ['x86_64-linux-gnu', 'linux-gnu-x86_64'],
  ['aarch64-linux-gnu', 'linux-gnu-arm64'],
  ['x86_64-linux-musl', 'linux-musl-x86_64'],
  ['aarch64-linux-musl', 'linux-musl-arm64'],
  ['x86_64-windows-ucrt', 'windows-ucrt64'],
  ['aarch64-windows-ucrt', 'windows-ucrt-arm64'],
]

// The fixed capability vocabulary of the runtime manifest schema, in
// badge order. Unknown strings are ignored with a named note, never
// guessed.
const CAPABILITIES = ['zjit', 'yjit', 'jit', 'free_threaded', 'musl', 'sdk', 'windows_signed']

const FLAVOR_ORDER = ['', 'jit', 'ft']

class RuntimesError extends Error {}

function fail(message) {
  throw new RuntimesError(message)
}

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

async function fetchText(url) {
  if (url.startsWith('file://')) {
    try {
      return readFileSync(fileURLToPath(url), 'utf8')
    } catch (err) {
      fail(`registry-unreachable: ${url}: ${err.message}`)
    }
  }
  let res
  try {
    res = await fetch(url, { headers: { 'user-agent': 'tebako-org-runtimes' } })
  } catch (err) {
    fail(`registry-unreachable: ${url}: ${err.message}`)
  }
  if (!res.ok) fail(`registry-unreachable: ${url}: HTTP ${res.status}`)
  return res.text()
}

// --- version-line algebra (mirrors src/lib/runtime-coverage.ts) ---------

function langVersion(version) {
  const parts = String(version).split('-')
  return parts.find((p) => /^\d+(\.\d+)+$/.test(p)) ?? String(version)
}

function flavorOf(version) {
  const parts = String(version).split('-')
  const i = parts.findIndex((p) => /^\d+(\.\d+)+$/.test(p))
  if (i === -1) return ''
  const next = parts[i + 1]
  return next === 'jit' || next === 'ft' ? next : ''
}

function wrapperVersion(version, lang) {
  const v = String(version)
  return v === lang ? '' : v.replace(`${lang}-`, '')
}

function cmpVersions(a, b) {
  const pa = String(a).split(/[.-]/)
  const pb = String(b).split(/[.-]/)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? ''
    const y = pb[i] ?? ''
    const nx = /^\d+$/.test(x) ? Number(x) : NaN
    const ny = /^\d+$/.test(y) ? Number(y) : NaN
    if (!Number.isNaN(nx) && !Number.isNaN(ny) && nx !== ny) return nx - ny
    if (Number.isNaN(nx) !== Number.isNaN(ny)) return Number.isNaN(nx) ? 1 : -1
    if (Number.isNaN(nx) && Number.isNaN(ny) && x !== y) return x < y ? -1 : 1
  }
  return 0
}

function newer(a, b) {
  const byLang = cmpVersions(langVersion(a.version), langVersion(b.version))
  if (byLang !== 0) return byLang > 0
  const la = langVersion(a.version)
  const lb = langVersion(b.version)
  return cmpVersions(wrapperVersion(a.version, la), wrapperVersion(b.version, lb)) > 0
}

function releaseUrl(ref) {
  if (typeof ref !== 'string') return null
  const m = ref.match(/^tfs:github:([^:]+):([^:]+)$/)
  return m ? `https://github.com/${m[1]}/releases/tag/${m[2]}` : null
}

function shardUrl(ref, artifact, suffix) {
  if (typeof ref !== 'string' || typeof artifact !== 'string') return null
  const m = ref.match(/^tfs:github:([^:]+):([^:]+)$/)
  if (!m) return null
  let stem = artifact.replace(/\.(exe|tfs|dll)$/, '')
  if (suffix && stem.endsWith('-universal')) {
    stem = `${stem.slice(0, -'-universal'.length)}-${suffix}`
  }
  return `https://github.com/${m[1]}/releases/download/${m[2]}/${stem}.manifest.json`
}

// --- release-card capability reading ------------------------------------

function readCapabilities(doc) {
  if (!isRecord(doc)) {
    return { state: 'unavailable', tokens: [], note: 'release card is not a JSON object' }
  }
  if (!('capabilities' in doc) || doc.capabilities === undefined) {
    return { state: 'legacy', tokens: [], note: 'release card predates the capabilities field' }
  }
  const raw = doc.capabilities
  if (!Array.isArray(raw) || raw.some((c) => typeof c !== 'string' || c.length === 0)) {
    return { state: 'torn', tokens: [], note: 'capabilities field is not a list of non-empty strings' }
  }
  const present = new Set(raw)
  return {
    state: 'available',
    tokens: CAPABILITIES.filter((t) => present.has(t)),
    note: null,
  }
}

async function fetchCard(url, timeoutMs) {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'tebako-org-runtimes' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.status === 403 || res.status === 429) {
      return { state: 'unavailable', tokens: [], note: `release host rate-limited the run (HTTP ${res.status})` }
    }
    if (!res.ok) {
      return { state: 'unavailable', tokens: [], note: `HTTP ${res.status}` }
    }
    let doc
    try {
      doc = JSON.parse(await res.text())
    } catch {
      return { state: 'unavailable', tokens: [], note: 'release card is not valid JSON' }
    }
    return readCapabilities(doc)
  } catch (err) {
    return { state: 'unavailable', tokens: [], note: err instanceof Error ? err.message : String(err) }
  }
}

const UNREAD = { state: 'unavailable', tokens: [], note: 'not read' }

// Fetch each unique card URL once, bounded concurrency. A failure
// degrades that cell only.
async function loadCards(cellsByUrl, { concurrency = 8, timeoutMs = 8000 } = {}) {
  const urls = [...cellsByUrl.keys()]
  const results = new Map()
  let next = 0
  const workers = Array.from({ length: Math.min(concurrency, urls.length) }, async () => {
    while (next < urls.length) {
      const url = urls[next++]
      results.set(url, await fetchCard(url, timeoutMs))
    }
  })
  await Promise.all(workers)
  for (const [url, cells] of cellsByUrl) {
    const reading = results.get(url) ?? UNREAD
    for (const cell of cells) {
      cell.capabilities = reading.tokens
      cell.capability_state = reading.state
      cell.capability_note = reading.note
    }
  }
  return { urls: urls.length, readings: [...results.values()] }
}

// --- the registry -> families ------------------------------------------

function rowsFor(payload, axis) {
  const versions = payload.versions.filter((v) => isRecord(v) && isRecord(v.platforms))
  if (versions.length === 0) return []

  const flavors = [...new Set(versions.map((v) => flavorOf(v.version)))].sort(
    (a, b) => FLAVOR_ORDER.indexOf(a) - FLAVOR_ORDER.indexOf(b) || (a < b ? -1 : 1),
  )

  return flavors.map((flavor) => {
    const lines = versions.filter((v) => flavorOf(v.version) === flavor)
    const top = lines.reduce((a, b) => (newer(b, a) ? b : a))
    const line = `${langVersion(top.version)}${flavor ? `-${flavor}` : ''}`
    const cells = {}
    for (const [triplet, suffix] of TRIPLETS) {
      const covering = lines.filter((v) => triplet in v.platforms)
      if (covering.length === 0) {
        cells[triplet] = { present: false }
        continue
      }
      const row = covering.reduce((a, b) => (newer(b, a) ? b : a))
      const platform = row.platforms[triplet]
      if (!isRecord(platform)) {
        cells[triplet] = { present: false }
        continue
      }
      const ref = (isRecord(platform.release) && platform.release.ref) || (isRecord(row.release) && row.release.ref)
      const artifact = typeof platform.artifact === 'string' ? platform.artifact : null
      cells[triplet] = {
        present: true,
        version: String(row.version),
        release_url: releaseUrl(ref),
        artifact,
        artifact_sha256: typeof platform.sha256 === 'string' ? platform.sha256 : null,
        card_url: shardUrl(ref, artifact, suffix),
        capabilities: [],
        capability_state: 'unread',
        capability_note: null,
      }
    }
    return { line, flavor, cells }
  })
}

function validate(parsed) {
  if (!isRecord(parsed) || !Array.isArray(parsed.payloads)) {
    fail('registry-malformed: the document has no payloads array')
  }
  const runtimes = parsed.payloads.filter((p) => isRecord(p) && p.kind === 'runtime')
  for (const p of runtimes) {
    if (typeof p.name !== 'string' || p.name.length === 0) {
      fail('registry-malformed: a runtime payload carries no name')
    }
    if (p.versions !== undefined && !Array.isArray(p.versions)) {
      fail(`registry-malformed: ${p.name}.versions is not a list`)
    }
  }
  return runtimes
}

function countCapabilities(cells) {
  const counts = Object.fromEntries(CAPABILITIES.map((c) => [c, 0]))
  for (const cell of cells) {
    for (const token of cell.capabilities ?? []) counts[token] = (counts[token] ?? 0) + 1
  }
  return counts
}

async function build() {
  const url = process.env.RUNTIMES_REGISTRY_URL || DEFAULT_REGISTRY_URL
  let parsed
  try {
    parsed = YAML.parse(await fetchText(url))
  } catch (err) {
    if (err instanceof RuntimesError) throw err
    fail(`registry-malformed: unparseable YAML: ${String(err.message).split('\n')[0]}`)
  }
  const runtimes = validate(parsed)

  const families = []
  for (const p of runtimes) {
    const rows = rowsFor(p, TRIPLETS)
    if (rows.length === 0) continue
    families.push({
      payload: p.name,
      engine: typeof p.engine === 'string' ? p.engine : null,
      implementation: typeof p.implementation === 'string' ? p.implementation : null,
      default_version:
        p.default === undefined || p.default === null ? null : String(p.default),
      version_count: Array.isArray(p.versions) ? p.versions.length : 0,
      rows,
    })
  }
  if (families.length === 0) fail('registry-empty: no runtime payload publishes a platform cell')
  families.sort((a, b) => (a.payload < b.payload ? -1 : 1))

  // Publish the axis in canonical order, with any unknown triplet last.
  const seen = new Set()
  for (const family of families) for (const row of family.rows) for (const t in row.cells) seen.add(t)
  const axis = [
    ...TRIPLETS.map(([t]) => t).filter((t) => seen.has(t)),
    ...[...seen].filter((t) => !TRIPLETS.some(([k]) => k === t)).sort(),
  ]
  for (const family of families) {
    for (const row of family.rows) {
      row.cells = Object.fromEntries(axis.map((t) => [t, row.cells[t] ?? { present: false }]))
    }
  }

  const allCells = []
  const cellsByUrl = new Map()
  for (const family of families) {
    for (const row of family.rows) {
      for (const cell of Object.values(row.cells)) {
        if (!cell.present) continue
        allCells.push(cell)
        if (!cell.card_url) {
          cell.capability_state = 'unavailable'
          cell.capability_note = 'release row carries no package artifact to locate its card'
          continue
        }
        const list = cellsByUrl.get(cell.card_url) ?? []
        list.push(cell)
        cellsByUrl.set(cell.card_url, list)
      }
    }
  }

  let cardStats = { urls: 0, readings: [] }
  if (process.env.RUNTIMES_CARDS !== '0') {
    cardStats = await loadCards(cellsByUrl)
  } else {
    for (const cell of allCells) {
      cell.capability_state = 'unavailable'
      cell.capability_note = 'release cards were not read for this generation'
    }
  }
  const rowsTotal = families.reduce((n, f) => n + f.rows.length, 0)
  const tagged = allCells.filter((c) => (c.capabilities ?? []).length > 0).length
  const unreadable = allCells.filter(
    (c) => c.capability_state === 'unavailable' || c.capability_state === 'torn',
  ).length

  const data = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    source: {
      registry: DEFAULT_REGISTRY_URL,
      registry_repo: 'https://github.com/tebako-packages/registry',
      capability_cards: 'the published <stem>.manifest.json release card beside each runtime asset',
    },
    triplets: axis,
    families,
    counts: {
      runtime_payloads: runtimes.length,
      families: families.length,
      rows: rowsTotal,
      cells_published: allCells.length,
      cells_total: rowsTotal * axis.length,
      capability_tagged_cells: tagged,
      capability_unreadable_cells: unreadable,
      capabilities: countCapabilities(allCells),
    },
  }
  return { data, cardStats }
}

const stable = (d) => JSON.stringify(d, null, 2) + '\n'

const check = process.argv.includes('--check')
try {
  const { data, cardStats } = await build()
  if (check) {
    let committed
    try {
      committed = JSON.parse(readFileSync(OUT, 'utf8'))
    } catch (err) {
      fail(`runtimes-drift: cannot read the committed file (${err.message}) — run \`npm run runtimes\``)
    }
    const mask = (d) => ({ ...d, generated_at: null })
    const unreadableNow = data.counts.capability_unreadable_cells
    const unreadableThen = committed.counts?.capability_unreadable_cells ?? 0
    if (unreadableNow > unreadableThen) {
      fail(
        `runtimes-check-inconclusive: ${unreadableNow - unreadableThen} release cards could not be read this run (rate limit?) — retry before judging drift`,
      )
    }
    if (stable(mask(committed)) !== stable(mask(data))) {
      fail(`runtimes-drift: committed runtimes.json is stale — run \`npm run runtimes\``)
    }
    console.log(
      `runtimes: ${OUT} is current (${data.counts.families} families, ${data.counts.rows} lines, ${data.counts.cells_published} cells)`,
    )
  } else {
    mkdirSync(dirname(OUT), { recursive: true })
    const tmp = `${OUT}.tmp.${process.pid}`
    writeFileSync(tmp, stable(data))
    renameSync(tmp, OUT)
    const c = data.counts
    console.log(
      `runtimes: wrote ${OUT} — ${c.families} families, ${c.rows} version lines, ${c.cells_published}/${c.cells_total} cells, ${c.capability_tagged_cells} capability-tagged (${cardStats.urls} release cards read)`,
    )
  }
} catch (err) {
  if (err instanceof RuntimesError) {
    console.error(`build-runtimes: ${err.message}`)
    process.exit(1)
  }
  throw err
}
