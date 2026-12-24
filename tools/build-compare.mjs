// build-compare.mjs — regenerate src/data/compare.json from the pydata
// feedstock README's measured install section.
//
// The /compare/ page renders this checked-in file; the build never
// fetches. Fails closed: a missing section, a malformed table, or a
// short row exits non-zero and leaves the committed file untouched.
//
// Usage:
//   node tools/build-compare.mjs            # regenerate + write
//   node tools/build-compare.mjs --check    # drift gate: exit 1 if the
//                                           # committed file != fresh run
// Env:
//   COMPARE_README_URL  README override (tests, mirrors)

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src', 'data', 'compare.json')
const DEFAULT_README_URL =
  'https://raw.githubusercontent.com/tebako-packages/pydata/main/README.md'
const README_BLOB =
  'https://github.com/tebako-packages/pydata/blob/main/README.md#install-ux-measured-tebako-vs-pipvenv-vs-conda'
const HEADING = '## Install UX, measured (tebako vs pip+venv vs conda)'
const COLUMNS = ['metric', 'tebako', 'pip', 'conda']

class CompareError extends Error {}

function fail(message) {
  throw new CompareError(message)
}

async function readText(url) {
  if (url.startsWith('file://')) {
    try {
      return readFileSync(fileURLToPath(url), 'utf8')
    } catch (err) {
      fail(`readme-unreachable: ${url}: ${err.message}`)
    }
  }
  let res
  try {
    res = await fetch(url, { headers: { 'user-agent': 'tebako-org-compare' } })
  } catch (err) {
    fail(`readme-unreachable: ${url}: ${err.message}`)
  }
  if (!res.ok) fail(`readme-unreachable: ${url}: HTTP ${res.status}`)
  return res.text()
}

function sectionBody(readme) {
  const start = readme.indexOf(HEADING)
  if (start < 0) fail(`section-missing: heading "${HEADING}" not found`)
  const body = readme.slice(start + HEADING.length)
  const next = body.search(/^## /m)
  return next < 0 ? body : body.slice(0, next)
}

function normalizeProse(paragraph) {
  return paragraph
    .replace(/\s+/g, ' ')
    .replace(/`/g, '')
    .replace("THIS feedstock's", "the pydata feedstock's")
    .trim()
}

function envelope(section) {
  const block = section.split(/\n\s*\n/).find((p) => p.trim().startsWith('One host'))
  if (!block) fail('envelope-missing: the measured paragraph was not found')
  const text = normalizeProse(block)
  if (!text.includes('Measured ')) fail('envelope-malformed: no measured envelope in the paragraph')
  return text
}

function rows(section) {
  const lines = section.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('|'))
  if (lines.length < 3) fail('table-missing: the measured table was not found')
  const header = lines[0].split('|').slice(1, -1).map((c) => c.trim().toLowerCase())
  if (
    header.length !== COLUMNS.length ||
    header[0] !== 'metric' ||
    header.some((c) => c.length === 0) ||
    !header[1].startsWith('tebako')
  )
    fail(`table-header: expected metric / tebako / pip / conda columns, got ${header.join(' | ')}`)
  if (!/^\|[-\s:|]+\|$/.test(lines[1])) fail('table-separator: the markdown separator row is malformed')
  const out = []
  for (const line of lines.slice(2)) {
    const cells = line.split('|').slice(1, -1).map((c) => c.trim())
    if (cells.length !== COLUMNS.length || cells.some((c) => c.length === 0))
      fail(`table-row: malformed or short row: ${line}`)
    out.push({ metric: cells[0], tebako: cells[1], pip: cells[2], conda: cells[3] })
  }
  if (out.length === 0) fail('table-empty: no measurement rows')
  return out
}

async function build() {
  const url = process.env.COMPARE_README_URL || DEFAULT_README_URL
  const readme = await readText(url)
  const body = sectionBody(readme)
  const doc = {
    source: { repo: 'tebako-packages/pydata', readme: README_BLOB },
    envelope: envelope(body),
    rows: rows(body),
  }
  return JSON.stringify(doc, null, 2) + '\n'
}

const check = process.argv.includes('--check')
try {
  const fresh = await build()
  if (check) {
    let committed = ''
    try {
      committed = readFileSync(OUT, 'utf8')
    } catch {
      fail(`drift: ${OUT} is missing — run \`npm run compare\``)
    }
    if (committed !== fresh) fail(`drift: ${OUT} differs from the pydata README — run \`npm run compare\``)
    console.log(`compare: ${OUT} is current with the pydata README`)
  } else {
    mkdirSync(dirname(OUT), { recursive: true })
    const tmp = `${OUT}.tmp.${process.pid}`
    writeFileSync(tmp, fresh)
    renameSync(tmp, OUT)
    console.log(`compare: wrote ${OUT}`)
  }
} catch (err) {
  if (err instanceof CompareError) {
    console.error(`build-compare: ${err.message}`)
    process.exit(1)
  }
  throw err
}
