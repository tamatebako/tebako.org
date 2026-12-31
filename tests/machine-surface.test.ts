import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SITE } from '../src/config/site'
import {
  PRIMARY_PAGES,
  SITE_URL,
  adocToMarkdown,
  htmlToMarkdown,
  listDocsPages,
  renderDocMarkdown,
  renderLlmsTxt,
} from '../scripts/emit-docs-md.mjs'

const ROOT = resolve(__dirname, '..')
const DIST = join(ROOT, 'dist')

function stripCodeFences(md: string): string {
  return md.replace(/^```[\s\S]*?^```/gm, '')
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

describe('markdown endpoints for _docs pages', () => {
  const pages = listDocsPages()
  const adocFiles = walk(join(ROOT, '_docs')).filter((f) => f.endsWith('.adoc'))

  it('the emitter site URL matches the site config', () => {
    expect(SITE_URL).toBe(SITE.url)
  })

  it('lists every _docs AsciiDoc page exactly once', () => {
    expect(pages.map((p) => p.source).sort()).toEqual(adocFiles.sort())
  })

  it('every page has a trailing-slash href and a .md endpoint under the same path', () => {
    for (const page of pages) {
      expect(page.href, page.href).toMatch(/^\/docs\/(guides|architecture|reference)\/[a-z0-9-]+\/$/)
      expect(page.markdownPath).toBe(`${page.href.replace(/\/$/, '')}.md`)
      expect(page.title.length, page.slug).toBeGreaterThan(0)
      expect(page.description.length, page.slug).toBeGreaterThan(0)
    }
    expect(new Set(pages.map((p) => p.markdownPath)).size).toBe(pages.length)
  })

  it('llms.txt lists every _docs page with its markdown endpoint', () => {
    const llms = renderLlmsTxt(pages)
    const missing = pages
      .filter((page) => !llms.includes(`](${SITE_URL}${page.markdownPath})`))
      .map((page) => page.markdownPath)
    expect(missing).toEqual([])
    // One entry per line, each with a one-line description.
    const entryLines = llms.split('\n').filter((line) => line.endsWith('.md)') || /\.md\): /.test(line))
    expect(entryLines.length).toBe(pages.length)
    for (const line of entryLines) {
      expect(line).toMatch(/^- \[.+\]\(https:\/\/www\.tebako\.org\/docs\/.+\/[a-z0-9-]+\.md\): .+/)
    }
  })

  it('llms.txt carries the primary pages and links to the full edition', () => {
    const llms = renderLlmsTxt(pages)
    for (const path of ['/for/apps/', '/for/platform/', '/for/agents/', '/for/government/', '/runtimes/', '/compare/', '/trust/']) {
      expect(llms, path).toContain(`(${SITE_URL}${path})`)
    }
    expect(PRIMARY_PAGES.every((p) => p.description.length > 0)).toBe(true)
    expect(llms).toContain(`${SITE_URL}/llms-full.txt`)
    expect(llms).toContain('## Guides')
    expect(llms).toContain('## Architecture')
    expect(llms).toContain('## Reference')
  })

  it('doc markdown carries the canonical page URL', () => {
    const page = pages.find((p) => p.slug === 'install' && p.section === 'guides')!
    const md = renderDocMarkdown(page, 'Body text.')
    expect(md).toContain(`# ${page.title}`)
    expect(md).toContain(`Canonical page: ${SITE_URL}${page.href}`)
    expect(md).toContain('Body text.')
  })

  it('converts AsciiDoc structure to Markdown', async () => {
    const adoc = `
== First section

A paragraph with *bold*, _em_, \`code\`, and link:/docs/guides/install/[install].

* one
* two

Ordered list:

. first
. second

[source,console]
----
$ tebako press
----

[cols="1,1"]
|===
| Key | Value

| a | b
|===

NOTE: Read the note.
`
    const md = await adocToMarkdown(adoc)
    expect(md).toContain('## First section')
    expect(md).toContain('**bold**')
    expect(md).toContain('*em*')
    expect(md).toContain('`code`')
    expect(md).toContain('[install](/docs/guides/install/)')
    expect(md).toMatch(/^- one$/m)
    expect(md).toMatch(/^1\. first$/m)
    expect(md).toContain('```console\n$ tebako press\n```')
    expect(md).toContain('| Key | Value |')
    expect(md).toContain('| --- | --- |')
    expect(md).toContain('| a | b |')
    expect(md).toContain('> **Note.** Read the note.')
    expect(stripCodeFences(md)).not.toMatch(/<\/?(div|p|table|pre|ul|ol|li|h[1-6])\b/)
  })

  it('decodes entities and drops embedded SVG figures', () => {
    const md = htmlToMarkdown(
      '<figure role="img" aria-label="diagram"><svg><text>ignored</text></svg></figure><div class="paragraph"><p>Tom&#8217;s &amp; Jerry</p></div>',
    )
    expect(md).toBe("Tom’s & Jerry\n")
  })

  it('representative _docs pages convert to clean Markdown', async () => {
    const sample = ['install', 'concepts', 'manifest'].map((slug) =>
      pages.find((p) => p.slug === slug)!,
    )
    for (const page of sample) {
      const md = await adocToMarkdown(readFileSync(page.source, 'utf-8'))
      expect(md.length, page.slug).toBeGreaterThan(80)
      expect(stripCodeFences(md), page.slug).not.toMatch(/<\/?(div|p|table|pre|ul|ol|li|h[1-6])\b/)
    }
  })

  it('the built site carries every markdown endpoint and llms.txt', () => {
    if (!existsSync(join(DIST, 'llms.txt'))) return // pre-build test job: skipped
    expect(readFileSync(join(DIST, 'llms.txt'), 'utf-8')).toBe(renderLlmsTxt(pages))
    expect(readFileSync(join(DIST, 'llms-full.txt'), 'utf-8')).toContain('# Tebako — full documentation')
    const missing = pages
      .filter((page) => !existsSync(join(DIST, page.markdownPath.slice(1))))
      .map((page) => page.markdownPath)
    expect(missing).toEqual([])
  })
})
