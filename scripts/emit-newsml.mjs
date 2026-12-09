import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { marked } from 'marked'
import { emitNewsml, loadMarkdownPosts, validateOutput } from 'newsmlg2'
import { parse as yamlParse } from 'yaml'

const require = createRequire(import.meta.url)
const asciidoctor = require('@asciidoctor/core')

const cfg = yamlParse(readFileSync('spoke.yaml', 'utf8'))
const posts = loadMarkdownPosts({ contentDir: cfg.contentDir })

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
  spoke: { id: cfg.id, name: cfg.name, base: cfg.base },
  posts,
  outDir: cfg.outDir,
  renderBody: (body, post) =>
    post.format === 'adoc' ? renderedAdoc.get(post) : marked.parse(body, { async: false }),
})

const errors = validateOutput(cfg.outDir)
if (errors.length) {
  for (const e of errors) console.error(`newsml: ${e}`)
  process.exit(1)
}
console.log(`newsml: ${n} item(s) -> ${cfg.outDir}`)
