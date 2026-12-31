#!/usr/bin/env node
// emit-docs-md.mjs — emits a Markdown endpoint at /docs/<section>/<slug>.md for
// every AsciiDoc page under _docs/, plus /llms.txt and /llms-full.txt, into the
// built site directory. The astro:build:done hook in astro.config.mjs runs the
// emitter; tests import listDocsPages / adocToMarkdown / renderLlmsTxt directly.

import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse as parseYaml } from 'yaml'

const require = createRequire(import.meta.url)
const asciidoctor = require('@asciidoctor/core')

const ROOT = resolve(import.meta.dirname, '..')
const DOCS_DIR = join(ROOT, '_docs')
const SECTIONS = ['guides', 'architecture', 'reference']
const SECTION_TITLES = { guides: 'Guides', architecture: 'Architecture', reference: 'Reference' }

// Mirrors src/config/site.ts SITE.url; tests assert the two agree.
export const SITE_URL = 'https://www.tebako.org'
const SITE_DESCRIPTION =
  'Tebako packages applications into self-contained, cross-platform executables. One file, zero dependencies, every platform, any runtime.'

export const PRIMARY_PAGES = [
  { label: 'For app teams', path: '/for/apps/', description: 'One signed file per OS; the runtime is fetched once per machine.' },
  { label: 'For platform teams', path: '/for/platform/', description: 'Signed runtimes in a shared store with jails and an audit ledger.' },
  { label: 'For agents', path: '/for/agents/', description: 'One-liner tool installs behind an MCP gateway with per-call bounds.' },
  { label: 'For government and air-gap', path: '/for/government/', description: 'Profiles, a signed completion certificate, and an offline verifier.' },
  { label: 'Runtimes', path: '/runtimes/', description: 'Every published runtime line and platform triplet, with capability tags.' },
  { label: 'Compare', path: '/compare/', description: 'Measured install sizes and the signed competitive benchmark verdict.' },
  { label: 'Trust', path: '/trust/', description: 'The chain of trust, the verify-what-you-downloaded recipes, and the CRA evidence map.' },
  { label: 'Air-gap', path: '/airgap/', description: 'Offline bundles, profiles, the completion certificate, and the proofs an isolated site can run.' },
  { label: 'Compliance', path: '/compliance/', description: 'The compliance bundle, SBOM, OpenVEX, and the requirement-to-evidence map.' },
  { label: 'FAQ', path: '/faq/', description: 'Common questions about tebako, its platforms, and its licensing.' },
  { label: 'Documentation', path: '/docs/', description: 'Documentation by audience: run packages, ship data, package apps, or work on tebako.' },
  { label: 'Guide index', path: '/docs/guides/', description: 'How-to guides clustered by task: start, package and ship, run safely, air-gap and compliance, agents and tools.' },
  { label: 'Architecture index', path: '/docs/architecture/', description: 'The architecture pages listed in reading order.' },
  { label: 'Reference index', path: '/docs/reference/', description: 'CLI reference, environment variables, exit codes, and schemas.' },
]

export function extractFrontmatter(content) {
  const trimmed = content.trimStart()
  if (!trimmed.startsWith('---')) return { frontmatter: {}, body: content }
  const lines = trimmed.split('\n')
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---')
  if (end === -1) return { frontmatter: {}, body: content }
  const frontmatter = parseYaml(lines.slice(1, end).join('\n')) ?? {}
  return { frontmatter, body: lines.slice(end + 1).join('\n').trimStart() }
}

function walk(dir, predicate) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full, predicate) : predicate(full) ? [full] : []
  })
}

function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

export function listDocsPages() {
  const pages = []
  for (const section of SECTIONS) {
    const dir = join(DOCS_DIR, section)
    let files
    try {
      files = walk(dir, (f) => f.endsWith('.adoc'))
    } catch {
      continue
    }
    for (const file of files.sort()) {
      const slug = file.slice(dir.length + 1).replace(/\.adoc$/, '')
      const { frontmatter } = extractFrontmatter(readFileSync(file, 'utf-8'))
      pages.push({
        section,
        slug,
        source: file,
        href: `/docs/${section}/${slug}/`,
        markdownPath: `/docs/${section}/${slug}.md`,
        title: oneLine(frontmatter.title ?? slug),
        description: oneLine(frontmatter.description ?? ''),
      })
    }
  }
  return pages
}

// ---------------------------------------------------------------------------
// AsciiDoc -> Markdown. Asciidoctor produces the HTML (so includes, inline
// macros, tables, and listing blocks follow the same rules as the site), and a
// small HTML-to-Markdown renderer below emits GFM.
// ---------------------------------------------------------------------------

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  middot: '·',
  times: '×',
  deg: '°',
  euro: '€',
  pound: '£',
  yen: '¥',
  rarr: '→',
  larr: '←',
  uarr: '↑',
  darr: '↓',
  harr: '↔',
  sect: '§',
  para: '¶',
  bull: '•',
}

export function decodeEntities(input) {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity) => {
    const lower = entity.toLowerCase()
    if (lower.startsWith('#x')) {
      try {
        return String.fromCodePoint(Number.parseInt(lower.slice(2), 16))
      } catch {
        return match
      }
    }
    if (lower.startsWith('#')) {
      try {
        return String.fromCodePoint(Number.parseInt(lower.slice(1), 10))
      } catch {
        return match
      }
    }
    return NAMED_ENTITIES[lower] ?? match
  })
}

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
])

function parseAttrs(text) {
  const attrs = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g
  let m
  while ((m = re.exec(text))) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return attrs
}

function parseHtml(html) {
  const root = { tag: '#root', attrs: {}, children: [] }
  const stack = [root]
  const re =
    /<!--[\s\S]*?-->|<\/\s*([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)\s*>|([^<]+)/g
  let m
  while ((m = re.exec(html))) {
    if (m[1]) {
      const tag = m[1].toLowerCase()
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i
          break
        }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase()
      const node = { tag, attrs: parseAttrs(m[3] ?? ''), children: [] }
      stack[stack.length - 1].children.push(node)
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(node)
    } else if (m[5] !== undefined) {
      stack[stack.length - 1].children.push({ tag: '#text', text: m[5] })
    }
  }
  return root
}

function hasClass(node, name) {
  return (node.attrs?.class ?? '').split(/\s+/).includes(name)
}

function findFirst(node, predicate) {
  for (const child of node.children ?? []) {
    if (predicate(child)) return child
    const found = findFirst(child, predicate)
    if (found) return found
  }
  return null
}

function textOf(node) {
  if (node.tag === '#text') return decodeEntities(node.text)
  return (node.children ?? []).map(textOf).join('')
}

function renderInline(node) {
  if (node.tag === '#text') return decodeEntities(node.text)
  switch (node.tag) {
    case 'br':
      return '\n'
    case 'img':
      return `![${node.attrs.alt ?? ''}](${node.attrs.src ?? ''})`
    case 'code': {
      const text = textOf(node).replace(/\s*\n\s*/g, ' ')
      const ticks = text.includes('`') ? '``' : '`'
      return `${ticks}${text}${ticks}`
    }
    case 'strong':
    case 'b':
      return `**${(node.children ?? []).map(renderInline).join('')}**`
    case 'em':
    case 'i':
      return `*${(node.children ?? []).map(renderInline).join('')}*`
    case 'a': {
      const href = node.attrs.href ?? ''
      const text = (node.children ?? []).map(renderInline).join('')
      if (!href) return text
      return `[${text || href}](${href})`
    }
    default:
      return (node.children ?? []).map(renderInline).join('')
  }
}

function inline(node) {
  return (node.children ?? []).map(renderInline).join('')
}

function renderList(node) {
  const ordered = node.tag === 'ol'
  const items = (node.children ?? []).filter((c) => c.tag === 'li')
  const rendered = items.map((li, index) => {
    const marker = ordered ? `${index + 1}. ` : '- '
    const body = (li.children ?? [])
      .map(renderBlock)
      .join('')
      .trim()
    const lines = body.split('\n')
    return lines
      .map((line, i) => {
        if (i === 0) return `${marker}${line}`
        return line ? `${' '.repeat(marker.length)}${line}` : ''
      })
      .join('\n')
  })
  return `${rendered.join('\n')}\n\n`
}

function renderDefinitionList(node) {
  const lines = []
  for (const child of node.children ?? []) {
    if (child.tag === 'dt') {
      const term = inline(child).trim()
      if (term) lines.push(`- **${term}**`)
    } else if (child.tag === 'dd') {
      const body = renderChildren(child).trim()
      if (!body) continue
      const [first, ...rest] = body.split('\n')
      if (lines.length > 0 && lines[lines.length - 1].startsWith('- **')) {
        lines[lines.length - 1] = `${lines[lines.length - 1]} — ${first}`
      } else {
        lines.push(first)
      }
      for (const line of rest) lines.push(line ? `  ${line}` : '')
    } else {
      const rendered = renderBlock(child).trim()
      if (rendered) lines.push(rendered)
    }
  }
  return `${lines.join('\n')}\n\n`
}

function renderTable(node) {
  const rows = []
  const collect = (n) => {
    for (const child of n.children ?? []) {
      if (child.tag === 'tr') rows.push(child)
      else collect(child)
    }
  }
  collect(node)
  if (rows.length === 0) return ''
  const cellsOf = (row) =>
    (row.children ?? [])
      .filter((c) => c.tag === 'td' || c.tag === 'th')
      .map((cell) =>
        renderChildren(cell)
          .replace(/\n+/g, ' ')
          .replace(/\\/g, '\\\\')
          .replace(/\|/g, '\\|')
          .trim(),
      )
  const headerRow = rows.find((row) => (row.children ?? []).some((c) => c.tag === 'th')) ?? rows[0]
  const header = cellsOf(headerRow)
  const body = rows.filter((row) => row !== headerRow).map(cellsOf)
  const width = Math.max(header.length, ...body.map((r) => r.length))
  const pad = (cells) => [...cells, ...Array(Math.max(0, width - cells.length)).fill('')]
  const lines = [
    `| ${pad(header).join(' | ')} |`,
    `| ${Array(width).fill('---').join(' | ')} |`,
    ...body.map((cells) => `| ${pad(cells).join(' | ')} |`),
  ]
  return `${lines.join('\n')}\n\n`
}

function renderAdmonition(node) {
  const titleNode = findFirst(node, (n) => hasClass(n, 'title'))
  const contentNode = findFirst(node, (n) => hasClass(n, 'content'))
  const title = titleNode ? textOf(titleNode).trim() : 'Note'
  const body = contentNode ? renderChildren(contentNode).trim() : ''
  if (!body) return ''
  const quoted = body
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')
  return `> **${title}.** ${quoted.replace(/^> /, '')}\n\n`
}

function renderChildren(node) {
  return (node.children ?? []).map(renderBlock).join('')
}

function renderBlock(node) {
  if (node.tag === '#text') {
    const text = decodeEntities(node.text)
    return text.trim() ? text : ''
  }
  switch (node.tag) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6': {
      const level = Number(node.tag.slice(1))
      return `${'#'.repeat(level)} ${inline(node).trim()}\n\n`
    }
    case 'p':
      return `${inline(node).trim()}\n\n`
    case 'pre': {
      const code = findFirst(node, (n) => n.tag === 'code')
      const lang =
        code?.attrs['data-lang'] ||
        (code?.attrs.class ?? '').match(/language-([\w+-]+)/)?.[1] ||
        node.attrs['data-lang'] ||
        (node.attrs.class ?? '').match(/language-([\w+-]+)/)?.[1] ||
        ''
      const content = textOf(node).replace(/\n$/, '')
      return `\`\`\`${lang}\n${content}\n\`\`\`\n\n`
    }
    case 'ul':
    case 'ol':
      return renderList(node)
    case 'dl':
      return renderDefinitionList(node)
    case 'table':
      return renderTable(node)
    case 'blockquote': {
      const body = renderChildren(node).trim()
      if (!body) return ''
      return `${body.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n')}\n\n`
    }
    case 'hr':
      return '---\n\n'
    case 'br':
      return '\n'
    case 'div': {
      if (hasClass(node, 'admonitionblock')) return renderAdmonition(node)
      if (hasClass(node, 'title')) {
        const title = inline(node).trim()
        return title ? `**${title}**\n\n` : ''
      }
      return renderChildren(node)
    }
    default: {
      if (node.tag === 'strong' || node.tag === 'em' || node.tag === 'code' || node.tag === 'a' || node.tag === 'span') {
        const text = renderInline(node).trim()
        return text ? `${text}\n\n` : ''
      }
      return renderChildren(node)
    }
  }
}

function cleanupMarkdown(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const out = []
  let inFence = false
  let blankRun = 0
  for (const line of lines) {
    if (line.startsWith('```')) inFence = !inFence
    if (!inFence) {
      const trimmed = line.replace(/[ \t]+$/, '')
      if (trimmed === '') {
        blankRun++
        if (blankRun > 1) continue
        out.push('')
      } else {
        blankRun = 0
        out.push(trimmed)
      }
    } else {
      blankRun = 0
      out.push(line)
    }
  }
  return `${out.join('\n').trim()}\n`
}

export function htmlToMarkdown(html) {
  const cleaned = html
    .replace(/<figure\b[\s\S]*?<\/figure>/gi, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
  const tree = parseHtml(cleaned)
  return cleanupMarkdown(renderChildren(tree))
}

export async function adocToMarkdown(raw) {
  const { body } = extractFrontmatter(raw)
  const stripped = body.replace(/^\s*= [^\n]*\n/, '')
  const html = await asciidoctor.convert(stripped, {
    safe: 'safe',
    standalone: false,
    attributes: {
      notitle: '',
      idprefix: '',
      idseparator: '-',
      imagesdir: '/assets/blog',
    },
  })
  return htmlToMarkdown(html)
}

export function renderDocMarkdown(page, body) {
  const header = [`# ${page.title}`, '', `> ${page.description}`, '', `Canonical page: ${SITE_URL}${page.href}`, ''].join('\n')
  return `${header}\n${body.trim()}\n`
}

export function renderLlmsTxt(pages) {
  const lines = [
    `# Tebako`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `Every documentation page is also served as Markdown at its URL with a \`.md\` suffix, and each docs page links its endpoint with \`<link rel="alternate" type="text/markdown">\`. A concatenated edition of every page is at ${SITE_URL}/llms-full.txt.`,
    '',
    '## Primary pages',
    '',
    ...PRIMARY_PAGES.map((page) => `- [${page.label}](${SITE_URL}${page.path}): ${page.description}`),
    '',
  ]
  for (const section of SECTIONS) {
    const sectionPages = pages.filter((p) => p.section === section)
    if (sectionPages.length === 0) continue
    lines.push(`## ${SECTION_TITLES[section]}`, '')
    for (const page of sectionPages) {
      const suffix = page.description ? `: ${page.description}` : ''
      lines.push(`- [${page.title}](${SITE_URL}${page.markdownPath})${suffix}`)
    }
    lines.push('')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

export function renderLlmsFullTxt(entries) {
  const lines = [
    `# Tebako — full documentation`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `Every documentation page concatenated in reading order. The index is at ${SITE_URL}/llms.txt.`,
    '',
  ]
  for (const entry of entries) {
    lines.push('---', '', entry.markdown.trim(), '')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

export async function emitDocsMarkdown(outDir) {
  const pages = listDocsPages()
  const entries = []
  for (const page of pages) {
    const body = await adocToMarkdown(readFileSync(page.source, 'utf-8'))
    const markdown = renderDocMarkdown(page, body)
    const out = join(outDir, page.markdownPath.slice(1))
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, markdown)
    entries.push({ page, markdown })
  }
  writeFileSync(join(outDir, 'llms.txt'), renderLlmsTxt(pages))
  writeFileSync(join(outDir, 'llms-full.txt'), renderLlmsFullTxt(entries))
  return { pages: pages.length, outDir }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outIndex = process.argv.indexOf('--out')
  const outDir = outIndex !== -1 ? resolve(process.argv[outIndex + 1]) : join(ROOT, 'dist')
  const result = await emitDocsMarkdown(outDir)
  console.log(`docs-md: ${result.pages} page(s), llms.txt, llms-full.txt -> ${outDir}`)
}
