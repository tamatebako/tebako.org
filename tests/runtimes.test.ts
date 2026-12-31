import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { RUNTIMES_DATA } from '../src/lib/runtimes'
import {
  RUNTIME_META,
  RUNTIME_ORDER,
  RUNTIMES_GUIDES,
  TRIPLET_AXIS_LABELS,
} from '../src/config/runtimes'

const ROOT = resolve(__dirname, '..')
const GENERATOR = join(ROOT, 'tools', 'build-runtimes.mjs')
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'runtimes')
const VOCABULARY = ['zjit', 'yjit', 'jit', 'free_threaded', 'musl', 'sdk', 'windows_signed']

// Same rule as tests/docs-registry.test.ts: an internal href resolves when
// a page file or an AsciiDoc collection entry exists for it.
function pageExists(href: string): boolean {
  if (!href.startsWith('/') || !href.endsWith('/')) return false
  const trimmed = href.slice(1, -1)
  const candidates = trimmed
    ? [
        join(ROOT, 'src/pages', `${trimmed}.astro`),
        join(ROOT, 'src/pages', trimmed, 'index.astro'),
        join(ROOT, '_docs', `${trimmed.replace(/^docs\//, '')}.adoc`),
      ]
    : [join(ROOT, 'src/pages', 'index.astro')]
  return candidates.some((c) => existsSync(c))
}

describe('runtime matrix data (src/data/runtimes.json)', () => {
  const data = RUNTIMES_DATA

  it('carries the schema, the platform axis, and the families', () => {
    expect(data.schema_version).toBe(1)
    expect(data.families.length).toBeGreaterThan(0)
    expect(data.triplets.length).toBeGreaterThan(0)
  })

  it('counts agree with the families it carries', () => {
    const rows = data.families.flatMap((f) => f.rows)
    const cells = rows.flatMap((r) => Object.values(r.cells))
    const present = cells.filter((c) => c.present)
    expect(data.counts.families).toBe(data.families.length)
    expect(data.counts.rows).toBe(rows.length)
    expect(data.counts.cells_total).toBe(rows.length * data.triplets.length)
    expect(data.counts.cells_published).toBe(present.length)
    expect(data.counts.capability_tagged_cells).toBe(
      present.filter((c) => (c.capabilities ?? []).length > 0).length,
    )
  })

  it('every row covers exactly the platform axis', () => {
    for (const family of data.families) {
      for (const row of family.rows) {
        expect(Object.keys(row.cells).sort(), `${family.payload} ${row.line}`).toEqual(
          [...data.triplets].sort(),
        )
      }
    }
  })

  it('every published cell carries a release link and a digest anchor', () => {
    for (const family of data.families) {
      for (const row of family.rows) {
        for (const [triplet, cell] of Object.entries(row.cells)) {
          if (!cell.present) continue
          expect(cell.version, `${family.payload} ${row.line} ${triplet}`).toMatch(/\d/)
          expect(cell.release_url, `${family.payload} ${row.line} ${triplet}`).toMatch(
            /^https:\/\/github\.com\//,
          )
          expect(cell.artifact_sha256, `${family.payload} ${row.line} ${triplet}`).toMatch(
            /^[0-9a-f]{64}$/,
          )
        }
      }
    }
  })

  it('capability tokens stay inside the fixed vocabulary and the counts match', () => {
    const tally = Object.fromEntries(VOCABULARY.map((t) => [t, 0]))
    for (const family of data.families) {
      for (const row of family.rows) {
        for (const cell of Object.values(row.cells)) {
          for (const token of cell.capabilities ?? []) {
            expect(VOCABULARY, `${family.payload} ${row.line}`).toContain(token)
            tally[token] += 1
          }
        }
      }
    }
    for (const token of VOCABULARY) {
      expect(data.counts.capabilities[token] ?? 0, token).toBe(tally[token])
    }
  })

  it('every triplet in the axis has a display label', () => {
    for (const t of data.triplets) {
      expect(TRIPLET_AXIS_LABELS[t], t).toBeTruthy()
    }
  })
})

describe('runtime presentation config (src/config/runtimes.ts)', () => {
  const data = RUNTIMES_DATA
  const families = new Map(data.families.map((f) => [f.payload, f]))

  it('every configured runtime is published in the data', () => {
    const missing = RUNTIME_ORDER.filter((p) => !families.has(p))
    expect(missing).toEqual([])
  })

  it('the install command names the engine or the payload', () => {
    for (const [payload, meta] of Object.entries(RUNTIME_META)) {
      const family = families.get(payload)
      expect(family, payload).toBeTruthy()
      expect(meta.install.startsWith('tebako install '), payload).toBe(true)
      const token = meta.install.slice('tebako install '.length)
      expect([family!.engine, family!.payload], `${payload}: ${token}`).toContain(token)
      if (meta.probe) {
        expect(meta.probe.startsWith('tebako run '), payload).toBe(true)
      }
    }
  })

  it('every link in the config resolves to a page', () => {
    const bad: string[] = []
    const links = [
      ...Object.values(RUNTIME_META).flatMap((m) => m.links),
      ...RUNTIMES_GUIDES,
    ]
    for (const l of links) {
      if (l.href.startsWith('http')) continue
      if (!pageExists(l.href)) bad.push(`${l.label} -> ${l.href}`)
    }
    expect(bad).toEqual([])
  })
})

describe('build-runtimes.mjs (fixture registry)', () => {
  let scratch: string

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'tebako-runtimes-'))
  })

  afterEach(() => {
    rmSync(scratch, { recursive: true, force: true })
  })

  function run(env: NodeJS.ProcessEnv) {
    return spawnSync(process.execPath, [GENERATOR], {
      cwd: ROOT,
      env: { ...process.env, RUNTIMES_CARDS: '0', ...env },
      encoding: 'utf8',
    })
  }

  it('derives the newest line per flavor and fills a cell from the line that publishes it', () => {
    const out = join(scratch, 'runtimes.json')
    const res = run({
      RUNTIMES_REGISTRY_URL: `file://${join(FIXTURE, 'registry.yaml')}`,
      RUNTIMES_OUT: out,
    })
    expect(res.status, res.stderr).toBe(0)
    const doc = JSON.parse(readFileSync(out, 'utf8'))
    expect(doc.families.map((f: { payload: string }) => f.payload)).toEqual(['python', 'ruby'])
    const python = doc.families[0]
    expect(python.rows.map((r: { line: string }) => r.line)).toEqual(['3.15.3', '3.14.7-ft'])
    const plain = python.rows[0]
    expect(plain.cells['x86_64-linux-gnu'].version).toBe('3.15.3-0.3.1')
    expect(plain.cells['aarch64-macos'].version).toBe('3.14.7-0.3.0')
    expect(plain.cells['x86_64-windows-ucrt'].present).toBe(false)
    expect(doc.counts.families).toBe(2)
    expect(doc.counts.rows).toBe(3)
    expect(doc.counts.cells_published).toBe(5)
    expect(doc.triplets).toEqual([
      'aarch64-macos',
      'x86_64-macos',
      'x86_64-linux-gnu',
      'aarch64-linux-gnu',
      'x86_64-linux-musl',
      'aarch64-linux-musl',
      'x86_64-windows-ucrt',
      'aarch64-windows-ucrt',
    ])
  })

  it('fails closed and writes nothing on a malformed or missing registry', () => {
    const bad = join(scratch, 'bad.yaml')
    writeFileSync(bad, 'payloads: "not a list"\n')
    const malformed = run({
      RUNTIMES_REGISTRY_URL: `file://${bad}`,
      RUNTIMES_OUT: join(scratch, 'malformed.json'),
    })
    expect(malformed.status).toBe(1)
    expect(malformed.stderr).toContain('registry-malformed')
    expect(existsSync(join(scratch, 'malformed.json'))).toBe(false)

    const missing = run({
      RUNTIMES_REGISTRY_URL: `file://${join(FIXTURE, 'does-not-exist.yaml')}`,
      RUNTIMES_OUT: join(scratch, 'missing.json'),
    })
    expect(missing.status).toBe(1)
    expect(missing.stderr).toContain('registry-unreachable')
    expect(existsSync(join(scratch, 'missing.json'))).toBe(false)
  })
})
