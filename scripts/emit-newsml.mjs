import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { marked } from 'marked'
import { emitNewsml, loadMarkdownPosts, validateOutput } from 'newsmlg2'
import { parse as yamlParse } from 'yaml'

const require = createRequire(import.meta.url)
const asciidoctor = require('@asciidoctor/core')

const cfg = yamlParse(readFileSync('spoke.yaml', 'utf8'))
// The canonical must be the page's final URL. Astro builds directory pages
// (`/blog/<date>-<slug>/`), and newsmlg2's derived canonical has no trailing
// slash, so the host 301s it — set it explicitly.
const base = cfg.base.replace(/\/$/, '')
const postsPath = cfg.postsPath ?? 'blog'
const posts = loadMarkdownPosts({ contentDir: cfg.contentDir }).map((post) => ({
  ...post,
  canonical: `${base}/${postsPath}/${post.date}-${post.slug}/`,
}))

const renderedAdoc = new Map()
for (const post of posts) {
  if (post.format === 'adoc') {
    const html = await asciidoctor.convert(post.body, {
      safe: 'safe',
      standalone: false,
      attributes: {
        notitle: '',
        idprefix: '',
        idseparator: '-',
        imagesdir: '/assets/blog',
      },
    })
    renderedAdoc.set(post, html)
  }
}

const n = emitNewsml({
  spoke: { id: cfg.id, name: cfg.name, base: cfg.base, guidPrefix: cfg.guidPrefix, postsPath },
  posts,
  outDir: cfg.outDir,
  renderBody: (body, post) =>
    post.format === 'adoc' ? renderedAdoc.get(post) : marked.parse(body, { async: false }),
})

const errors = validateOutput(cfg.outDir, { guidPrefix: cfg.guidPrefix })
if (errors.length) {
  for (const e of errors) console.error(`newsml: ${e}`)
  process.exit(1)
}
console.log(`newsml: ${n} item(s) -> ${cfg.outDir}`)
