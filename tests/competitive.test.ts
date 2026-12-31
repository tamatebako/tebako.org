import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { COMPETITIVE, formatBytes, formatMs, formatSeconds } from '../src/lib/competitive'

const ROOT = resolve(__dirname, '..')
const GENERATOR = join(ROOT, 'tools', 'build-competitive.mjs')
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'competitive')
const fileUrl = (p: string) => `file://${p}`

describe('competitive data (src/data/competitive.json)', () => {
  const data = COMPETITIVE

  it('declares one of the two explicit states', () => {
    expect(['verdict', 'no-verdict']).toContain(data.state)
    expect(Boolean(data.verdict)).toBe(data.state === 'verdict')
  })

  it('carries the suite facts the page renders without a verdict', () => {
    expect(data.suite.mechanisms.length).toBeGreaterThan(0)
    expect(data.suite.families.length).toBeGreaterThan(0)
    expect(data.suite.honest_wins.length).toBeGreaterThan(0)
    for (const m of data.suite.mechanisms) {
      expect(m.label.length, m.id).toBeGreaterThan(0)
      expect(m.posture.filesystem_policy, m.id).toBeTruthy()
      expect(m.posture.resource_caps, m.id).toBeTruthy()
      expect(m.posture.signature_provenance, m.id).toBeTruthy()
    }
  })

  it('names the suite and the verdict feed the page cites', () => {
    expect(data.source.suite.url).toMatch(/competitive\.yaml$/)
    expect(data.source.suite.methodology).toMatch(/competitive-benchmark\.md$/)
    expect(data.source.verdict.url).toContain('competitive/latest/competitive-verdict.json')
  })

  it('every verdict number cites its artifact URL and digest', () => {
    if (data.state !== 'verdict' || !data.verdict) return
    expect(data.verdict.artifact.url).toMatch(/^https:\/\//)
    expect(data.verdict.artifact.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(data.verdict.methodology_sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(data.verdict.rows.length).toBeGreaterThan(0)
  })
})

describe('competitive presentation helpers', () => {
  it('formats sizes, milliseconds, and seconds with a dash for null', () => {
    expect(formatBytes(null)).toBe('—')
    expect(formatBytes(204800)).toBe('200 KiB')
    expect(formatMs(120)).toBe('120 ms')
    expect(formatMs(2500)).toBe('2.5 s')
    expect(formatSeconds(1.5)).toBe('1.5 s')
    expect(formatSeconds(null)).toBe('—')
  })
})

describe('build-competitive.mjs (fixtures)', () => {
  let scratch: string

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'tebako-competitive-'))
  })

  afterEach(() => {
    rmSync(scratch, { recursive: true, force: true })
  })

  function run(env: NodeJS.ProcessEnv) {
    return spawnSync(process.execPath, [GENERATOR], {
      cwd: ROOT,
      env: {
        ...process.env,
        COMPETITIVE_SUITE_URL: fileUrl(join(FIXTURE, 'suite.yaml')),
        ...env,
      },
      encoding: 'utf8',
    })
  }

  it('renders the no-verdict state when the verdict feed answers 404 (absent file)', () => {
    const out = join(scratch, 'competitive.json')
    const res = run({
      COMPETITIVE_VERDICT_URL: fileUrl(join(FIXTURE, 'no-verdict-here.json')),
      COMPETITIVE_OUT: out,
    })
    expect(res.status, res.stderr).toBe(0)
    const doc = JSON.parse(readFileSync(out, 'utf8'))
    expect(doc.state).toBe('no-verdict')
    expect(doc.verdict).toBeNull()
    expect(doc.suite.mechanisms.map((m: { id: string }) => m.id)).toEqual(['tebako', 'pyinstaller'])
    expect(doc.suite.honest_wins.length).toBe(2)
  })

  it('carries the verdict, its citation URL, and the digest its sidecar anchors', () => {
    const out = join(scratch, 'competitive.json')
    const verdict = join(FIXTURE, 'competitive-verdict.json')
    const res = run({
      COMPETITIVE_VERDICT_URL: fileUrl(verdict),
      COMPETITIVE_OUT: out,
    })
    expect(res.status, res.stderr).toBe(0)
    const doc = JSON.parse(readFileSync(out, 'utf8'))
    expect(doc.state).toBe('verdict')
    expect(doc.verdict.id).toBe('competitive-bench-20261231T000000Z-01234567')
    expect(doc.verdict.signed).toBe(true)
    expect(doc.verdict.artifact.sha256).toBe(
      createHash('sha256').update(readFileSync(verdict)).digest('hex'),
    )
    expect(doc.verdict.artifact.url).toBe(
      'https://raw.githubusercontent.com/tamatebako/tebako/bench-history/competitive/latest/competitive-verdict.json',
    )
    expect(doc.verdict.rows.length).toBe(2)
    const ok = doc.verdict.rows.find((r: { id: string }) => r.id === 'tebako-python')
    expect(ok.measurements.build_time_s).toBe(1.5)
    expect(ok.posture.offline_run.status).toBe('pass')
    const absent = doc.verdict.rows.find((r: { id: string }) => r.id === 'pyinstaller-python')
    expect(absent.status).toBe('unavailable')
    expect(absent.reason).toContain('competitor-absent')
  })

  it('fails closed on a verdict whose sidecar digest does not match its bytes', () => {
    const dir = join(scratch, 'tampered')
    mkdirSync(dir, { recursive: true })
    copyFileSync(join(FIXTURE, 'competitive-verdict.json'), join(dir, 'competitive-verdict.json'))
    writeFileSync(
      join(dir, 'competitive-verdict.json.sha256'),
      `${'0'.repeat(64)}  competitive-verdict.json\n`,
    )
    const out = join(scratch, 'competitive.json')
    const res = run({
      COMPETITIVE_VERDICT_URL: fileUrl(join(dir, 'competitive-verdict.json')),
      COMPETITIVE_OUT: out,
    })
    expect(res.status).toBe(1)
    expect(res.stderr).toContain('verdict-tampered')
    expect(existsSync(out)).toBe(false)
  })

  it('fails closed on a verdict that is not a competitive verdict', () => {
    const dir = join(scratch, 'malformed')
    mkdirSync(dir, { recursive: true })
    const body = JSON.stringify({ schema_version: 1, kind: 'benchmark' })
    writeFileSync(join(dir, 'competitive-verdict.json'), body)
    writeFileSync(
      join(dir, 'competitive-verdict.json.sha256'),
      `${createHash('sha256').update(body).digest('hex')}  competitive-verdict.json\n`,
    )
    const out = join(scratch, 'competitive.json')
    const res = run({
      COMPETITIVE_VERDICT_URL: fileUrl(join(dir, 'competitive-verdict.json')),
      COMPETITIVE_OUT: out,
    })
    expect(res.status).toBe(1)
    expect(res.stderr).toContain('verdict-malformed')
    expect(existsSync(out)).toBe(false)
  })
})
