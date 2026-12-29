// Typed access to the generated reproducibility data
// (src/data/reproducibility.json, written by
// tools/build-reproducibility.mjs) plus the presentation helpers the
// reproducibility page and its test share.

import raw from '../data/reproducibility.json'

export interface ReproDigest {
  label: string
  value: string
  // complete: the value is the full 64-hex sha256; incomplete: the
  // cited prefix is all the public record carries (the page renders the
  // ellipsis either way and never invents the rest).
  complete: boolean
}

export interface ReproRun {
  id: number
  url: string
  sha: string
  conclusion: string
  // verified: the run was re-checked in the API; false marks an expired
  // run kept as secondary metadata (not evidence).
  verified?: boolean
}

export interface ReproVerdictArm {
  asc: string
  keyid: string | null
  present: boolean
}

export interface ReproVerdictSignature {
  classical: ReproVerdictArm | null
  pqc: ReproVerdictArm | null
}

export interface ReproVerdictCheck {
  name: string
  status: string
  detail: string
  digest?: string
}

export interface ReproVerdictEvidenceFile {
  name: string
  sha256: string
}

export interface ReproVerdictInputs {
  runner: string
  toolchain: string
  os: string
  triplet: string
  tebako_version: string
  source_commit: string
}

export interface ReproVerdictSubject {
  kind: string
  ref: string
  commit?: string
  sha256?: string
}

export interface ReproVerdictPrimary {
  kind: 'verdict'
  id: string
  url: string
  sha256: string
  sidecar: 'verified' | 'absent'
  source: 'local' | 'release'
  signed: boolean
  result: string
  created_at: string
  signature: ReproVerdictSignature
  checks: ReproVerdictCheck[]
  evidence: ReproVerdictEvidenceFile[]
  inputs: ReproVerdictInputs
  subject: ReproVerdictSubject[]
}

export interface ReproReleasePrimary {
  kind: 'release' | 'release-asset'
  label: string
  url: string
  sha256: string | null
}

export type ReproPrimary = ReproVerdictPrimary | ReproReleasePrimary

export interface ReproEvidence {
  name: string
  kind: 'verdict' | 'release'
  primary: ReproPrimary
  // Secondary CI-run metadata. The page never renders a run URL as the
  // primary citation; durable verdict legs carry an empty list.
  runs: ReproRun[]
}

export interface ReproVerify {
  tag: string
  ruby_version: string
  command: string
}

export type ReproStatus = 'proven' | 'pending'

export interface ReproLeg {
  id: string
  label: string
  platform: string
  arch: string
  exe_scope: string
  status: ReproStatus
  claim: string
  digests: ReproDigest[]
  evidence: ReproEvidence | null
  note: string | null
  verify: ReproVerify
}

export interface ReproData {
  schema_version: number
  generated_at: string
  source: {
    doc: string
    workflow: string
    runs: string
    release: { tag: string; url: string; ruby_version: string }
    evidence?: {
      mode: 'durable' | 'mixed' | 'legacy'
      verdicts_cited: number
      verdicts_loaded: number
      directory: string | null
    }
  }
  counts: { proven: number; pending: number; durable?: number }
  legs: ReproLeg[]
}

export const REPRO = raw as unknown as ReproData

// The digest as cited: complete values truncate to the doc's prefix
// style, incomplete ones render exactly the recorded prefix. Either way
// the ellipsis says the rendering is a prefix, never the whole digest.
export function shortDigest(d: ReproDigest): string {
  return `${d.complete ? d.value.slice(0, 12) : d.value}…`
}

export function shortHash(value: string): string {
  return `${value.slice(0, 12)}…`
}
