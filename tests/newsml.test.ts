import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { loadMarkdownPosts, parseNewsMessage, validateOutput } from 'newsmlg2'

function snapshotDir(dir: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>()
  function walk(current: string) {
    for (const entry of readdirSync(current).sort()) {
      const full = join(current, entry)
      if (statSync(full).isDirectory()) {
        walk(full)
      } else {
        files.set(relative(dir, full), readFileSync(full))
      }
    }
  }
  walk(dir)
  return files
}

describe('NewsML-G2 spoke emission', () => {
  it('emits valid, deterministic NewsML-G2 feed matching built post URLs', () => {
    execFileSync('npm', ['run', 'build'], { stdio: 'pipe' })

    const outDir = 'dist/news-data'
    expect(validateOutput(outDir)).toEqual([])

    const posts = loadMarkdownPosts({ contentDir: '_posts' })
    expect(posts.length).toBeGreaterThan(0)

    const indexXml = readFileSync(join(outDir, 'newsml.xml'), 'utf8')
    const index = parseNewsMessage(indexXml)

    expect((indexXml.match(/<newsItem\b/g) ?? []).length).toBe(posts.length)
    expect(index.items.length).toBe(posts.length)
    expect(readdirSync(join(outDir, 'articles')).length).toBe(posts.length)

    const canonicalsByKey = new Map<string, string>()
    for (const item of index.items) {
      const canonical = item.itemMeta?.canonical ?? ''
      const slugKey = canonical.replace('https://www.tebako.org/blog/', '').replace(/\/$/, '')
      canonicalsByKey.set(slugKey, canonical)
    }

    for (const post of posts) {
      const key = `${post.date}-${post.slug}`
      const expectedCanonical = `https://www.tebako.org/blog/${key}/`
      expect(canonicalsByKey.get(key)).toBe(expectedCanonical)
      expect(existsSync(join(outDir, 'articles', key, 'newsml.xml'))).toBe(true)
      expect(existsSync(join(outDir, 'articles', key, 'body.md'))).toBe(true)
      expect(existsSync(join('dist/blog', key, 'index.html'))).toBe(true)
    }

    const firstRun = snapshotDir(outDir)
    execFileSync('node', ['scripts/emit-newsml.mjs'], { stdio: 'pipe' })
    const secondRun = snapshotDir(outDir)

    expect([...secondRun.keys()]).toEqual([...firstRun.keys()])
    for (const [path, bytes] of firstRun) {
      expect(bytes.equals(secondRun.get(path)!), `non-deterministic output in ${path}`).toBe(true)
    }
  }, 120_000)
})
