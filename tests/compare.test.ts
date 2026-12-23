import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '..')
const data = JSON.parse(readFileSync(join(ROOT, 'src/data/compare.json'), 'utf-8'))

describe('compare data (src/data/compare.json)', () => {
  it('names the pydata source and its measured section', () => {
    expect(data.source.repo).toBe('tebako-packages/pydata')
    expect(data.source.readme).toContain('pydata')
  })

  it('carries the measured envelope and the four-column rows', () => {
    expect(data.envelope).toContain('Measured ')
    expect(data.rows.length).toBeGreaterThanOrEqual(1)
    for (const row of data.rows) {
      for (const key of ['metric', 'tebako', 'pip', 'conda']) {
        expect(typeof row[key], `${key} of ${row.metric}`).toBe('string')
        expect(row[key].length, `${key} of ${row.metric}`).toBeGreaterThan(0)
      }
    }
  })

  it('keeps the four headline rows the page explains', () => {
    const metrics = data.rows.map((r: { metric: string }) => r.metric)
    expect(metrics).toEqual([
      'install wall time',
      'bytes on disk after install',
      'first command (cold)',
      'same command (warm, median of 5)',
    ])
  })
})
