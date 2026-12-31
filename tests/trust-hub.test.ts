import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  CRA_DATES,
  CRA_EVIDENCE_MAP,
  DEEP_GUIDES,
  OFFLINE_PROOFS,
  TRUST_CHAIN,
  VERIFY_RECIPES,
} from '../src/config/trust'
import { craCountdown } from '../src/lib/trust'
import { NAV_ITEMS, FOOTER_LINKS } from '../src/config/site'

const ROOT = resolve(__dirname, '..')

// A hub link resolves to a page file, an AsciiDoc collection entry, or a
// public asset. The same rule tests/docs-registry.test.ts applies to the
// chrome, extended with public/ for the published key.
function linkExists(href: string): boolean {
  if (href.startsWith('http')) return true
  if (existsSync(join(ROOT, 'public', href))) return true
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

function allLinks(): Array<{ label: string; href: string }> {
  return [
    ...TRUST_CHAIN.flatMap((s) => s.links),
    ...VERIFY_RECIPES.flatMap((r) => r.links),
    ...CRA_EVIDENCE_MAP.map((r) => r.guide),
    ...OFFLINE_PROOFS.flatMap((p) => p.links),
    ...DEEP_GUIDES.map((g) => ({ label: g.label, href: g.href })),
  ]
}

describe('trust hub config (src/config/trust.ts)', () => {
  it('every hub link resolves', () => {
    const bad = allLinks()
      .filter((l) => !linkExists(l.href))
      .map((l) => `${l.label} -> ${l.href}`)
    expect(bad).toEqual([])
  })

  it('the chain of trust covers root, signing arms, sidecars, SBOM, provenance, and verdicts', () => {
    const titles = TRUST_CHAIN.map((s) => s.title.toLowerCase()).join(' | ')
    for (const needle of ['root', 'subkey', 'sidecar', 'signature', 'sbom', 'provenance', 'verdict']) {
      expect(titles).toContain(needle)
    }
  })

  it('every verify recipe carries at least one command and a link', () => {
    for (const r of VERIFY_RECIPES) {
      expect(r.lines.some((l) => l.startsWith('$ ')), r.id).toBe(true)
      expect(r.links.length, r.id).toBeGreaterThan(0)
    }
  })

  it('the evidence map marks every row shipped or planned, and planned rows name their issue', () => {
    for (const row of CRA_EVIDENCE_MAP) {
      expect(['shipped', 'planned'], row.requirement).toContain(row.status)
      if (row.status === 'planned') {
        expect(row.issue, row.requirement).toMatch(/^https:\/\/github\.com\/tamatebako\/tebako\/issues\/\d+$/)
      } else {
        expect(row.verify ?? row.guide.href, row.requirement).toBeTruthy()
      }
    }
  })

  it('the CRA dates are ordered: reporting applies before full application', () => {
    const reporting = CRA_DATES.find((d) => d.id === 'reporting')
    const full = CRA_DATES.find((d) => d.id === 'full')
    expect(reporting?.iso).toBe('2026-09-11')
    expect(full?.iso).toBe('2027-12-11')
  })

  it('the countdown is computed from the dates, not typed', () => {
    const [reporting, full] = craCountdown(new Date('2026-12-31T12:00:00Z'))
    expect(reporting.state).toBe('in-force')
    expect(reporting.days).toBe(111)
    expect(full.state).toBe('upcoming')
    expect(full.days).toBe(345)
  })
})

describe('the hub pages and the nav that leads to them', () => {
  it('the hub routes exist as pages', () => {
    for (const href of ['/runtimes/', '/compare/', '/trust/', '/airgap/', '/compliance/']) {
      expect(linkExists(href), href).toBe(true)
    }
  })

  it('the Product menu links the runtimes, compare, trust, air-gap, and compliance pages', () => {
    const product = NAV_ITEMS.find((i) => i.label === 'Product')
    const hrefs = (product?.children ?? []).map((c) => c.href)
    expect(hrefs).toContain('/runtimes/')
    expect(hrefs).toContain('/compare/')
    expect(hrefs).toContain('/trust/')
    expect(hrefs).toContain('/airgap/')
    expect(hrefs).toContain('/compliance/')
  })

  it('the footer links the four hub pages', () => {
    const resources = FOOTER_LINKS.Resources.map((l) => l.href)
    for (const href of ['/runtimes/', '/trust/', '/airgap/', '/compliance/']) {
      expect(resources).toContain(href)
    }
  })
})
