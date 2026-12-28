import { describe, it, expect, beforeEach } from 'vitest'
import {
  CAPABILITY_VOCABULARY,
  RUNTIMES,
  TRIPLETS,
  capabilityLabel,
  loadCapabilities,
  readCapabilities,
  releaseUrl,
  resetCapabilityThrottle,
  rowsFor,
  shardUrl,
} from '../src/lib/runtime-coverage'
import type { FamilyGroup } from '../src/lib/runtime-coverage'

const RELEASE = 'tfs:github:tamatebako/tebako-runtime-ruby:v0.17.15'
const STEM = 'tebako-runtime-0.17.15-ruby-4.0.9-linux-gnu-x86_64'

function sampleGroups(): FamilyGroup[] {
  const rows = rowsFor('Ruby (MRI)', {
    name: 'ruby',
    versions: [
      {
        version: '4.0.9-0.17.15',
        release: { ref: RELEASE },
        platforms: {
          'x86_64-linux-gnu': { artifact: STEM },
          'aarch64-macos': { artifact: 'tebako-runtime-0.17.15-ruby-4.0.9-macos-arm64' },
        },
      },
    ],
  })
  return [{ runtime: 'Ruby (MRI)', rows }]
}

describe('runtime coverage helpers', () => {
  it('derives the release page and manifest shard URLs from tfs:github refs', () => {
    expect(releaseUrl(RELEASE)).toBe(
      'https://github.com/tamatebako/tebako-runtime-ruby/releases/tag/v0.17.15',
    )
    expect(shardUrl(RELEASE, STEM)).toBe(
      `https://github.com/tamatebako/tebako-runtime-ruby/releases/download/v0.17.15/${STEM}.manifest.json`,
    )
    expect(shardUrl('tfs:gitlab:owner/repo:v1', STEM)).toBeNull()
    expect(shardUrl(RELEASE, undefined)).toBeNull()
    // A universal image artifact keeps the per-platform executable stem.
    expect(
      shardUrl(
        'tfs:github:tamatebako/tebako-runtime-jruby:v2.8.109',
        'tebako-runtime-2.8.109-jruby-10.1.3.1-universal.tfs',
        'linux-gnu-x86_64',
      ),
    ).toBe(
      'https://github.com/tamatebako/tebako-runtime-jruby/releases/download/v2.8.109/tebako-runtime-2.8.109-jruby-10.1.3.1-linux-gnu-x86_64.manifest.json',
    )
  })

  it('groups rows by language family and carries the shard URL in each present cell', () => {
    const groups = sampleGroups()
    expect(groups[0].rows).toHaveLength(1)
    const cells = groups[0].rows[0].cells
    const byTriplet = Object.fromEntries(cells.map((c, i) => [TRIPLETS[i][0], c]))
    expect(byTriplet['x86_64-linux-gnu'].present).toBe(true)
    expect(byTriplet['x86_64-linux-gnu'].shardUrl).toContain(`${STEM}.manifest.json`)
    expect(byTriplet['aarch64-macos'].present).toBe(true)
    expect(byTriplet['aarch64-macos'].shardUrl).toContain(
      'tebako-runtime-0.17.15-ruby-4.0.9-macos-arm64.manifest.json',
    )
    const absent = cells.find((c) => !c.present)
    expect(absent).toBeTruthy()
    expect(absent!.shardUrl).toBeNull()
  })

  it('reads declared capabilities in vocabulary order and ignores unknown tokens', () => {
    const r = readCapabilities(
      { capabilities: ['free_threaded', 'future_token', 'zjit', 'yjit'] },
      'https://example.test/card.json',
    )
    expect(r.state).toBe('available')
    expect(r.tokens).toEqual(['zjit', 'yjit', 'free_threaded'])
    expect(r.unknown).toEqual(['future_token'])
  })

  it('treats an absent field as legacy and a torn field as declaring nothing', () => {
    expect(readCapabilities({}, 'u').state).toBe('legacy')
    expect(readCapabilities({ capabilities: 'zjit' }, 'u').state).toBe('torn')
    expect(readCapabilities({ capabilities: ['zjit', 3] }, 'u').state).toBe('torn')
    expect(readCapabilities({ capabilities: [] }, 'u')).toMatchObject({
      state: 'available',
      tokens: [],
    })
  })

  it('orders the vocabulary and labels each token', () => {
    expect(CAPABILITY_VOCABULARY).toEqual([
      'zjit',
      'yjit',
      'jit',
      'free_threaded',
      'musl',
      'sdk',
      'windows_signed',
    ])
    expect(capabilityLabel('windows_signed')).toBe('Windows signed')
    expect(capabilityLabel('free_threaded')).toBe('free-threaded')
    expect(RUNTIMES.map((r) => r.payload)).toContain('ruby')
    expect(TRIPLETS).toHaveLength(8)
  })
})

describe('capability shard loading', () => {
  beforeEach(() => resetCapabilityThrottle())

  it('fetches each unique shard URL once and degrades a missing shard without failing', async () => {
    const groups = sampleGroups()
    const row = groups[0].rows[0]
    // Two present cells sharing one shard URL must still fetch it once.
    row.cells[1].present = true
    for (const cell of row.cells) {
      if (cell.present) cell.shardUrl = 'https://example.test/shared.manifest.json'
    }
    const calls: string[] = []
    const fakeFetch = (async (url: string) => {
      calls.push(url)
      if (url.includes('missing')) {
        return { ok: false, status: 404, text: async () => '' } as Response
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ capabilities: ['zjit', 'yjit'] }),
      } as Response
    }) as typeof fetch

    const stats = await loadCapabilities(groups, { fetchImpl: fakeFetch })
    expect(calls).toEqual(['https://example.test/shared.manifest.json'])
    expect(stats.fetched).toBe(1)
    expect(stats.unavailable).toBe(0)
    expect(row.cells[0].capabilities.tokens).toEqual(['zjit', 'yjit'])
    expect(row.cells[0].capabilities.sourceUrl).toBe('https://example.test/shared.manifest.json')
  })

  it('marks an unreachable shard unavailable and keeps the other cells readable', async () => {
    const groups = sampleGroups()
    const row = groups[0].rows[0]
    row.cells[0].shardUrl = 'https://example.test/missing.manifest.json'
    row.cells[1].present = true
    row.cells[1].shardUrl = 'https://example.test/good.manifest.json'
    const fakeFetch = (async (url: string) => {
      if (url.includes('missing')) {
        return { ok: false, status: 404, text: async () => '' } as Response
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ capabilities: ['sdk'] }),
      } as Response
    }) as typeof fetch

    const stats = await loadCapabilities(groups, { fetchImpl: fakeFetch })
    expect(stats.unavailable).toBe(1)
    expect(row.cells[0].capabilities.state).toBe('unavailable')
    expect(row.cells[0].capabilities.tokens).toEqual([])
    expect(row.cells[1].capabilities.tokens).toEqual(['sdk'])
  })
})
