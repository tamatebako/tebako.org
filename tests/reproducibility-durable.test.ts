import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '..')
const GENERATOR = join(ROOT, 'tools', 'build-reproducibility.mjs')
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'reproducibility-durable')

const fileUrl = (p: string) => `file://${p}`
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

let scratch: string

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'tebako-repro-durable-'))
})

afterEach(() => {
  rmSync(scratch, { recursive: true, force: true })
})

function copyDir(src: string, dest: string) {
  cpSync(src, dest, { recursive: true })
}

function baseEnv(out: string, overrides: Record<string, string> = {}) {
  const inherited = { ...process.env }
  delete inherited.REPRO_EVIDENCE_DIR
  return {
    ...inherited,
    REPRO_DOC_URL: fileUrl(join(FIXTURE, 'reproducible.md')),
    REPRO_WORKFLOW_URL: fileUrl(join(FIXTURE, 'reproduce.yml')),
    REPRO_RUNS_API_BASE: fileUrl(join(FIXTURE, 'runs')),
    REPRO_RELEASE_BASE: fileUrl(join(FIXTURE, 'release')),
    REPRO_RELEASE_API_URL: fileUrl(join(FIXTURE, 'release-metadata.json')),
    REPRO_OUT: out,
    ...overrides,
  }
}

function runGenerator(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [GENERATOR], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
  })
}

// A runs directory holding only the legacy proven legs (macos-arm64 and
// windows-ucrt64). The linux leg is durably cited in these tests, so any
// attempt to read its Actions run would fail the generator.
function legacyRunsOnly() {
  const dir = join(scratch, 'legacy-runs')
  mkdirSync(dir, { recursive: true })
  for (const id of ['45138271519', '45138277368', '45138283413', '45138288574']) {
    writeFileSync(join(dir, id), readFileSync(join(FIXTURE, 'runs', id)))
  }
  return dir
}

describe('build-reproducibility durable verdict mode (local evidence directory)', () => {
  it('cites signed verdicts as primary evidence and does not touch the Actions API for covered legs', () => {
    const out = join(scratch, 'out.json')
    const runs = legacyRunsOnly()
    const res = runGenerator(
      baseEnv(out, {
        REPRO_EVIDENCE_DIR: join(FIXTURE, 'evidence'),
        REPRO_RUNS_API_BASE: fileUrl(runs),
      }),
    )
    expect(res.status, res.stderr).toBe(0)
    const data = JSON.parse(readFileSync(out, 'utf8'))
    expect(data.source.evidence.mode).toBe('mixed')
    expect(data.source.evidence.verdicts_cited).toBe(2)
    expect(data.counts.durable).toBe(2)

    const linux = data.legs.find((l: { id: string }) => l.id === 'linux-gnu-x86_64')
    expect(linux.evidence.kind).toBe('verdict')
    expect(linux.evidence.runs).toEqual([])
    const primary = linux.evidence.primary
    expect(primary.kind).toBe('verdict')
    expect(primary.url).toBe(
      'https://github.com/tamatebako/tebako-runtime-ruby/releases/download/v0.17.15/repro-linux-gnu-x86_64.verdict.json',
    )
    expect(primary.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(primary.sidecar).toBe('verified')
    expect(primary.signed).toBe(true)
    expect(primary.result).toBe('pass')
    expect(primary.signature.classical.present).toBe(true)
    expect(primary.signature.pqc.present).toBe(true)
    expect(primary.checks[0].status).toBe('pass')
    expect(primary.evidence[0].name).toBe('repro-linux-gnu-x86_64.log')

    const macos = data.legs.find((l: { id: string }) => l.id === 'macos-arm64')
    expect(macos.evidence.kind).toBe('verdict')
    expect(macos.evidence.primary.sidecar).toBe('absent')

    const windows = data.legs.find((l: { id: string }) => l.id === 'windows-ucrt64')
    expect(windows.evidence.kind).toBe('release')
    expect(windows.evidence.primary.kind).toBe('release')
    expect(windows.evidence.primary.url).not.toContain('/actions/runs/')
    // Run URLs stay secondary metadata only.
    expect(windows.evidence.runs).toHaveLength(2)

    for (const leg of data.legs) {
      if (!leg.evidence) continue
      expect(leg.evidence.primary.kind).not.toBe('run')
      expect(leg.evidence.primary.url).not.toContain('/actions/runs/')
    }
  })

  it('fails closed on a tampered evidence file and leaves the output untouched', () => {
    const evidence = join(scratch, 'evidence')
    copyDir(join(FIXTURE, 'evidence'), evidence)
    writeFileSync(join(evidence, 'repro-linux-gnu-x86_64.log'), 'tampered bytes\n')
    const out = join(scratch, 'out.json')
    const res = runGenerator(
      baseEnv(out, {
        REPRO_EVIDENCE_DIR: evidence,
        REPRO_RUNS_API_BASE: fileUrl(legacyRunsOnly()),
      }),
    )
    expect(res.status).toBe(1)
    expect(res.stderr).toContain('verdict-digest-mismatch')
    expect(existsSync(out)).toBe(false)
  })

  it('fails closed on a malformed verdict shape', () => {
    const evidence = join(scratch, 'evidence')
    copyDir(join(FIXTURE, 'evidence'), evidence)
    const verdictPath = join(evidence, 'repro-macos-arm64.verdict.json')
    const doc = JSON.parse(readFileSync(verdictPath, 'utf8'))
    doc.schema_version = 2
    writeFileSync(verdictPath, JSON.stringify(doc))
    const out = join(scratch, 'out.json')
    const res = runGenerator(
      baseEnv(out, {
        REPRO_EVIDENCE_DIR: evidence,
        REPRO_RUNS_API_BASE: fileUrl(legacyRunsOnly()),
      }),
    )
    expect(res.status).toBe(1)
    expect(res.stderr).toContain('verdict-malformed')
    expect(existsSync(out)).toBe(false)
  })

  it('refuses an unsigned cited verdict', () => {
    const evidence = join(scratch, 'evidence')
    copyDir(join(FIXTURE, 'evidence'), evidence)
    const verdictPath = join(evidence, 'repro-macos-arm64.verdict.json')
    const doc = JSON.parse(readFileSync(verdictPath, 'utf8'))
    doc.signature = { signed: false }
    writeFileSync(verdictPath, JSON.stringify(doc))
    const out = join(scratch, 'out.json')
    const res = runGenerator(
      baseEnv(out, {
        REPRO_EVIDENCE_DIR: evidence,
        REPRO_RUNS_API_BASE: fileUrl(legacyRunsOnly()),
      }),
    )
    expect(res.status).toBe(1)
    expect(res.stderr).toContain('verdict-unsigned')
  })
})

describe('build-reproducibility durable verdict mode (release assets)', () => {
  it('discovers verdict assets from the release listing and validates their sidecars', () => {
    const releaseRoot = join(scratch, 'release')
    const tagDir = join(releaseRoot, 'v0.17.15')
    mkdirSync(tagDir, { recursive: true })
    copyDir(join(FIXTURE, 'evidence'), tagDir)
    // Remote verdict assets require a per-asset .sha256 sidecar.
    const macosName = 'repro-macos-arm64.verdict.json'
    const macosText = readFileSync(join(tagDir, macosName), 'utf8')
    writeFileSync(join(tagDir, `${macosName}.sha256`), `${sha256(macosText)}  ${macosName}\n`)
    // The published exe anchor sidecar for the linux leg.
    cpSync(
      join(FIXTURE, 'release', 'v0.17.15', 'tebako-runtime-0.17.15-ruby-4.0.9-linux-gnu-x86_64.sha256'),
      join(tagDir, 'tebako-runtime-0.17.15-ruby-4.0.9-linux-gnu-x86_64.sha256'),
    )
    const assets = [
      'repro-linux-gnu-x86_64.verdict.json',
      'repro-linux-gnu-x86_64.verdict.json.sha256',
      'repro-linux-gnu-x86_64.verdict.json.asc',
      'repro-linux-gnu-x86_64.verdict.json.pqc.asc',
      'repro-linux-gnu-x86_64.log',
      'repro-macos-arm64.verdict.json',
      'repro-macos-arm64.verdict.json.sha256',
      'repro-macos-arm64.verdict.json.asc',
      'repro-macos-arm64.verdict.json.pqc.asc',
      'repro-macos-arm64.log',
      'tebako-runtime-0.17.15-ruby-4.0.9-linux-gnu-x86_64.sha256',
    ].map((name) => ({ name }))
    const metadata = join(scratch, 'release-metadata.json')
    writeFileSync(metadata, JSON.stringify({ tag_name: 'v0.17.15', assets }))

    const out = join(scratch, 'out.json')
    const res = runGenerator(
      baseEnv(out, {
        REPRO_RELEASE_API_URL: fileUrl(metadata),
        REPRO_RELEASE_BASE: fileUrl(releaseRoot),
        REPRO_RUNS_API_BASE: fileUrl(legacyRunsOnly()),
      }),
    )
    expect(res.status, res.stderr).toBe(0)
    const data = JSON.parse(readFileSync(out, 'utf8'))
    expect(data.source.evidence.mode).toBe('mixed')
    expect(data.source.evidence.verdicts_cited).toBe(2)
    const linux = data.legs.find((l: { id: string }) => l.id === 'linux-gnu-x86_64')
    expect(linux.evidence.primary.kind).toBe('verdict')
    expect(linux.evidence.primary.source).toBe('release')
    expect(linux.evidence.primary.sidecar).toBe('verified')
  })
})

describe('build-reproducibility legacy fallback', () => {
  it('keeps the recorded-run input path while never citing a run URL as primary', () => {
    const out = join(scratch, 'out.json')
    const res = runGenerator(baseEnv(out))
    expect(res.status, res.stderr).toBe(0)
    const data = JSON.parse(readFileSync(out, 'utf8'))
    expect(data.source.evidence.mode).toBe('legacy')
    expect(data.source.evidence.verdicts_cited).toBe(0)
    const proven = data.legs.filter((l: { status: string }) => l.status === 'proven')
    expect(proven).toHaveLength(3)
    for (const leg of proven) {
      expect(leg.evidence.kind).toBe('release')
      expect(leg.evidence.primary.kind).toMatch(/^release(-asset)?$/)
      expect(leg.evidence.primary.url).not.toContain('/actions/runs/')
      expect(leg.evidence.runs.length).toBeGreaterThanOrEqual(2)
      for (const r of leg.evidence.runs) {
        expect(r.url).toBe(`${data.source.runs}/${r.id}`)
      }
    }
    const linux = proven.find((l: { id: string }) => l.id === 'linux-gnu-x86_64')
    expect(linux.evidence.primary.kind).toBe('release-asset')
    expect(linux.evidence.primary.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
})
