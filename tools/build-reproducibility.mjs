// build-reproducibility.mjs — regenerate src/data/reproducibility.json,
// the per-leg reproducibility record the /reproducibility/ page renders.
//
// Three upstream anchors, one authored ledger:
//
// * docs/reproducible.md in tamatebako/tebako-runtime-ruby — the factory
//   owns the claim and its scope. The generator parses the doc's per-leg
//   status table and requires the ledger's legs and exe scopes to match
//   it exactly; a re-scoped claim upstream fails the run, never a
//   quietly divergent page.
// * .github/workflows/reproduce.yml in the same repo — the public
//   verification surface. The generator requires the workflow to exist
//   and to carry the four dispatch inputs the page documents.
// * Durable verification verdicts (schema verdict.yaml, schema 1) — the
//   primary evidence. Every verdict is shape-validated, its digest and
//   sidecar are checked, every declared evidence file is hashed against
//   its declared digest, and a signed verdict must carry a signature arm.
//   Verdicts are read from a local evidence directory
//   (REPRO_EVIDENCE_DIR points at a directory holding verdict.json or
//   *.verdict.json) or discovered as release assets of the release tag
//   through the GitHub release API. A matching verdict replaces the
//   leg's legacy CI-run citation; no run id is emitted as primary
//   evidence.
//
// Backward-compatible input path: a leg without a durable verdict still
// cites its ledger `evidence.runs` through the GitHub runs API (the
// twin-run proof), and the proven linux leg is additionally anchored
// against the published release's .sha256 sidecar. Those run URLs are
// retained only as secondary metadata; the primary citation is the
// immutable release record, never a run URL.
//
// The ledger below is the record of the arc's E-runs (the twin-run
// proofs); a new proof lands by editing it here, and the live checks
// refuse a citation that does not hold up. A pending leg names its
// proof-dispatch and never says "expected" — the ledger validation
// rejects the word.
//
// The page renders only the checked-in file; the build never fetches.
// Fails closed: a malformed doc, a moved workflow, a red or missing
// run, a malformed/tampered/unsigned verdict, or a drifted sidecar exits
// non-zero and leaves the committed file untouched.
//
// Usage:
//   node tools/build-reproducibility.mjs            # regenerate + write
//   node tools/build-reproducibility.mjs --check    # drift gate: exit 1 if
//                                                   # the committed file != fresh run
// Env:
//   REPRO_DOC_URL            reproducible.md override (tests, mirrors)
//   REPRO_WORKFLOW_URL       reproduce.yml override
//   REPRO_RUNS_API_BASE      runs-API base override (legacy input path)
//   REPRO_RELEASE_BASE       release-download base override
//   REPRO_RELEASE_API_URL    release metadata listing override (durable
//                            verdict discovery)
//   REPRO_EVIDENCE_DIR       local verdict evidence directory (path or
//                            file:// URL); when set, durable evidence is
//                            loaded from it and nowhere else
//   REPRO_OUT                output file override (tests)
//   GITHUB_TOKEN             raised API rate limits (CI)

import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.REPRO_OUT
  ? resolve(process.env.REPRO_OUT)
  : join(ROOT, 'src', 'data', 'reproducibility.json')

const REPO = 'tamatebako/tebako-runtime-ruby'
const DEFAULT_DOC_URL = `https://raw.githubusercontent.com/${REPO}/main/docs/reproducible.md`
const DEFAULT_WORKFLOW_URL = `https://raw.githubusercontent.com/${REPO}/main/.github/workflows/reproduce.yml`
const DEFAULT_RUNS_API_BASE = `https://api.github.com/repos/${REPO}/actions/runs`
const DEFAULT_RELEASE_BASE = `https://github.com/${REPO}/releases/download`
const DOC_PAGE = `https://github.com/${REPO}/blob/main/docs/reproducible.md`
const WORKFLOW_PAGE = `https://github.com/${REPO}/actions/workflows/reproduce.yml`
const RUNS_PAGE = `https://github.com/${REPO}/actions/runs`

// The release line the record covers. The era law (the doc's own table)
// reads: tags at or below v0.17.15 predate the reproducible-build arc,
// so reproduce.yml verifies their published-integrity floor; the
// identity rows light up on the first post-arc release. Repin here when
// the line moves.
const RELEASE_LINE = { tag: 'v0.17.15', ruby_version: '4.0.9' }
const DEFAULT_RELEASE_API_URL = `https://api.github.com/repos/${REPO}/releases/tags/${RELEASE_LINE.tag}`
// The public citation base is always the canonical GitHub release URL,
// independent of a local test/mirror override of the fetch base.
const CITATION_RELEASE_BASE = `https://github.com/${REPO}/releases/download`

const STATUSES = new Set(['proven', 'pending'])
const VERDICT_KINDS = new Set([
  'reproducibility',
  'package-path',
  'jail-conformance',
  'compliance-scan',
  'benchmark',
])
const VERDICT_RESULTS = new Set(['pass', 'fail', 'inconclusive'])
const CHECK_STATUSES = new Set(['pass', 'fail', 'skip'])
const SUBJECT_KINDS = new Set(['release', 'tag', 'artifact'])
const HEX64 = /^[0-9a-f]{64}$/
const HEX_COMMIT = /^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/
const HEX_PREFIX = /^[0-9a-f]{7,40}$/
const VERDICT_ID = /^[A-Za-z0-9._-]+$/
const KEYID = /^[0-9a-fA-F]{16}$/
const RFC3339_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/

// The evidence ledger. One row per leg of the release line, in the doc's
// own table order; `doc_leg` and `exe_scope` are the doc's exact cell
// texts (the anchor check holds them equal). Evidence runs record the
// commit prefix the API check verifies; doc_cited runs must also appear
// in the doc's proving-dispatch cell for the leg.
const LEGS = [
  {
    id: 'linux-gnu-x86_64',
    doc_leg: 'linux-gnu × x86_64',
    label: 'Linux x86-64 (glibc)',
    platform: 'linux-gnu',
    arch: 'x86_64',
    exe_scope: 'published bytes (unsigned)',
    status: 'proven',
    claim:
      'Byte-identical exe and environment image across two independent runners; the rebuilt exe equals the published v0.17.15 exe byte for byte.',
    digests: [
      {
        label: 'exe',
        value: '4d858ae03cf75373f727414982cd6e6225b377160d8f191a6aeacdff7bda7e59',
        complete: true,
      },
      { label: 'env image', value: '206081a84330', complete: false },
    ],
    evidence: {
      name: 'E2',
      doc_cited: true,
      runs: [
        { id: 44983654950, sha: '3e25a6a4' },
        { id: 45000701327, sha: '3e25a6a4' },
      ],
    },
    published_exe_anchor: 'tebako-runtime-0.17.15-ruby-4.0.9-linux-gnu-x86_64.sha256',
    note: null,
  },
  {
    id: 'linux-gnu-arm64',
    doc_leg: 'linux-gnu × arm64',
    label: 'Linux arm64 (glibc)',
    platform: 'linux-gnu',
    arch: 'arm64',
    exe_scope: 'published bytes (unsigned)',
    status: 'pending',
    claim: 'No proving twin-run has been dispatched for this leg.',
    digests: [],
    evidence: null,
    note: 'The leg builds on the same containerized recipe as the proven linux-gnu × x86_64 leg.',
  },
  {
    id: 'linux-musl-x86_64',
    doc_leg: 'linux-musl × x86_64',
    label: 'Linux x86-64 (musl)',
    platform: 'linux-musl',
    arch: 'x86_64',
    exe_scope: 'published bytes (unsigned)',
    status: 'pending',
    claim: 'No proving twin-run has been dispatched for this leg.',
    digests: [],
    evidence: null,
    note: null,
  },
  {
    id: 'linux-musl-arm64',
    doc_leg: 'linux-musl × arm64',
    label: 'Linux arm64 (musl)',
    platform: 'linux-musl',
    arch: 'arm64',
    exe_scope: 'published bytes (unsigned)',
    status: 'pending',
    claim: 'No proving twin-run has been dispatched for this leg.',
    digests: [],
    evidence: null,
    note: null,
  },
  {
    id: 'macos-x86_64',
    doc_leg: 'macos × x86_64',
    label: 'macOS x86-64',
    platform: 'macos',
    arch: 'x86_64',
    exe_scope: 'pre-signing digest (codesign rewrites the published exe)',
    status: 'pending',
    claim: 'No proving twin-run has been dispatched for this leg.',
    digests: [],
    evidence: null,
    note:
      'The arm64 twin-run found the rss gemspec\u2019s writer-fingerprint leak (the factory\u2019s issue #384); the fix normalizes the writer fingerprint at deploy (#385), a step every macos leg shares. brew formulae float within a runner image and are recorded, not pinned.',
  },
  {
    id: 'macos-arm64',
    doc_leg: 'macos × arm64',
    label: 'macOS arm64',
    platform: 'macos',
    arch: 'arm64',
    exe_scope: 'pre-signing digest (codesign rewrites the published exe)',
    status: 'proven',
    claim:
      'Pre-signing-identical exe and byte-identical environment image across two independent runs of the same tree.',
    digests: [
      {
        label: 'exe (pre-signing)',
        value: '7efd761191a2cc7ff26b068d7006c30f307372ef21c79a87711dab39c41d4759',
        complete: true,
      },
      {
        label: 'env image',
        value: '3d162800663476aea902896bc9291a590642ac1ab8165c74756f253806d1d16f',
        complete: true,
      },
    ],
    evidence: {
      name: 'E3',
      doc_cited: false,
      runs: [
        { id: 45138271519, sha: '3abe8c7d' },
        { id: 45138277368, sha: '3abe8c7d' },
      ],
    },
    note:
      'brew formulae float within a runner image and are recorded, not pinned; the resolved versions land in the run\u2019s provenance record.',
  },
  {
    id: 'windows-ucrt64',
    doc_leg: 'windows × ucrt64',
    label: 'Windows x86-64 (UCRT)',
    platform: 'windows',
    arch: 'x86_64',
    exe_scope:
      'published bytes (unsigned today; the compare reads the presign record the day Authenticode arms)',
    status: 'proven',
    claim:
      'Pre-signing-identical exe and byte-identical environment image across two independent runs of the same tree.',
    digests: [
      {
        label: 'exe (pre-signing)',
        value: '8846e4bd75da53e12fab6de1508e7ed9d6dc6e85cbd3aafe601810736f08a566',
        complete: true,
      },
      {
        label: 'env image',
        value: '4083ab3e9f94abc18663b07324cb3c13f749a7390170b55583af92beef7a6906',
        complete: true,
      },
    ],
    evidence: {
      name: 'E4',
      doc_cited: false,
      runs: [
        { id: 45138283413, sha: '3abe8c7d' },
        { id: 45138288574, sha: '3abe8c7d' },
      ],
    },
    note:
      'MSYS2 tracks the rolling repository and is recorded, not pinned: byte-identity is claimed while the recorded pacman resolution stands, and the provenance record carries the resolution\u2019s digest.',
  },
  {
    id: 'windows-ucrt-arm64',
    doc_leg: 'windows × ucrt-arm64',
    label: 'Windows arm64 (UCRT)',
    platform: 'windows',
    arch: 'arm64',
    exe_scope: 'published bytes (unsigned today; same presign handling)',
    status: 'pending',
    claim: 'No proving twin-run has been dispatched for this leg.',
    digests: [],
    evidence: null,
    note:
      'The same MSYS2 scope applies as on the ucrt64 leg, and the build-log sweep (#385) runs on every windows leg.',
  },
]

class ReproError extends Error {}

const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

function fail(message) {
  throw new ReproError(message)
}

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

async function fetchText(url, what) {
  if (url.startsWith('file://')) {
    try {
      return readFileSync(fileURLToPath(url), 'utf8')
    } catch (err) {
      fail(`${what}-unreachable: ${url}: ${err.message}`)
    }
  }
  let res
  try {
    res = await fetch(url, {
      headers: {
        'user-agent': 'tebako-org-reproducibility',
        ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
    })
  } catch (err) {
    fail(`${what}-unreachable: ${url}: ${err.message}`)
  }
  if (!res.ok) fail(`${what}-unreachable: ${url}: HTTP ${res.status}`)
  return res.text()
}

async function fetchBytes(url, what) {
  if (url.startsWith('file://')) {
    try {
      return readFileSync(fileURLToPath(url))
    } catch (err) {
      fail(`${what}-unreachable: ${url}: ${err.message}`)
    }
  }
  let res
  try {
    res = await fetch(url, {
      headers: {
        'user-agent': 'tebako-org-reproducibility',
        ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
    })
  } catch (err) {
    fail(`${what}-unreachable: ${url}: ${err.message}`)
  }
  if (!res.ok) fail(`${what}-unreachable: ${url}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

async function fetchOptionalText(url, what) {
  if (url.startsWith('file://')) {
    try {
      return readFileSync(fileURLToPath(url), 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') return null
      fail(`${what}-unreachable: ${url}: ${err.message}`)
    }
  }
  let res
  try {
    res = await fetch(url, {
      headers: {
        'user-agent': 'tebako-org-reproducibility',
        ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
    })
  } catch (err) {
    fail(`${what}-unreachable: ${url}: ${err.message}`)
  }
  if (res.status === 404) return null
  if (!res.ok) fail(`${what}-unreachable: ${url}: HTTP ${res.status}`)
  return res.text()
}

function parseJson(text, what) {
  try {
    return JSON.parse(text)
  } catch (err) {
    fail(`${what}-malformed: unparseable JSON: ${err.message.split('\n')[0]}`)
  }
}

// --- Ledger validation ---------------------------------------------------
// The authored record, held to the honest-table law before any network
// traffic: a proven leg carries evidence and digests, a pending leg
// carries neither and never says "expected".

function validateLedger(legs) {
  const ids = new Set()
  for (const leg of legs) {
    const where = `leg ${leg.id ?? '?'}`
    if (typeof leg.id !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(leg.id))
      fail(`ledger-malformed: ${where}: id ${JSON.stringify(leg.id)} is not a leg id`)
    if (ids.has(leg.id)) fail(`ledger-malformed: duplicate leg id ${leg.id}`)
    ids.add(leg.id)
    for (const key of ['doc_leg', 'label', 'platform', 'arch', 'exe_scope', 'claim']) {
      if (typeof leg[key] !== 'string' || leg[key].length === 0)
        fail(`ledger-malformed: ${where}.${key} is not a non-empty string`)
    }
    if (!STATUSES.has(leg.status))
      fail(`ledger-malformed: ${where}.status ${JSON.stringify(leg.status)} is not proven|pending`)
    if (!Array.isArray(leg.digests)) fail(`ledger-malformed: ${where}.digests is not a list`)
    for (const [i, d] of leg.digests.entries()) {
      if (!isRecord(d) || typeof d.label !== 'string' || typeof d.value !== 'string' || typeof d.complete !== 'boolean')
        fail(`ledger-malformed: ${where}.digests[${i}] is not a {label, value, complete} record`)
      if (d.complete && !HEX64.test(d.value))
        fail(`ledger-malformed: ${where}.digests[${i}].value is marked complete but is not 64 hex chars`)
      if (!d.complete && !HEX_PREFIX.test(d.value))
        fail(`ledger-malformed: ${where}.digests[${i}].value is not a hex prefix`)
    }
    if (leg.note !== null && typeof leg.note !== 'string')
      fail(`ledger-malformed: ${where}.note is neither a string nor null`)
    if (leg.status === 'proven') {
      if (!isRecord(leg.evidence) || leg.evidence === null)
        fail(`ledger-malformed: ${where} is proven but carries no evidence`)
      if (typeof leg.evidence.name !== 'string' || leg.evidence.name.length === 0)
        fail(`ledger-malformed: ${where}.evidence.name is not a non-empty string`)
      if (typeof leg.evidence.doc_cited !== 'boolean')
        fail(`ledger-malformed: ${where}.evidence.doc_cited is not a boolean`)
      if (!Array.isArray(leg.evidence.runs))
        fail(`ledger-malformed: ${where}.evidence.runs is not a list`)
      for (const [i, r] of leg.evidence.runs.entries()) {
        if (!Number.isInteger(r.id) || r.id <= 0)
          fail(`ledger-malformed: ${where}.evidence.runs[${i}].id is not a run id`)
        if (typeof r.sha !== 'string' || !HEX_PREFIX.test(r.sha))
          fail(`ledger-malformed: ${where}.evidence.runs[${i}].sha is not a commit prefix`)
      }
      if (leg.digests.length === 0)
        fail(`ledger-malformed: ${where} is proven but cites no digests — the claim carries no hashes`)
    } else {
      if (leg.evidence !== null)
        fail(`ledger-malformed: ${where} is pending but carries evidence — a pending row names its proof-dispatch, not a verdict`)
      if (leg.digests.length !== 0)
        fail(`ledger-malformed: ${where} is pending but cites digests`)
      if (/expect/i.test(leg.claim) || (typeof leg.note === 'string' && /expect/i.test(leg.note)))
        fail(`ledger-malformed: ${where} is pending and says "expected" — a pending row names its proof-dispatch, never an expectation`)
    }
    if (leg.published_exe_anchor !== undefined && typeof leg.published_exe_anchor !== 'string')
      fail(`ledger-malformed: ${where}.published_exe_anchor is not an asset name`)
  }
  return legs
}

// --- The doc anchor -------------------------------------------------------
// The factory's doc owns the claim and its scope. Parse the per-leg
// status table and hold the ledger equal to it, cell by cell where the
// ledger asserts equality.

function parseDocTable(doc) {
  const lines = doc.split('\n')
  const start = lines.findIndex((l) => l.trim() === '## Per-leg status')
  if (start === -1) fail('doc-anchor: docs/reproducible.md carries no "## Per-leg status" section — the claim surface moved')
  const section = []
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break
    section.push(line)
  }
  const rows = []
  for (const line of section) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue
    const cells = trimmed.split('|').slice(1, -1).map((c) => c.trim())
    if (cells.length !== 4) continue
    if (cells[0] === 'leg' || /^-+$/.test(cells[0])) continue
    rows.push({ leg: cells[0], exe_scope: cells[1], status: cells[2], dispatch: cells[3] })
  }
  if (rows.length === 0) fail('doc-anchor: the "## Per-leg status" table carries no leg rows — the doc changed shape')
  return rows
}

function checkDocAnchor(legs, docRows) {
  const byLeg = new Map(docRows.map((r) => [r.leg, r]))
  const want = new Set(legs.map((l) => l.doc_leg))
  const have = new Set(byLeg.keys())
  for (const name of want) {
    if (!have.has(name)) fail(`doc-anchor: the doc's per-leg table has no "${name}" row — the ledger and the factory's claim disagree`)
  }
  for (const name of have) {
    if (!want.has(name)) fail(`doc-anchor: the doc's per-leg table adds "${name}", which the ledger does not declare — review the ledger`)
  }
  for (const leg of legs) {
    const row = byLeg.get(leg.doc_leg)
    if (row.exe_scope !== leg.exe_scope)
      fail(
        `doc-anchor: ${leg.id}: the doc scopes the exe ${JSON.stringify(row.exe_scope)} but the ledger says ${JSON.stringify(leg.exe_scope)} — the claim was re-scoped upstream; review the ledger`,
      )
    if (leg.evidence?.doc_cited) {
      for (const r of leg.evidence.runs) {
        if (!row.dispatch.includes(String(r.id)))
          fail(`doc-anchor: ${leg.id}: run ${r.id} no longer appears in the doc's proving-dispatch cell — the factory's record and the page's evidence disagree`)
      }
    }
  }
}

// --- The workflow anchor --------------------------------------------------
// The page documents reproduce.yml's dispatch inputs; require them to
// exist so the instructions can never drift from the surface.

function checkWorkflowAnchor(workflowText) {
  for (const needle of ['workflow_dispatch', 'tag', 'ruby_version', 'platform', 'arch']) {
    if (!workflowText.includes(needle))
      fail(`workflow-anchor: reproduce.yml no longer carries "${needle}" — the documented verification command drifted`)
  }
}

// --- Durable verdict validation (schema verdict.yaml, schema 1) ----------
// Mirrors the schema's grammar and the verifier's shape rules: a
// truncated, retyped, or inconsistent verdict fails closed by name.

function safeBareName(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name !== '.' &&
    name !== '..' &&
    !name.includes('/') &&
    !name.includes('\\') &&
    !/[\x00-\x1f\x7f]/.test(name)
  )
}

function validateVerdict(doc, where) {
  if (!isRecord(doc)) fail(`verdict-malformed: ${where}: top level is not a JSON object`)
  if (doc.schema_version !== 1)
    fail(`verdict-malformed: ${where}: schema_version ${JSON.stringify(doc.schema_version)} (want 1)`)
  if (typeof doc.kind !== 'string' || !VERDICT_KINDS.has(doc.kind))
    fail(`verdict-malformed: ${where}: kind ${JSON.stringify(doc.kind)} is unknown`)
  if (typeof doc.id !== 'string' || !VERDICT_ID.test(doc.id))
    fail(`verdict-malformed: ${where}: id ${JSON.stringify(doc.id)} is not a verdict id`)
  if (typeof doc.created_at !== 'string' || !RFC3339_UTC.test(doc.created_at) || Number.isNaN(Date.parse(doc.created_at)))
    fail(`verdict-malformed: ${where}: created_at ${JSON.stringify(doc.created_at)} is not RFC 3339 UTC`)

  if (!Array.isArray(doc.subject) || doc.subject.length === 0)
    fail(`verdict-malformed: ${where}: subject is not a non-empty list`)
  for (const [i, s] of doc.subject.entries()) {
    const at = `${where}: subject[${i}]`
    if (!isRecord(s)) fail(`verdict-malformed: ${at} is not an object`)
    if (typeof s.kind !== 'string' || !SUBJECT_KINDS.has(s.kind))
      fail(`verdict-malformed: ${at}.kind ${JSON.stringify(s.kind)} is unknown`)
    if (typeof s.ref !== 'string' || s.ref.length === 0)
      fail(`verdict-malformed: ${at}.ref is not a non-empty string`)
    if (s.kind === 'tag' && (typeof s.commit !== 'string' || !HEX_COMMIT.test(s.commit)))
      fail(`verdict-malformed: ${at}.commit is required for a tag subject and must be a commit digest`)
    if (s.commit !== undefined && (typeof s.commit !== 'string' || !HEX_COMMIT.test(s.commit)))
      fail(`verdict-malformed: ${at}.commit is not a commit digest`)
    if (s.kind === 'artifact') {
      if (!safeBareName(s.ref))
        fail(`verdict-malformed: ${at}.ref is not a bare file name`)
      if (typeof s.sha256 !== 'string' || !HEX64.test(s.sha256))
        fail(`verdict-malformed: ${at}.sha256 is required for an artifact subject and must be 64 hex`)
    }
  }

  if (!isRecord(doc.inputs)) fail(`verdict-malformed: ${where}: inputs is not an object`)
  for (const key of ['runner', 'toolchain', 'os', 'triplet', 'tebako_version']) {
    if (typeof doc.inputs[key] !== 'string' || doc.inputs[key].length === 0)
      fail(`verdict-malformed: ${where}: inputs.${key} is not a non-empty string`)
  }
  if (typeof doc.inputs.source_commit !== 'string' || !HEX_COMMIT.test(doc.inputs.source_commit))
    fail(`verdict-malformed: ${where}: inputs.source_commit is not a commit digest`)

  if (!isRecord(doc.result)) fail(`verdict-malformed: ${where}: result is not an object`)
  if (typeof doc.result.status !== 'string' || !VERDICT_RESULTS.has(doc.result.status))
    fail(`verdict-malformed: ${where}: result.status ${JSON.stringify(doc.result.status)} is not pass|fail|inconclusive`)
  if (!Array.isArray(doc.result.checks))
    fail(`verdict-malformed: ${where}: result.checks is not a list`)
  const checks = []
  for (const [i, c] of doc.result.checks.entries()) {
    const at = `${where}: result.checks[${i}]`
    if (!isRecord(c)) fail(`verdict-malformed: ${at} is not an object`)
    if (typeof c.name !== 'string' || c.name.length === 0)
      fail(`verdict-malformed: ${at}.name is not a non-empty string`)
    if (typeof c.status !== 'string' || !CHECK_STATUSES.has(c.status))
      fail(`verdict-malformed: ${at}.status ${JSON.stringify(c.status)} is not pass|fail|skip`)
    if (typeof c.detail !== 'string' || c.detail.length === 0)
      fail(`verdict-malformed: ${at}.detail is not a non-empty string`)
    if (c.digest !== undefined && (typeof c.digest !== 'string' || !HEX64.test(c.digest)))
      fail(`verdict-malformed: ${at}.digest is not 64 hex`)
    checks.push({
      name: c.name,
      status: c.status,
      detail: c.detail,
      ...(c.digest !== undefined ? { digest: c.digest } : {}),
    })
  }
  if (doc.result.status === 'pass' && checks.some((c) => c.status === 'fail'))
    fail(`verdict-malformed: ${where}: result.status is pass but a check row is fail`)

  if (!Array.isArray(doc.evidence)) fail(`verdict-malformed: ${where}: evidence is not a list`)
  const evidenceNames = new Set()
  const evidence = []
  for (const [i, e] of doc.evidence.entries()) {
    const at = `${where}: evidence[${i}]`
    if (!isRecord(e)) fail(`verdict-malformed: ${at} is not an object`)
    if (!safeBareName(e.name)) fail(`verdict-malformed: ${at}.name is not a bare file name`)
    if (evidenceNames.has(e.name)) fail(`verdict-malformed: ${where}: duplicate evidence name ${e.name}`)
    evidenceNames.add(e.name)
    if (typeof e.sha256 !== 'string' || !HEX64.test(e.sha256))
      fail(`verdict-malformed: ${at}.sha256 is not 64 hex`)
    evidence.push({ name: e.name, sha256: e.sha256 })
  }

  if (!isRecord(doc.signature)) fail(`verdict-malformed: ${where}: signature is not an object`)
  if (typeof doc.signature.signed !== 'boolean')
    fail(`verdict-malformed: ${where}: signature.signed is not a boolean`)
  for (const arm of ['classical', 'pqc']) {
    if (doc.signature[arm] === undefined) continue
    const a = doc.signature[arm]
    if (!isRecord(a)) fail(`verdict-malformed: ${where}: signature.${arm} is not an object`)
    if (!safeBareName(a.asc)) fail(`verdict-malformed: ${where}: signature.${arm}.asc is not a bare file name`)
    if (a.keyid !== undefined && (typeof a.keyid !== 'string' || !KEYID.test(a.keyid)))
      fail(`verdict-malformed: ${where}: signature.${arm}.keyid is not a 16-hex keyid`)
  }
  return doc
}

function parseSidecar(text, asset, where) {
  const parts = text.trim().split(/\s+/)
  const hex = parts[0] ?? ''
  if (!HEX64.test(hex)) fail(`sidecar-malformed: ${where}: first field is not 64 hex`)
  if (parts[1] !== undefined) {
    const named = parts[1].replace(/^\*/, '')
    if (named !== asset)
      fail(`sidecar-malformed: ${where}: sidecar names ${JSON.stringify(named)}, not ${JSON.stringify(asset)}`)
  }
  return hex
}

function resolveSignatureArms(doc, verdictFile, hasFile, where) {
  if (!doc.signature.signed)
    fail(`verdict-unsigned: ${where}: cited verdict is not signed`)
  const arms = { classical: null, pqc: null }
  const defaults = {
    classical: `${verdictFile}.asc`,
    pqc: `${verdictFile}.pqc.asc`,
  }
  for (const arm of ['classical', 'pqc']) {
    const declared = doc.signature[arm]
    if (declared) {
      if (!hasFile(declared.asc))
        fail(`verdict-signature-missing: ${where}: declared ${arm} arm ${declared.asc} is absent`)
      arms[arm] = {
        asc: declared.asc,
        keyid: declared.keyid ?? null,
        present: true,
      }
    } else if (hasFile(defaults[arm])) {
      arms[arm] = { asc: defaults[arm], keyid: null, present: true }
    }
  }
  if (!arms.classical && !arms.pqc)
    fail(`verdict-signature-missing: ${where}: signed verdict carries no signature arm`)
  return arms
}

async function verifyVerdictEvidence(doc, where, getBytes) {
  for (const row of doc.evidence) {
    const bytes = await getBytes(row.name, { optional: false })
    const have = sha256Hex(bytes)
    if (have !== row.sha256)
      fail(
        `verdict-digest-mismatch: ${where}: evidence ${row.name} hashes to ${have}, not the declared ${row.sha256}`,
      )
  }
  for (const subject of doc.subject) {
    if (subject.kind !== 'artifact') continue
    const bytes = await getBytes(subject.ref, { optional: true })
    if (bytes === null) continue
    const have = sha256Hex(bytes)
    if (have !== subject.sha256)
      fail(
        `verdict-subject-mismatch: ${where}: subject ${subject.ref} hashes to ${have}, not the declared ${subject.sha256}`,
      )
  }
}

function isVerdictFileName(name) {
  return name === 'verdict.json' || (name.endsWith('.verdict.json') && name.length > '.verdict.json'.length)
}

function verdictRecord(doc, meta) {
  return {
    doc,
    file: meta.file,
    source: meta.source,
    url: meta.url,
    sha256: meta.sha256,
    sidecar: meta.sidecar,
    arms: meta.arms,
  }
}

async function loadLocalVerdicts(dirSpec, tag) {
  const dir = dirSpec.startsWith('file://') ? fileURLToPath(dirSpec) : dirSpec
  let entries
  try {
    entries = readdirSync(dir)
  } catch (err) {
    fail(`evidence-dir-unreadable: ${dir}: ${err.message}`)
  }
  const names = entries
    .filter((name) => isVerdictFileName(name))
    .filter((name) => {
      try {
        return statSync(join(dir, name)).isFile()
      } catch {
        return false
      }
    })
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  if (names.length === 0)
    fail(`evidence-empty: ${dir} holds no verdict.json or *.verdict.json file`)

  const records = []
  for (const name of names) {
    let bytes
    try {
      bytes = readFileSync(join(dir, name))
    } catch (err) {
      fail(`verdict-unreachable: ${dir}/${name}: ${err.message}`)
    }
    const sha = sha256Hex(bytes)
    let sidecar = 'absent'
    const sidecarPath = join(dir, `${name}.sha256`)
    if (existsSync(sidecarPath)) {
      const pinned = parseSidecar(
        readFileSync(sidecarPath, 'utf8'),
        name,
        `${dir}/${name}.sha256`,
      )
      if (pinned !== sha)
        fail(
          `verdict-digest-mismatch: ${dir}/${name}: hashes to ${sha}, not the sidecar's ${pinned}`,
        )
      sidecar = 'verified'
    }
    const where = `verdict ${name}`
    const doc = validateVerdict(parseJson(bytes.toString('utf8'), where), where)
    const getBytes = async (fileName, opts) => {
      const p = join(dir, fileName)
      if (!existsSync(p)) {
        if (opts?.optional) return null
        fail(`verdict-evidence-missing: ${where}: evidence ${fileName} is absent from ${dir}`)
      }
      return readFileSync(p)
    }
    await verifyVerdictEvidence(doc, where, getBytes)
    const arms = resolveSignatureArms(doc, name, (file) => existsSync(join(dir, file)), where)
    records.push(
      verdictRecord(doc, {
        file: name,
        source: 'local',
        url: `${CITATION_RELEASE_BASE}/${tag}/${name}`,
        sha256: sha,
        sidecar,
        arms,
      }),
    )
  }
  return records
}

async function loadRemoteVerdicts(apiUrl, releaseBase, tag) {
  let metaText
  try {
    metaText = await fetchOptionalText(apiUrl, 'release')
  } catch (err) {
    console.warn(`build-reproducibility: durable evidence listing unavailable (${err.message}); falling back to the recorded run path`)
    return null
  }
  if (metaText === null) return null
  const meta = parseJson(metaText, 'release')
  if (!isRecord(meta) || !Array.isArray(meta.assets))
    fail('release-malformed: release metadata carries no assets list')
  const assetNames = new Set(
    meta.assets
      .filter((a) => isRecord(a) && typeof a.name === 'string')
      .map((a) => a.name),
  )
  const names = [...assetNames].filter(isVerdictFileName).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  if (names.length === 0) return []

  const records = []
  for (const name of names) {
    const url = `${releaseBase}/${tag}/${name}`
    const bytes = await fetchBytes(url, `verdict ${name}`)
    const sha = sha256Hex(bytes)
    const sideText = await fetchText(`${url}.sha256`, `verdict sidecar ${name}`)
    const pinned = parseSidecar(sideText, name, `verdict sidecar ${name}.sha256`)
    if (pinned !== sha)
      fail(`verdict-digest-mismatch: ${name}: hashes to ${sha}, not the sidecar's ${pinned}`)
    const where = `verdict ${name}`
    const doc = validateVerdict(parseJson(bytes.toString('utf8'), where), where)
    const getBytes = async (fileName, opts) => {
      if (!assetNames.has(fileName)) {
        if (opts?.optional) return null
        fail(`verdict-evidence-missing: ${where}: evidence ${fileName} is not a release asset`)
      }
      return fetchBytes(`${releaseBase}/${tag}/${fileName}`, `evidence ${fileName}`)
    }
    await verifyVerdictEvidence(doc, where, getBytes)
    const arms = resolveSignatureArms(doc, name, (file) => assetNames.has(file), where)
    records.push(
      verdictRecord(doc, {
        file: name,
        source: 'release',
        url: `${CITATION_RELEASE_BASE}/${tag}/${name}`,
        sha256: sha,
        sidecar: 'verified',
        arms,
      }),
    )
  }
  return records
}

// Match one verdict to one ledger leg: kind reproducibility, the release
// line's tag in a subject row, and the leg's triplet in inputs.triplet.
function tripletAliases(leg) {
  const arches = leg.arch === 'arm64' ? ['arm64', 'aarch64'] : ['x86_64', 'amd64']
  const out = [leg.id]
  if (leg.platform === 'linux-gnu') {
    for (const a of arches) out.push(`${a}-linux-gnu`, `${a}-unknown-linux-gnu`, `${a}-linux`)
  } else if (leg.platform === 'linux-musl') {
    for (const a of arches) out.push(`${a}-linux-musl`, `${a}-alpine-linux-musl`, `${a}-unknown-linux-musl`)
  } else if (leg.platform === 'macos') {
    for (const a of arches) out.push(`${a}-macos`, `${a}-apple-darwin`, `${a}-darwin`, `darwin-${a}`)
  } else if (leg.platform === 'windows') {
    const suffix = leg.arch === 'arm64' ? 'arm64' : 'x86_64'
    out.push(
      `windows-ucrt-${suffix}`,
      `${suffix}-windows-ucrt`,
      `${suffix}-windows-ucrt64`,
      `${suffix}-windows`,
      `${suffix}-pc-windows-msvc`,
      `${suffix}-pc-windows-gnu`,
    )
  }
  return new Set(out.map((s) => s.toLowerCase()))
}

function verdictMatchesLeg(record, leg, tag) {
  const doc = record.doc
  if (doc.kind !== 'reproducibility') return false
  const aliases = tripletAliases(leg)
  const inputsTriplet = String(doc.inputs.triplet).toLowerCase()
  if (!aliases.has(inputsTriplet) && !aliases.has(inputsTriplet.replace(/-unknown-/, '-'))) return false
  const namesTag = doc.subject.some(
    (s) =>
      (s.kind === 'tag' && s.ref === tag) ||
      (s.kind === 'release' && (s.ref === tag || s.ref.endsWith(`:${tag}`))),
  )
  return namesTag
}

function selectDurableForLeg(records, leg, tag) {
  const matches = records
    .filter((r) => verdictMatchesLeg(r, leg, tag))
    .sort((a, b) => {
      if (a.doc.created_at !== b.doc.created_at)
        return a.doc.created_at < b.doc.created_at ? 1 : -1
      if (a.doc.id !== b.doc.id) return a.doc.id < b.doc.id ? 1 : -1
      return a.sha256 < b.sha256 ? 1 : -1
    })
  if (matches.length === 0) return null
  const chosen = matches[0]
  if (chosen.doc.result.status !== 'pass')
    fail(
      `verdict-failed: ${leg.id}: cited verdict ${chosen.doc.id} concluded ${chosen.doc.result.status} — the proof does not stand`,
    )
  return chosen
}

// --- Live evidence checks ---------------------------------------------------

async function checkRun(runsApiBase, run, where) {
  const url = `${runsApiBase}/${run.id}`
  const outUrl = `${RUNS_PAGE}/${run.id}`
  // Actions runs expire; an HTTP 404/410 is the expiry fact, not a
  // verification failure. The legacy run is kept as secondary metadata
  // with its claim unverified, never as the primary evidence.
  if (!url.startsWith('file://')) {
    let res
    try {
      res = await fetch(url, {
        headers: {
          'user-agent': 'tebako-org-reproducibility',
          ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
        },
      })
    } catch (err) {
      fail(`run-unreachable: ${url}: ${err.message}`)
    }
    if (res.status === 404 || res.status === 410) {
      console.warn(
        `build-reproducibility: run ${run.id} (${where}) is no longer retained (HTTP ${res.status}) — kept as unverified secondary metadata`,
      )
      return {
        id: run.id,
        url: outUrl,
        sha: run.sha,
        conclusion: 'expired',
        verified: false,
      }
    }
    if (!res.ok) fail(`run-unreachable: ${url}: HTTP ${res.status}`)
    const body = parseJson(await res.text(), 'run')
    return checkRunBody(run, body, where, outUrl)
  }
  const text = await fetchText(url, 'run')
  return checkRunBody(run, parseJson(text, 'run'), where, outUrl)
}

function checkRunBody(run, body, where, outUrl) {
  if (body.status !== 'completed')
    fail(`run-check: ${where}: run ${run.id} is ${JSON.stringify(body.status)}, not completed — the cited proof does not stand`)
  if (body.conclusion !== 'success')
    fail(`run-check: ${where}: run ${run.id} concluded ${JSON.stringify(body.conclusion)}, not success — the cited proof does not stand`)
  if (typeof body.head_sha !== 'string' || !body.head_sha.startsWith(run.sha))
    fail(`run-check: ${where}: run ${run.id} ran on ${JSON.stringify(body.head_sha)}, which does not start with the recorded ${run.sha} — the ledger names the wrong commit`)
  return { id: run.id, url: outUrl, sha: body.head_sha, conclusion: body.conclusion, verified: true }
}

async function checkPublishedAnchor(releaseBase, leg) {
  const exe = leg.digests.find((d) => d.label === 'exe')
  if (!exe) fail(`ledger-malformed: ${leg.id} anchors the published exe but cites no exe digest`)
  const text = await fetchText(`${releaseBase}/${RELEASE_LINE.tag}/${leg.published_exe_anchor}`, 'sidecar')
  const have = text.trim().split(/\s+/)[0]
  if (have !== exe.value)
    fail(`published-anchor: ${leg.id}: the published ${leg.published_exe_anchor} reads ${have}, not the ledger's ${exe.value} — the "equals the published exe" claim no longer holds`)
}

// --- Assembly ----------------------------------------------------------------

function stable(data) {
  return JSON.stringify(data, null, 2) + '\n'
}

function primaryForLegacy(leg) {
  if (leg.published_exe_anchor) {
    return {
      kind: 'release-asset',
      label: leg.published_exe_anchor,
      url: `${CITATION_RELEASE_BASE}/${RELEASE_LINE.tag}/${leg.published_exe_anchor}`,
      sha256: leg.digests.find((d) => d.label === 'exe')?.value ?? null,
    }
  }
  return {
    kind: 'release',
    label: `${RELEASE_LINE.tag} release record`,
    url: `https://github.com/${REPO}/releases/tag/${RELEASE_LINE.tag}`,
    sha256: null,
  }
}

function evidenceForLeg(leg, durable) {
  if (durable) {
    const d = durable.doc
    return {
      name: leg.evidence?.name ?? d.id,
      kind: 'verdict',
      primary: {
        kind: 'verdict',
        id: d.id,
        url: durable.url,
        sha256: durable.sha256,
        sidecar: durable.sidecar,
        source: durable.source,
        signed: d.signature.signed,
        result: d.result.status,
        created_at: d.created_at,
        signature: durable.arms,
        checks: d.result.checks,
        evidence: d.evidence,
        inputs: d.inputs,
        subject: d.subject,
      },
      runs: [],
    }
  }
  if (!leg.evidence) return null
  return {
    name: leg.evidence.name,
    kind: 'release',
    primary: primaryForLegacy(leg),
    // Retained as secondary metadata only: the page renders the release
    // record above, never a run URL, as the primary citation.
    runs: leg.evidence.runs,
  }
}

async function main() {
  const check = process.argv.includes('--check')
  const docUrl = process.env.REPRO_DOC_URL ?? DEFAULT_DOC_URL
  const workflowUrl = process.env.REPRO_WORKFLOW_URL ?? DEFAULT_WORKFLOW_URL
  const runsApiBase = process.env.REPRO_RUNS_API_BASE ?? DEFAULT_RUNS_API_BASE
  const releaseBase = process.env.REPRO_RELEASE_BASE ?? DEFAULT_RELEASE_BASE
  const releaseApiUrl = process.env.REPRO_RELEASE_API_URL ?? DEFAULT_RELEASE_API_URL
  const evidenceDir = process.env.REPRO_EVIDENCE_DIR || null

  const legs = validateLedger(
    LEGS.map((l) => ({
      ...l,
      evidence: l.evidence
        ? { ...l.evidence, runs: l.evidence.runs.map((r) => ({ ...r })) }
        : null,
    })),
  )

  checkDocAnchor(legs, parseDocTable(await fetchText(docUrl, 'doc')))
  checkWorkflowAnchor(await fetchText(workflowUrl, 'workflow'))

  let verdicts = []
  if (evidenceDir !== null) {
    verdicts = await loadLocalVerdicts(evidenceDir, RELEASE_LINE.tag)
  } else {
    const remote = await loadRemoteVerdicts(releaseApiUrl, releaseBase, RELEASE_LINE.tag)
    if (remote !== null) verdicts = remote
  }

  const durableByLeg = new Map()
  for (const leg of legs) {
    if (leg.status !== 'proven') continue
    const durable = selectDurableForLeg(verdicts, leg, RELEASE_LINE.tag)
    if (durable) durableByLeg.set(leg.id, durable)
  }

  for (const leg of legs) {
    if (durableByLeg.has(leg.id)) {
      if (leg.published_exe_anchor) await checkPublishedAnchor(releaseBase, leg)
      continue
    }
    if (leg.evidence) {
      if (leg.evidence.runs.length < 2)
        fail(
          `ledger-malformed: ${leg.id} is proven but carries no durable verdict and fewer than two recorded runs`,
        )
      leg.evidence.runs = await Promise.all(
        leg.evidence.runs.map((r) => checkRun(runsApiBase, r, leg.id)),
      )
    }
    if (leg.published_exe_anchor) await checkPublishedAnchor(releaseBase, leg)
  }

  const outLegs = legs.map((leg) => ({
    id: leg.id,
    label: leg.label,
    platform: leg.platform,
    arch: leg.arch,
    exe_scope: leg.exe_scope,
    status: leg.status,
    claim: leg.claim,
    digests: leg.digests,
    evidence: evidenceForLeg(leg, durableByLeg.get(leg.id)),
    note: leg.note,
    verify: {
      tag: RELEASE_LINE.tag,
      ruby_version: RELEASE_LINE.ruby_version,
      command:
        `gh workflow run reproduce.yml --repo ${REPO} ` +
        `-f tag=${RELEASE_LINE.tag} -f ruby_version=${RELEASE_LINE.ruby_version} ` +
        `-f platform=${leg.platform} -f arch=${leg.arch}`,
    },
  }))

  const durableCited = outLegs.filter((l) => l.evidence?.kind === 'verdict').length
  const legacyCited = outLegs.filter((l) => l.evidence?.kind === 'release').length
  const evidenceMode =
    durableCited > 0 ? (legacyCited > 0 ? 'mixed' : 'durable') : 'legacy'

  const data = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    source: {
      doc: DOC_PAGE,
      workflow: WORKFLOW_PAGE,
      runs: RUNS_PAGE,
      release: {
        tag: RELEASE_LINE.tag,
        url: `https://github.com/${REPO}/releases/tag/${RELEASE_LINE.tag}`,
        ruby_version: RELEASE_LINE.ruby_version,
      },
      evidence: {
        mode: evidenceMode,
        verdicts_cited: durableCited,
        verdicts_loaded: verdicts.length,
        directory: evidenceDir ? 'local' : null,
      },
    },
    counts: {
      proven: outLegs.filter((l) => l.status === 'proven').length,
      pending: outLegs.filter((l) => l.status === 'pending').length,
      durable: durableCited,
    },
    legs: outLegs,
  }

  if (check) {
    let committed
    try {
      committed = JSON.parse(readFileSync(OUT, 'utf8'))
    } catch (err) {
      fail(`reproducibility-drift: cannot read the committed file (${err.message}) — run tools/build-reproducibility.mjs`)
    }
    const mask = (d) => ({ ...d, generated_at: null })
    if (stable(mask(committed)) !== stable(mask(data)))
      fail('reproducibility-drift: committed reproducibility.json is stale — run tools/build-reproducibility.mjs')
    console.log(`build-reproducibility: in sync (${outLegs.length} legs)`)
    return
  }

  const tmp = `${OUT}.tmp`
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(tmp, stable(data))
  renameSync(tmp, OUT)
  const legacyRuns = outLegs
    .filter((l) => l.evidence?.kind === 'release')
    .flatMap((l) => l.evidence.runs)
  const verifiedRuns = legacyRuns.filter((r) => r.verified !== false).length
  const expiredRuns = legacyRuns.length - verifiedRuns
  console.log(
    `build-reproducibility: wrote ${OUT} — ${outLegs.length} legs ` +
      `(${data.counts.proven} proven, ${data.counts.pending} pending), ` +
      `${durableCited} durable verdict citation(s), ` +
      `${verifiedRuns} legacy run(s) verified live` +
      (expiredRuns > 0 ? `, ${expiredRuns} expired run(s) kept secondary` : ''),
  )
}

main().catch((err) => {
  console.error(`build-reproducibility: ${err instanceof ReproError ? err.message : `unexpected: ${err.stack}`}`)
  process.exit(1)
})
