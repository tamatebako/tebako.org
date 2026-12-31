// build-competitive.mjs — regenerate src/data/competitive.json from the
// competitive benchmark suite (tamatebako/tebako's
// benchmarks/competitive/competitive.yaml) and, when one is published,
// the signed competitive verdict on the bench-history branch.
//
// The /compare/ page renders this checked-in file; the build never
// fetches. Two states are explicit in the data:
//
//   state: "verdict"    — a signed verdict was published; its id, citation
//                         URL, sha256 digest, rows and posture are carried
//                         here and every number on the page cites them.
//   state: "no-verdict" — the lane has not published a verdict yet; the
//                         file carries the suite's declared facts only (the
//                         families, the mechanisms and their declared
//                         isolation posture, the honest concessions), never
//                         a number.
//
// Fail closed: a verdict whose sidecar digest does not match its bytes, or
// whose document is not a competitive verdict, exits non-zero and leaves
// the committed file untouched.
//
// Usage:
//   node tools/build-competitive.mjs            # regenerate + write
//   node tools/build-competitive.mjs --check    # drift gate
// Env:
//   COMPETITIVE_VERDICT_URL  verdict URL override (tests, mirrors)
//   COMPETITIVE_SUITE_URL    suite URL override (tests, mirrors)
//   COMPETITIVE_OUT          output path override (tests)

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.COMPETITIVE_OUT
  ? resolve(process.env.COMPETITIVE_OUT)
  : join(ROOT, 'src', 'data', 'competitive.json')

const DEFAULT_SUITE_URL =
  'https://raw.githubusercontent.com/tamatebako/tebako/main/benchmarks/competitive/competitive.yaml'
const SUITE_BLOB =
  'https://github.com/tamatebako/tebako/blob/main/benchmarks/competitive/competitive.yaml'
const METHODOLOGY_DOC =
  'https://github.com/tamatebako/tebako/blob/main/docs/competitive-benchmark.md'
const RUN_COMMAND = 'benchmarks/competitive/run.sh --out out/competitive'
const DEFAULT_VERDICT_URL =
  'https://raw.githubusercontent.com/tamatebako/tebako/bench-history/competitive/latest/competitive-verdict.json'
const VERDICT_TREE =
  'https://github.com/tamatebako/tebako/tree/bench-history/competitive/latest'

class CompetitiveError extends Error {}

function fail(message) {
  throw new CompetitiveError(message)
}

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const isHex64 = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)

async function fetchBytes(url, { allowMissing = false } = {}) {
  if (url.startsWith('file://')) {
    try {
      return readFileSync(fileURLToPath(url))
    } catch (err) {
      if (allowMissing && err.code === 'ENOENT') return null
      fail(`source-unreachable: ${url}: ${err.message}`)
    }
  }
  let res
  try {
    res = await fetch(url, { headers: { 'user-agent': 'tebako-org-competitive' } })
  } catch (err) {
    fail(`source-unreachable: ${url}: ${err.message}`)
  }
  if (allowMissing && res.status === 404) return null
  if (!res.ok) fail(`source-unreachable: ${url}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

// `<64 hex>  <asset>` with an optional `*` binary marker; a sidecar naming
// a different asset is malformed (spec 47 §the per-asset sidecar rule).
function parseSidecar(text, expectedName) {
  const line = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? ''
  const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/.exec(line.trim())
  if (!m) fail('verdict-sidecar-malformed: the sidecar does not carry a sha256 and an asset name')
  const [, digest, name] = m
  const base = name.split('/').pop()
  if (expectedName && base !== expectedName) {
    fail(`verdict-sidecar-malformed: the sidecar names ${base}, not ${expectedName}`)
  }
  return digest
}

function metricsFromMethodology(methodology) {
  const keys = [
    'build_time',
    'artifact_size',
    'latency',
    'peak_rss',
    'cpu_time',
    'isolation_posture',
    'offline_run',
  ]
  return keys
    .filter((k) => typeof methodology?.[k] === 'string')
    .map((k) => ({ key: k, definition: methodology[k].replace(/\s+/g, ' ').trim() }))
}

function postureOf(mechanism) {
  const p = isRecord(mechanism.posture) ? mechanism.posture : {}
  const pick = (field, valueKey) => {
    const v = p[field]
    if (!isRecord(v)) return { value: null, note: null }
    return {
      value: typeof v[valueKey] === 'string' ? v[valueKey] : null,
      note: typeof v.note === 'string' ? v.note.replace(/\s+/g, ' ').trim() : null,
    }
  }
  return {
    filesystem_policy: pick('filesystem_policy', 'policy'),
    resource_caps: pick('resource_caps', 'caps'),
    signature_provenance: pick('signature_provenance', 'provenance'),
  }
}

function winsOf(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((w) => isRecord(w) && typeof w.winner === 'string' && typeof w.aspect === 'string')
    .map((w) => ({
      winner: w.winner,
      aspect: w.aspect,
      detail: typeof w.detail === 'string' ? w.detail.replace(/\s+/g, ' ').trim() : '',
    }))
}

function suiteBlock(suite, sourceUrl) {
  if (!isRecord(suite)) fail('suite-malformed: the suite document is not a mapping')
  const families = Object.entries(isRecord(suite.families) ? suite.families : {}).map(([id, f]) => ({
    id,
    description: isRecord(f) && typeof f.description === 'string' ? f.description.trim() : '',
    fixture: isRecord(f) && typeof f.fixture === 'string' ? f.fixture : null,
    entry: isRecord(f) && typeof f.entry === 'string' ? f.entry : null,
  }))
  // The mechanisms the suite declares, each with the families its targets
  // cover (derived, never authored twice).
  const mechanismFamilies = new Map()
  for (const target of Array.isArray(suite.targets) ? suite.targets : []) {
    if (!isRecord(target) || typeof target.mechanism !== 'string' || typeof target.family !== 'string') continue
    const list = mechanismFamilies.get(target.mechanism) ?? new Set()
    list.add(target.family)
    mechanismFamilies.set(target.mechanism, list)
  }
  const mechanisms = Object.entries(isRecord(suite.mechanisms) ? suite.mechanisms : {}).map(([id, m]) => ({
    id,
    label: isRecord(m) && typeof m.label === 'string' ? m.label : id,
    pin: isRecord(m) && typeof m.pin === 'string' ? m.pin : null,
    families: [...(mechanismFamilies.get(id) ?? [])].sort(),
    posture: postureOf(m),
  }))
  if (mechanisms.length === 0) fail('suite-malformed: the suite declares no mechanisms')
  const honest = winsOf(suite.honest_wins)
  if (honest.length === 0) fail('suite-malformed: the suite declares no honest_wins concessions')
  const methodology = isRecord(suite.methodology) ? suite.methodology : {}
  return {
    name: typeof suite.name === 'string' ? suite.name : null,
    source_url: sourceUrl,
    methodology_version: typeof methodology.version === 'number' ? methodology.version : null,
    iterations: typeof methodology.iterations === 'number' ? methodology.iterations : null,
    timeout_s: typeof methodology.timeout_s === 'number' ? methodology.timeout_s : null,
    build_timeout_s: typeof methodology.build_timeout_s === 'number' ? methodology.build_timeout_s : null,
    metrics: metricsFromMethodology(methodology),
    families,
    mechanisms,
    honest_wins: honest,
    tebako_wins: winsOf(suite.tebako_wins),
  }
}

function verdictBlock(doc, bytes, verdictUrl, sidecarUrl) {
  if (!isRecord(doc)) fail('verdict-malformed: the verdict is not a JSON object')
  if (doc.benchmark_verdict_schema !== 1)
    fail(`verdict-malformed: benchmark_verdict_schema is ${JSON.stringify(doc.benchmark_verdict_schema)}, expected 1`)
  if (doc.schema_version !== 1) fail('verdict-malformed: schema_version is not 1')
  if (doc.kind !== 'benchmark') fail(`verdict-malformed: kind is ${JSON.stringify(doc.kind)}, expected "benchmark"`)
  if (typeof doc.id !== 'string' || doc.id.length === 0) fail('verdict-malformed: no verdict id')
  if (typeof doc.created_at !== 'string') fail('verdict-malformed: no created_at')
  const c = doc.competitive
  if (!isRecord(c)) fail('verdict-malformed: no competitive block')
  if (!isHex64(c.methodology_sha256)) fail('verdict-malformed: competitive.methodology_sha256 is not a sha256')
  const rows = Array.isArray(c.rows) ? c.rows : fail('verdict-malformed: competitive.rows is not a list')
  if (rows.length === 0) fail('verdict-malformed: competitive.rows is empty')
  for (const row of rows) {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.mechanism !== 'string')
      fail('verdict-malformed: a row carries no id or mechanism')
    if (row.status === 'ok' && !isRecord(row.measurements))
      fail(`verdict-malformed: row ${row.id} is ok without measurements`)
    if (row.status !== 'ok' && typeof row.reason !== 'string')
      fail(`verdict-malformed: row ${row.id} is ${String(row.status)} without a named reason`)
  }
  const inputs = isRecord(doc.inputs) ? doc.inputs : {}
  const citation = isRecord(c.citation) ? c.citation : {}
  const signature = isRecord(doc.signature) ? doc.signature : {}
  const digest = sha256(bytes)
  const artifactUrl =
    typeof citation.artifact_url === 'string' && citation.artifact_url.length > 0
      ? citation.artifact_url
      : verdictUrl
  return {
    id: doc.id,
    created_at: doc.created_at,
    status: isRecord(doc.result) && typeof doc.result.status === 'string' ? doc.result.status : null,
    runner: typeof inputs.runner === 'string' ? inputs.runner : null,
    triplet: typeof inputs.triplet === 'string' ? inputs.triplet : null,
    tebako_version: typeof inputs.tebako_version === 'string' ? inputs.tebako_version : null,
    source_commit: typeof inputs.source_commit === 'string' ? inputs.source_commit : null,
    methodology_sha256: c.methodology_sha256,
    artifact: {
      url: artifactUrl,
      source_url: verdictUrl,
      sidecar_url: sidecarUrl,
      sha256: digest,
    },
    report_url: typeof citation.report_url === 'string' ? citation.report_url : null,
    report_sidecar_url:
      typeof citation.report_sidecar === 'string' ? citation.report_sidecar : null,
    signed: Boolean(signature.signed),
    arms: {
      classical: isRecord(signature.classical) && typeof signature.classical.asc === 'string' ? signature.classical.asc : null,
      pqc: isRecord(signature.pqc) && typeof signature.pqc.asc === 'string' ? signature.pqc.asc : null,
    },
    rows: rows.map((row) => ({
      id: row.id,
      mechanism: row.mechanism,
      family: typeof row.family === 'string' ? row.family : null,
      status: typeof row.status === 'string' ? row.status : null,
      present: Boolean(row.present),
      reason: typeof row.reason === 'string' ? row.reason : null,
      versions: isRecord(row.versions) ? row.versions : {},
      posture: isRecord(row.posture) ? row.posture : {},
      measurements: isRecord(row.measurements) ? row.measurements : null,
      rerun: typeof row.rerun === 'string' ? row.rerun : null,
    })),
    honest_wins: winsOf(c.honest_wins),
    tebako_wins: winsOf(c.tebako_wins),
  }
}

async function loadVerdict(verdictUrl) {
  const bytes = await fetchBytes(verdictUrl, { allowMissing: true })
  if (bytes === null) return null
  const sidecarUrl = `${verdictUrl}.sha256`
  const sidecarBytes = await fetchBytes(sidecarUrl)
  const sidecarDigest = parseSidecar(
    Buffer.from(sidecarBytes).toString('utf8'),
    verdictUrl.split('/').pop(),
  )
  const digest = sha256(bytes)
  if (sidecarDigest !== digest) {
    fail(
      `verdict-tampered: the verdict's sha256 is ${digest} but its sidecar anchors ${sidecarDigest} — refusing to publish numbers`,
    )
  }
  let doc
  try {
    doc = JSON.parse(Buffer.from(bytes).toString('utf8'))
  } catch (err) {
    fail(`verdict-malformed: not valid JSON (${err.message})`)
  }
  return verdictBlock(doc, bytes, verdictUrl, sidecarUrl)
}

async function build() {
  const suiteUrl = process.env.COMPETITIVE_SUITE_URL || DEFAULT_SUITE_URL
  const verdictUrl = process.env.COMPETITIVE_VERDICT_URL || DEFAULT_VERDICT_URL

  const suiteBytes = await fetchBytes(suiteUrl)
  let suiteDoc
  try {
    suiteDoc = YAML.parse(Buffer.from(suiteBytes).toString('utf8'))
  } catch (err) {
    fail(`suite-malformed: unparseable YAML: ${String(err.message).split('\n')[0]}`)
  }
  const suite = suiteBlock(suiteDoc, suiteUrl)
  const verdict = await loadVerdict(verdictUrl)

  return {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    state: verdict ? 'verdict' : 'no-verdict',
    source: {
      suite: {
        url: suiteUrl,
        blob: SUITE_BLOB,
        methodology: METHODOLOGY_DOC,
        run: RUN_COMMAND,
      },
      verdict: {
        url: verdictUrl,
        sidecar_url: `${verdictUrl}.sha256`,
        tree: VERDICT_TREE,
      },
    },
    suite,
    verdict,
  }
}

const stable = (d) => JSON.stringify(d, null, 2) + '\n'

const check = process.argv.includes('--check')
try {
  const data = await build()
  if (check) {
    let committed
    try {
      committed = JSON.parse(readFileSync(OUT, 'utf8'))
    } catch (err) {
      fail(`competitive-drift: cannot read the committed file (${err.message}) — run \`npm run competitive\``)
    }
    const mask = (d) => ({ ...d, generated_at: null })
    if (stable(mask(committed)) !== stable(mask(data))) {
      fail(`competitive-drift: committed competitive.json is stale — run \`npm run competitive\``)
    }
    console.log(`competitive: ${OUT} is current (state ${data.state})`)
  } else {
    mkdirSync(dirname(OUT), { recursive: true })
    const tmp = `${OUT}.tmp.${process.pid}`
    writeFileSync(tmp, stable(data))
    renameSync(tmp, OUT)
    console.log(
      `competitive: wrote ${OUT} — state ${data.state}, ${data.suite.mechanisms.length} mechanisms, ${data.verdict ? `${data.verdict.rows.length} verdict rows` : 'no verdict published'}`,
    )
  }
} catch (err) {
  if (err instanceof CompetitiveError) {
    console.error(`build-competitive: ${err.message}`)
    process.exit(1)
  }
  throw err
}
