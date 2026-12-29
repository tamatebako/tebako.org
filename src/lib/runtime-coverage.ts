// Runtime coverage helpers shared by the coverage page and its tests:
// the runtime/platform axis, the family grouping the matrix renders,
// and the build-time capability-shard reader.
//
// Capabilities come from each published runtime release's
// `<stem>.manifest.json` shard (the runtime factory's release card),
// fetched once per unique shard URL per build. A missing or malformed
// shard degrades to a named state and never fails the page build.

export interface PlatformRow {
  artifact?: string
  sha256?: string
  oci?: string
  release?: { ref?: string }
}

export interface VersionRow {
  version: string
  platforms?: Record<string, PlatformRow>
  release?: { ref?: string }
}

export interface Payload {
  name: string
  kind?: string
  engine?: string
  versions?: VersionRow[]
}

export interface RuntimeSpec {
  payload: string
  label: string
}

export const RUNTIMES: RuntimeSpec[] = [
  { payload: 'ruby', label: 'Ruby (MRI)' },
  { payload: 'python', label: 'Python (CPython)' },
  { payload: 'node', label: 'Node.js' },
  { payload: 'bun', label: 'Bun' },
  { payload: 'openjdk', label: 'Java (Temurin)' },
  { payload: 'openjdk-graalvm', label: 'Java (GraalVM)' },
  { payload: 'jruby', label: 'JRuby' },
  { payload: 'truffleruby', label: 'TruffleRuby (native)' },
  { payload: 'truffleruby-jvm', label: 'TruffleRuby (JVM)' },
  { payload: 'php', label: 'PHP' },
  { payload: 'julia', label: 'Julia' },
  { payload: 'r', label: 'R' },
  { payload: 'dotnet', label: '.NET' },
]

export const TRIPLETS: Array<[string, string, string]> = [
  ['aarch64-macos', 'macos-arm64', 'macOS arm64'],
  ['x86_64-macos', 'macos-x86_64', 'macOS x86-64'],
  ['x86_64-linux-gnu', 'linux-gnu-x86_64', 'Linux x86-64 (glibc)'],
  ['aarch64-linux-gnu', 'linux-gnu-arm64', 'Linux arm64 (glibc)'],
  ['x86_64-linux-musl', 'linux-musl-x86_64', 'Linux x86-64 (musl)'],
  ['aarch64-linux-musl', 'linux-musl-arm64', 'Linux arm64 (musl)'],
  ['x86_64-windows-ucrt', 'windows-ucrt64', 'Windows x86-64'],
  ['aarch64-windows-ucrt', 'windows-ucrt-arm64', 'Windows arm64'],
]

// The fixed capability vocabulary (runtime-manifest schema MINOR 4).
// The runtime factory owns it; this page renders the declared tokens in
// a stable order with their dimension labels.
export const CAPABILITY_VOCABULARY = [
  'zjit',
  'yjit',
  'jit',
  'free_threaded',
  'musl',
  'sdk',
  'windows_signed',
] as const

export type CapabilityToken = (typeof CAPABILITY_VOCABULARY)[number]

const CAPABILITY_LABELS: Record<CapabilityToken, string> = {
  zjit: 'ZJIT',
  yjit: 'YJIT',
  jit: 'JIT',
  free_threaded: 'free-threaded',
  musl: 'musl',
  sdk: 'SDK',
  windows_signed: 'Windows signed',
}

const CAPABILITY_DIMENSIONS: Record<CapabilityToken, string> = {
  zjit: 'JIT',
  yjit: 'JIT',
  jit: 'JIT',
  free_threaded: 'Free-threaded',
  musl: 'musl',
  sdk: 'SDK',
  windows_signed: 'Windows-signed',
}

export const CAPABILITY_DIMENSION_AXIS: Array<{
  label: string
  tokens: CapabilityToken[]
}> = [
  { label: 'JIT', tokens: ['zjit', 'yjit', 'jit'] },
  { label: 'Free-threaded', tokens: ['free_threaded'] },
  { label: 'musl', tokens: ['musl'] },
  { label: 'SDK', tokens: ['sdk'] },
  { label: 'Windows-signed', tokens: ['windows_signed'] },
]

export type CapabilityState = 'available' | 'legacy' | 'torn' | 'unavailable'

export interface CapabilityReading {
  state: CapabilityState
  tokens: CapabilityToken[]
  // Raw capability strings the vocabulary did not recognise; ignored by
  // readers with a named diagnostic (never displayed as a badge).
  unknown: string[]
  // The shard URL the reading came from (or was attempted at).
  sourceUrl: string | null
  note: string | null
}

export interface CapabilityShardDoc {
  capabilities?: unknown
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const VOCABULARY = new Set<string>(CAPABILITY_VOCABULARY)

export function capabilityLabel(token: CapabilityToken): string {
  return CAPABILITY_LABELS[token]
}

export function capabilityDimension(token: CapabilityToken): string {
  return CAPABILITY_DIMENSIONS[token]
}

// Order a declaration on the fixed vocabulary order, dropping unknown
// strings (a future vocabulary is ignored, never guessed).
export function orderCapabilities(raw: string[]): {
  tokens: CapabilityToken[]
  unknown: string[]
} {
  const present = new Set(raw)
  const tokens = CAPABILITY_VOCABULARY.filter((t) => present.has(t)) as CapabilityToken[]
  const unknown = raw.filter((r) => !VOCABULARY.has(r))
  return { tokens, unknown }
}

// Read a shard document into a capability reading. Absent `capabilities`
// is a legacy card; a non-array or a non-string member is torn and
// declares nothing (the loader's own rule).
export function readCapabilities(
  doc: unknown,
  sourceUrl: string | null,
): CapabilityReading {
  if (!isRecord(doc)) {
    return {
      state: 'unavailable',
      tokens: [],
      unknown: [],
      sourceUrl,
      note: 'release card is not a JSON object',
    }
  }
  if (!('capabilities' in doc) || doc.capabilities === undefined) {
    return {
      state: 'legacy',
      tokens: [],
      unknown: [],
      sourceUrl,
      note: 'release card predates the capabilities field',
    }
  }
  const raw = doc.capabilities
  if (!Array.isArray(raw) || raw.some((c) => typeof c !== 'string' || c.length === 0)) {
    return {
      state: 'torn',
      tokens: [],
      unknown: [],
      sourceUrl,
      note: 'capabilities field is not a list of non-empty strings',
    }
  }
  const { tokens, unknown } = orderCapabilities(raw as string[])
  return {
    state: 'available',
    tokens,
    unknown,
    sourceUrl,
    note: null,
  }
}

export interface Cell {
  present: boolean
  releaseUrl: string | null
  shardUrl: string | null
  capabilities: CapabilityReading
}

export interface MatrixRow {
  runtime: string
  family: string
  version: string
  cells: Cell[]
}

export interface FamilyGroup {
  runtime: string
  rows: MatrixRow[]
}

// A row's language version: the composite `<lang>-<wrapper>` shard-era
// spelling reduces to the language part (tpkg::versions::language_part's
// rule — the first dash-separated segment that parses as a version).
export function langVersion(version: string): string {
  const parts = version.split('-')
  const lang = parts.find((p) => /^\d+(\.\d+)+$/.test(p))
  return lang ?? version
}

// The flavor suffix a release-line version carries (`3.14.7-jit-0.3.9` →
// `jit`; `3.14.7-ft-0.3.9` → `ft`; a plain line or a Ruby wrapper line →
// ''). A flavor is a sibling release line, never a wrapper build.
const RUNTIME_FLAVORS = new Set(['jit', 'ft'])

export function flavorOf(version: string): string {
  const parts = version.split('-')
  const langIndex = parts.findIndex((p) => /^\d+(\.\d+)+$/.test(p))
  if (langIndex === -1) return ''
  const next = parts[langIndex + 1]
  return next && RUNTIME_FLAVORS.has(next) ? next : ''
}

function flavorRank(flavor: string): number {
  if (flavor === '') return 0
  if (flavor === 'jit') return 1
  if (flavor === 'ft') return 2
  return 3
}

// The family's key: the language version's major.minor line (ruby/python
// maintain several; the JS engines and javas use one).
export function familyOf(lang: string): string {
  const m = lang.match(/^(\d+\.\d+)/)
  return m ? m[1] : lang
}

// Segment-wise numeric compare for dotted versions ("0.17.4" > "0.2.0",
// never a string sort). Non-numeric segments compare by string.
export function cmpVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/)
  const pb = b.split(/[.-]/)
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

// A row's wrapper line: the registry version with the language part
// dropped ("24.22.1-2.8.64" → "2.8.64"; a plain "34.0.1" → "").
export function wrapperVersion(version: string, lang: string): string {
  return version === lang ? '' : version.replace(`${lang}-`, '')
}

export function releaseRefOf(row: VersionRow, platform?: PlatformRow): string | undefined {
  return platform?.release?.ref ?? row.release?.ref
}

export function releaseUrl(ref: string | undefined): string | null {
  if (!ref) return null
  const m = ref.match(/^tfs:github:([^:]+):([^:]+)$/)
  if (!m) return null
  return `https://github.com/${m[1]}/releases/tag/${m[2]}`
}

// The published shard asset URL for one platform entry: the release
// download directory of the row's release, named after the package stem.
// A universal image artifact (`<package>-universal.tfs`) keeps the
// per-platform executable stem in its shard, so the release-asset suffix
// replaces the universal marker when it is known.
export function shardUrl(
  ref: string | undefined,
  artifact: string | undefined,
  suffix?: string,
): string | null {
  if (!ref || !artifact) return null
  const m = ref.match(/^tfs:github:([^:]+):([^:]+)$/)
  if (!m) return null
  let stem = artifact.replace(/\.(exe|tfs|dll)$/, '')
  if (suffix && stem.endsWith('-universal')) stem = `${stem.slice(0, -'-universal'.length)}-${suffix}`
  return `https://github.com/${m[1]}/releases/download/${m[2]}/${stem}.manifest.json`
}

const UNTESTED: CapabilityReading = {
  state: 'unavailable',
  tokens: [],
  unknown: [],
  sourceUrl: null,
  note: 'not read',
}

// Rows grouped by language family and flavor line. The family's version
// is its newest row (language version, then wrapper line), and a platform
// cell is present when ANY row on that line publishes that platform — a
// platform leg often lands on a later wrapper build, so reading only the
// newest row would report a published platform as missing. Flavor lines
// (`-jit`, `-ft`) are sibling release lines and stay separate rows so
// their capability badges are not hidden by the plain twin. The cell
// links to the newest release that carries it.
export function rowsFor(label: string, payload: Payload | undefined): MatrixRow[] {
  if (!payload?.versions) return []
  const byFamily = new Map<string, Map<string, VersionRow[]>>()
  for (const row of payload.versions) {
    if (!isRecord(row.platforms)) continue
    const lang = langVersion(row.version)
    const fam = familyOf(lang)
    const flavor = flavorOf(row.version)
    const byFlavor = byFamily.get(fam) ?? new Map<string, VersionRow[]>()
    const rows = byFlavor.get(flavor) ?? []
    rows.push(row)
    byFlavor.set(flavor, rows)
    byFamily.set(fam, byFlavor)
  }

  function isNewer(a: VersionRow, b: VersionRow): boolean {
    const la = langVersion(a.version)
    const lb = langVersion(b.version)
    const byLang = cmpVersions(la, lb)
    if (byLang !== 0) return byLang > 0
    return cmpVersions(wrapperVersion(a.version, la), wrapperVersion(b.version, lb)) > 0
  }

  const newest = (rows: VersionRow[]): VersionRow =>
    rows.reduce((a, b) => (isNewer(b, a) ? b : a))

  return [...byFamily.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .flatMap(([fam, byFlavor]) =>
      [...byFlavor.entries()]
        .sort(([a], [b]) => flavorRank(a) - flavorRank(b) || (a < b ? -1 : 1))
        .map(([flavor, rows]) => ({
          runtime: label,
          family: fam,
          version: `${langVersion(newest(rows).version)}${flavor ? `-${flavor}` : ''}`,
          cells: TRIPLETS.map(([triplet, suffix]) => {
            const covering = rows.filter(
              (r) => isRecord(r.platforms) && triplet in r.platforms!,
            )
            const row = covering.length > 0 ? newest(covering) : null
            const platform = row?.platforms?.[triplet]
            const ref = row ? releaseRefOf(row, platform) : undefined
            return {
              present: row !== null,
              releaseUrl: row ? releaseUrl(ref) : null,
              shardUrl: row
                ? shardUrl(ref, platform?.artifact, suffix) ??
                  shardUrl(row.release?.ref, platform?.artifact, suffix)
                : null,
              capabilities: UNTESTED,
            }
          }),
        })),
    )
}

export interface CapabilityLoadOptions {
  // Concurrent shard fetches. Kept low to respect release-download rate
  // limits; every unique URL is fetched at most once per build.
  concurrency?: number
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

interface CacheEntry {
  promise: Promise<CapabilityReading>
}

// Stop hammering the release host once it answers a rate-limit status:
// the remaining cells degrade to unavailable immediately.
let throttledNote: string | null = null

async function fetchOneShard(
  url: string,
  timeoutMs: number,
  fetchImpl: typeof fetch,
): Promise<CapabilityReading> {
  if (throttledNote !== null) {
    return {
      state: 'unavailable',
      tokens: [],
      unknown: [],
      sourceUrl: url,
      note: throttledNote,
    }
  }
  try {
    const res = await fetchImpl(url, {
      headers: {
        accept: 'application/json',
        'user-agent': 'tebako-org-runtime-coverage',
      },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.status === 403 || res.status === 429) {
      throttledNote = `release host rate-limited the build (HTTP ${res.status})`
      return {
        state: 'unavailable',
        tokens: [],
        unknown: [],
        sourceUrl: url,
        note: throttledNote,
      }
    }
    if (!res.ok) {
      return {
        state: 'unavailable',
        tokens: [],
        unknown: [],
        sourceUrl: url,
        note: `HTTP ${res.status}`,
      }
    }
    let doc: unknown
    try {
      doc = JSON.parse(await res.text())
    } catch {
      return {
        state: 'unavailable',
        tokens: [],
        unknown: [],
        sourceUrl: url,
        note: 'release card is not valid JSON',
      }
    }
    return readCapabilities(doc, url)
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    return {
      state: 'unavailable',
      tokens: [],
      unknown: [],
      sourceUrl: url,
      note: reason,
    }
  }
}

// Fill every cell's capabilities from its shard URL. Each unique URL is
// fetched once (in-flight promises share the cache); after the call every
// cell carries a reading, and a failure degrades that cell only.
export async function loadCapabilities(
  groups: FamilyGroup[],
  options: CapabilityLoadOptions = {},
): Promise<{ unavailable: number; torn: number; legacy: number; fetched: number }> {
  const concurrency = options.concurrency ?? 8
  const timeoutMs = options.timeoutMs ?? 6000
  const fetchImpl = options.fetchImpl ?? fetch
  const cache = new Map<string, CacheEntry>()
  const urls = new Set<string>()

  for (const group of groups) {
    for (const row of group.rows) {
      for (const cell of row.cells) {
        if (cell.shardUrl) urls.add(cell.shardUrl)
      }
    }
  }

  const queue = [...urls]
  let next = 0
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (next < queue.length) {
      const url = queue[next++]
      const entry: CacheEntry = {
        promise: fetchOneShard(url, timeoutMs, fetchImpl),
      }
      cache.set(url, entry)
      await entry.promise
    }
  })
  await Promise.all(workers)

  let unavailable = 0
  let torn = 0
  let legacy = 0
  for (const group of groups) {
    for (const row of group.rows) {
      for (const cell of row.cells) {
        if (!cell.shardUrl) {
          if (cell.present) {
            cell.capabilities = {
              state: 'unavailable',
              tokens: [],
              unknown: [],
              sourceUrl: null,
              note: 'release row carries no package artifact to locate its card',
            }
            unavailable += 1
          }
          continue
        }
        const entry = cache.get(cell.shardUrl)
        cell.capabilities = entry ? await entry.promise : UNTESTED
        if (cell.capabilities.state === 'unavailable') unavailable += 1
        else if (cell.capabilities.state === 'torn') torn += 1
        else if (cell.capabilities.state === 'legacy') legacy += 1
      }
    }
  }
  return { unavailable, torn, legacy, fetched: cache.size }
}

// Test seam: reset the per-process throttle latch.
export function resetCapabilityThrottle(): void {
  throttledNote = null
}
