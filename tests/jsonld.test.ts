import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SITE } from '../src/config/site'
import { FAQS } from '../src/config/faq'
import {
  breadcrumbListJsonLd,
  faqPageJsonLd,
  organizationJsonLd,
  softwareApplicationJsonLd,
  websiteJsonLd,
} from '../src/lib/jsonld'

const ROOT = resolve(__dirname, '..')
const DIST = join(ROOT, 'dist')

function jsonLdBlocks(html: string): Array<Record<string, unknown>> {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1].replace(/\\u003c/g, '<')) as Record<string, unknown>,
  )
}

describe('JSON-LD builders', () => {
  it('Organization names the project and its parent', () => {
    const org = organizationJsonLd()
    expect(org['@context']).toBe('https://schema.org')
    expect(org['@type']).toBe('Organization')
    expect(org.name).toBe(SITE.name)
    expect(org.url).toBe(`${SITE.url}/`)
    expect((org.parentOrganization as Record<string, unknown>).name).toBe(SITE.legal.name)
  })

  it('WebSite carries the site search action', () => {
    const site = websiteJsonLd()
    expect(site['@type']).toBe('WebSite')
    expect(site.url).toBe(`${SITE.url}/`)
    expect((site.potentialAction as Record<string, unknown>)['@type']).toBe('SearchAction')
  })

  it('SoftwareApplication describes a free developer application', () => {
    const app = softwareApplicationJsonLd()
    expect(app['@type']).toBe('SoftwareApplication')
    expect(app.name).toBe(SITE.name)
    expect(app.applicationCategory).toBe('DeveloperApplication')
    expect(typeof app.operatingSystem).toBe('string')
    expect(String(app.operatingSystem)).toContain('Linux')
    expect(typeof app.license).toBe('string')
    expect(app.isAccessibleForFree).toBe(true)
  })

  it('BreadcrumbList numbers its items and makes URLs absolute', () => {
    const crumb = breadcrumbListJsonLd([
      { name: 'Docs', url: '/docs/' },
      { name: 'Guides', url: '/docs/guides/' },
      { name: 'Install tebako', url: '/docs/guides/install/' },
    ])
    expect(crumb['@type']).toBe('BreadcrumbList')
    expect(crumb.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Docs', item: `${SITE.url}/docs/` },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: `${SITE.url}/docs/guides/` },
      { '@type': 'ListItem', position: 3, name: 'Install tebako', item: `${SITE.url}/docs/guides/install/` },
    ])
  })

  it('FAQPage turns HTML answers into plain text', () => {
    const faq = faqPageJsonLd(FAQS)
    expect(faq['@type']).toBe('FAQPage')
    const entities = faq.mainEntity as Array<Record<string, any>>
    expect(entities.length).toBe(FAQS.length)
    for (const entity of entities) {
      expect(entity['@type']).toBe('Question')
      expect(entity.name.length).toBeGreaterThan(0)
      expect(entity.acceptedAnswer['@type']).toBe('Answer')
      expect(entity.acceptedAnswer.text).not.toContain('<')
      expect(entity.acceptedAnswer.text.length).toBeGreaterThan(20)
    }
  })
})

describe('JSON-LD on the built site', () => {
  it('every built page parses, and page kinds carry their expected types', () => {
    const home = join(DIST, 'index.html')
    if (!existsSync(join(DIST, 'llms.txt'))) return // pre-build job or stale dist: skipped
    const homeTypes = jsonLdBlocks(readFileSync(home, 'utf-8')).map((b) => b['@type'])
    expect(homeTypes).toContain('Organization')
    expect(homeTypes).toContain('WebSite')
    expect(homeTypes).toContain('SoftwareApplication')

    const guide = join(DIST, 'docs/guides/install/index.html')
    const guideHtml = readFileSync(guide, 'utf-8')
    const guideBlocks = jsonLdBlocks(guideHtml)
    const crumb = guideBlocks.find((b) => b['@type'] === 'BreadcrumbList')!
    expect(crumb).toBeTruthy()
    expect((crumb.itemListElement as Array<Record<string, unknown>>).map((i) => i.name)).toEqual([
      'Docs',
      'Guides',
      'Install tebako',
    ])
    expect(guideHtml).toContain('<link rel="alternate" type="text/markdown" href="/docs/guides/install.md">')

    const faq = jsonLdBlocks(readFileSync(join(DIST, 'faq/index.html'), 'utf-8')).find(
      (b) => b['@type'] === 'FAQPage',
    )!
    expect(faq).toBeTruthy()
    expect((faq.mainEntity as unknown[]).length).toBe(FAQS.length)

    const archIndex = jsonLdBlocks(readFileSync(join(DIST, 'docs/architecture/index.html'), 'utf-8'))
    expect(archIndex.map((b) => b['@type'])).toContain('BreadcrumbList')
  })
})
