// Typed access to the generated competitive benchmark data
// (src/data/competitive.json, written by tools/build-competitive.mjs)
// plus the presentation helpers the /compare/ page and its test share.

import raw from '../data/competitive.json'

export interface SuiteFamily {
  id: string
  description: string
  fixture: string | null
  entry: string | null
}

export interface PostureField {
  value: string | null
  note: string | null
}

export interface MechanismPosture {
  filesystem_policy: PostureField
  resource_caps: PostureField
  signature_provenance: PostureField
}

export interface SuiteMechanism {
  id: string
  label: string
  pin: string | null
  families: string[]
  posture: MechanismPosture
}

export interface WinStatement {
  winner: string
  aspect: string
  detail: string
}

export interface SuiteMetric {
  key: string
  definition: string
}

export interface SuiteBlock {
  name: string | null
  source_url: string
  methodology_version: number | null
  iterations: number | null
  timeout_s: number | null
  build_timeout_s: number | null
  metrics: SuiteMetric[]
  families: SuiteFamily[]
  mechanisms: SuiteMechanism[]
  honest_wins: WinStatement[]
  tebako_wins: WinStatement[]
}

export interface VerdictRow {
  id: string
  mechanism: string
  family: string | null
  status: string | null
  present: boolean
  reason: string | null
  versions: Record<string, unknown>
  posture: {
    offline_run?: { status?: string; detail?: string }
    [k: string]: unknown
  }
  measurements: {
    build_time_s?: number | null
    cold_start_ms?: number | null
    warm_start_ms?: number | null
    peak_rss_bytes?: number | null
    cpu_time_s?: number | null
    size?: { packed_bytes?: number | null; uncompressed_bytes?: number | null; notes?: string[] }
    [k: string]: unknown
  } | null
  rerun: string | null
}

export interface VerdictBlock {
  id: string
  created_at: string
  status: string | null
  runner: string | null
  triplet: string | null
  tebako_version: string | null
  source_commit: string | null
  methodology_sha256: string
  artifact: { url: string; source_url: string; sidecar_url: string; sha256: string }
  report_url: string | null
  report_sidecar_url: string | null
  signed: boolean
  arms: { classical: string | null; pqc: string | null }
  rows: VerdictRow[]
  honest_wins: WinStatement[]
  tebako_wins: WinStatement[]
}

export interface CompetitiveData {
  schema_version: number
  generated_at: string
  state: 'verdict' | 'no-verdict'
  source: {
    suite: { url: string; blob: string; methodology: string; run: string }
    verdict: { url: string; sidecar_url: string; tree: string }
  }
  suite: SuiteBlock
  verdict: VerdictBlock | null
}

export const COMPETITIVE = raw as unknown as CompetitiveData

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return '—'
  if (bytes < 1024) return `${bytes} B`
  const units = ['KiB', 'MiB', 'GiB']
  let value = bytes
  let unit = 'B'
  for (const u of units) {
    if (value < 1024) break
    value /= 1024
    unit = u
  }
  return `${value >= 100 ? Math.round(value) : Math.round(value * 10) / 10} ${unit}`
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${Math.round(ms / 100) / 10} s`
}

export function formatSeconds(s: number | null | undefined): string {
  if (s === null || s === undefined || !Number.isFinite(s)) return '—'
  return `${Math.round(s * 100) / 100} s`
}
