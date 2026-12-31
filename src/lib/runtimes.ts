// Typed access to the generated runtime matrix (src/data/runtimes.json,
// written by tools/build-runtimes.mjs) plus the presentation helpers the
// /runtimes/ page and its test share.

import raw from '../data/runtimes.json'

export interface RuntimeCell {
  present: boolean
  version?: string
  release_url?: string | null
  artifact?: string | null
  artifact_sha256?: string | null
  card_url?: string | null
  capabilities?: string[]
  capability_state?: string
  capability_note?: string | null
}

export interface RuntimeRow {
  line: string
  flavor: string
  cells: Record<string, RuntimeCell>
}

export interface RuntimeFamily {
  payload: string
  engine: string | null
  implementation: string | null
  default_version: string | null
  version_count: number
  rows: RuntimeRow[]
}

export interface RuntimesData {
  schema_version: number
  generated_at: string
  source: {
    registry: string
    registry_repo: string
    capability_cards: string
  }
  triplets: string[]
  families: RuntimeFamily[]
  counts: {
    runtime_payloads: number
    families: number
    rows: number
    cells_published: number
    cells_total: number
    capability_tagged_cells: number
    capability_unreadable_cells: number
    capabilities: Record<string, number>
  }
}

export const RUNTIMES_DATA = raw as unknown as RuntimesData

const FAMILY_BY_PAYLOAD = new Map(RUNTIMES_DATA.families.map((f) => [f.payload, f]))

export function familyByPayload(payload: string): RuntimeFamily | undefined {
  return FAMILY_BY_PAYLOAD.get(payload)
}
