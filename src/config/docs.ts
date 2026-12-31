export type DocsSectionId = 'architecture' | 'guides' | 'reference'
export type EntryStatus = 'live' | 'planned'

export interface DocsEntry {
  label: string
  href: string
  status: EntryStatus
}

export interface DocsGroup {
  label: string
  entries: DocsEntry[]
}

export interface DocsSection {
  id: DocsSectionId
  label: string
  homeHref: string
  eyebrowPrefix: string
  titleSuffix: string
  entries: DocsEntry[]
  groups?: DocsGroup[]
}

const GUIDES_HOME: DocsEntry = { label: 'Guides home', href: '/docs/guides/', status: 'live' }

// The guides are clustered by task so the audience pages link into an
// obvious path. `entries` stays the flat reading order derived from the
// groups; labels and hrefs are unchanged from the flat list.
export const GUIDE_GROUPS: DocsGroup[] = [
  {
    label: 'Start',
    entries: [
      { label: 'The first ten minutes', href: '/docs/guides/first-ten-minutes/', status: 'live' },
      { label: 'Install tebako', href: '/docs/guides/install/', status: 'live' },
      { label: 'Run a packaged app', href: '/docs/guides/run/', status: 'live' },
      { label: 'Daily CLI workflow', href: '/docs/guides/daily-ux/', status: 'live' },
      { label: 'Choose and use a runtime', href: '/docs/guides/choose-runtime/', status: 'live' },
      { label: "A runtime's own commands", href: '/docs/guides/runtimes/', status: 'live' },
      { label: 'JIT across runtimes (Ruby, Python, PHP)', href: '/docs/guides/ruby-jit/', status: 'live' },
      { label: 'Free-threaded Python', href: '/docs/guides/python-free-threaded/', status: 'live' },
      { label: 'Runtime capabilities & JIT policy', href: '/docs/guides/runtime-capabilities/', status: 'live' },
    ],
  },
  {
    label: 'Package & ship',
    entries: [
      { label: 'Package a Ruby app', href: '/docs/guides/package-ruby/', status: 'live' },
      { label: 'Package a Rails app', href: '/docs/guides/package-rails/', status: 'live' },
      { label: 'Create a data payload', href: '/docs/guides/data-payload/', status: 'live' },
      { label: 'Publish to your own registry', href: '/docs/guides/publish/', status: 'live' },
      { label: 'Run your own registries', href: '/docs/guides/registries/', status: 'live' },
      { label: 'Host packages on your own OCI registry', href: '/docs/guides/oci-registry/', status: 'live' },
      { label: 'Yank & quarantine', href: '/docs/guides/yank-quarantine/', status: 'live' },
      { label: 'Curate a local library', href: '/docs/guides/library/', status: 'live' },
      { label: 'Shims & versions', href: '/docs/guides/shims/', status: 'live' },
    ],
  },
  {
    label: 'Run safely',
    entries: [
      { label: 'Set a jail policy', href: '/docs/guides/jails/', status: 'live' },
      { label: "Run code you don't trust", href: '/docs/guides/untrusted-code/', status: 'live' },
      { label: 'Containers (Docker & Podman)', href: '/docs/guides/containers/', status: 'live' },
      { label: 'Audit ledger & telemetry', href: '/docs/guides/audit/', status: 'live' },
      { label: 'Signed verification verdicts', href: '/docs/guides/evidence-verdicts/', status: 'live' },
      { label: 'Trace a packaged app', href: '/docs/guides/trace/', status: 'live' },
      { label: 'Debug & logging', href: '/docs/guides/debug/', status: 'live' },
      { label: 'Check a payload', href: '/docs/guides/check/', status: 'live' },
      { label: 'info & inspect', href: '/docs/guides/info-inspect/', status: 'live' },
    ],
  },
  {
    label: 'Air-gap & compliance',
    entries: [
      { label: 'Air-gapped distribution', href: '/docs/guides/airgap/', status: 'live' },
      { label: 'Air-gap government receiving', href: '/docs/guides/airgap-govt/', status: 'live' },
      { label: 'CRA compliance & article map', href: '/docs/guides/compliance/', status: 'live' },
      { label: 'Build a compliance bundle', href: '/docs/guides/compliance-bundle/', status: 'live' },
      { label: 'Verify integrity', href: '/docs/guides/verify/', status: 'live' },
      { label: 'Verify on the receiving side', href: '/docs/guides/tebako-verify/', status: 'live' },
      { label: 'Enterprise networks', href: '/docs/guides/enterprise-networks/', status: 'live' },
    ],
  },
  {
    label: 'Agents & tools',
    entries: [
      { label: 'Agent tool cookbook', href: '/docs/guides/agent-cookbook/', status: 'live' },
      { label: 'MCP gateway (tebako mcp)', href: '/docs/guides/mcp/', status: 'live' },
      { label: 'Community governance', href: '/docs/guides/community-governance/', status: 'live' },
    ],
  },
]

// The single source of truth for docs navigation: section order, labels, hrefs,
// and shipped-vs-planned status. DocsLayout and DocsNav derive everything from
// it; tests/docs-registry.test.ts asserts its invariants against the filesystem.
export const DOCS_SECTIONS: DocsSection[] = [
  {
    id: 'architecture',
    label: 'Architecture',
    homeHref: '/docs/architecture/',
    eyebrowPrefix: 'ARCHITECTURE',
    titleSuffix: 'Tebako architecture',
    entries: [
      { label: 'All pages', href: '/docs/architecture/', status: 'live' },
      { label: 'Overview', href: '/docs/architecture/overview/', status: 'live' },
      { label: 'Concepts', href: '/docs/architecture/concepts/', status: 'live' },
      { label: 'Anatomy', href: '/docs/architecture/anatomy/', status: 'live' },
      { label: 'Building blocks', href: '/docs/architecture/blocks/', status: 'live' },
      { label: 'Contract model', href: '/docs/architecture/contract-model/', status: 'live' },
      { label: 'Factories', href: '/docs/architecture/factories/', status: 'live' },
      { label: 'Build reproducibility', href: '/docs/architecture/build-reproducibility/', status: 'live' },
      { label: 'Runtime as image', href: '/docs/architecture/runtime-as-image/', status: 'live' },
      { label: 'Exec tiers', href: '/docs/architecture/exec-tiers/', status: 'live' },
      { label: 'Dispatch', href: '/docs/architecture/dispatch/', status: 'live' },
      { label: 'Driver contract', href: '/docs/architecture/driver-contract/', status: 'live' },
      { label: 'Composition', href: '/docs/architecture/composition/', status: 'live' },
      { label: 'Composition calculus', href: '/docs/architecture/composition-calculus/', status: 'live' },
      { label: 'The deployment calculus', href: '/docs/architecture/deployment-calculus/', status: 'live' },
      { label: 'The store', href: '/docs/architecture/store/', status: 'live' },
      { label: 'VFS model', href: '/docs/architecture/vfs/', status: 'live' },
      { label: 'Image formats', href: '/docs/architecture/image-formats/', status: 'live' },
      { label: 'Jails & proxying', href: '/docs/architecture/jails-and-proxying/', status: 'live' },
      { label: 'Overlays', href: '/docs/architecture/overlays/', status: 'live' },
      { label: 'Interposition', href: '/docs/architecture/interposition/', status: 'live' },
      { label: 'Chain of trust', href: '/docs/architecture/chain-of-trust/', status: 'live' },
      { label: 'Encryption', href: '/docs/architecture/encryption/', status: 'live' },
      { label: 'Observability', href: '/docs/architecture/observability/', status: 'live' },
      { label: 'Repositories', href: '/docs/architecture/repositories/', status: 'live' },
      { label: 'Comparisons', href: '/docs/architecture/comparisons/', status: 'live' },
      { label: 'WASI spike', href: '/docs/architecture/wasi-spike/', status: 'live' },
      { label: 'Contributors', href: '/docs/architecture/contributors/', status: 'live' },
      { label: 'Migration (v1→v2)', href: '/docs/architecture/migration/', status: 'live' },
      { label: 'v1→v2 flag map', href: '/docs/architecture/migrate-v1-v2/', status: 'live' },],
  },
  {
    id: 'guides',
    label: 'Guides',
    homeHref: '/docs/guides/',
    eyebrowPrefix: 'GUIDES',
    titleSuffix: 'Tebako guides',
    entries: [GUIDES_HOME, ...GUIDE_GROUPS.flatMap((g) => g.entries)],
    groups: GUIDE_GROUPS,
  },
  {
    id: 'reference',
    label: 'Reference',
    homeHref: '/docs/reference/',
    eyebrowPrefix: 'REFERENCE',
    titleSuffix: 'Tebako',
    entries: [
      { label: 'Reference home', href: '/docs/reference/', status: 'live' },
      { label: 'tebako CLI', href: '/docs/reference/cli-tebako/', status: 'live' },
      { label: 'tfs CLI', href: '/docs/reference/cli-tfs/', status: 'live' },
      { label: 'tebako-pkg CLI', href: '/docs/reference/cli-tebako-pkg/', status: 'live' },
      { label: 'tebako-shim CLI', href: '/docs/reference/cli-tebako-shim/', status: 'live' },
      { label: 'Environment variables', href: '/docs/reference/environment/', status: 'live' },
      { label: 'Exit codes', href: '/docs/reference/exit-codes/', status: 'live' },
      { label: 'Manifest reference', href: '/docs/reference/manifest/', status: 'live' },
      { label: 'Registry schema', href: '/docs/reference/registry-schema/', status: 'live' },
      { label: 'Runtime coverage', href: '/docs/reference/runtime-coverage/', status: 'live' },
      { label: 'Trust anchor', href: '/docs/reference/trust-anchor/', status: 'live' },
      { label: 'Spec index', href: '/docs/reference/specs/', status: 'live' },
      { label: 'artifact-info schema', href: '/docs/reference/schema-artifact-info/', status: 'live' },
      { label: 'audit-ledger schema', href: '/docs/reference/schema-audit-ledger/', status: 'live' },
      { label: 'layout schema', href: '/docs/reference/schema-layout/', status: 'live' },
      { label: 'package-manifest schema', href: '/docs/reference/schema-package-manifest/', status: 'live' },
      { label: 'payload-manifest schema', href: '/docs/reference/schema-payload-manifest/', status: 'live' },
      { label: 'registry-log schema', href: '/docs/reference/schema-registry-log/', status: 'live' },
      { label: 'runtime-manifest schema', href: '/docs/reference/schema-runtime-manifest/', status: 'live' },
      { label: 'store-config schema', href: '/docs/reference/schema-store-config/', status: 'live' },
      { label: 'tpkg-registry schema', href: '/docs/reference/schema-tpkg-registry/', status: 'live' },
      { label: 'trace-event schema', href: '/docs/reference/schema-trace-event/', status: 'live' },
      { label: 'versions schema', href: '/docs/reference/schema-versions/', status: 'live' },
    ],
  },
]

export function getSection(id: DocsSectionId): DocsSection {
  const sec = DOCS_SECTIONS.find((s) => s.id === id)
  if (!sec) throw new Error(`docs registry: unknown section "${id}"`)
  return sec
}

export interface EntryContext {
  entry: DocsEntry
  index: number
  number: string
  prev: DocsEntry | null
  next: DocsEntry | null
}

export function getEntryContext(id: DocsSectionId, href: string): EntryContext {
  const sec = getSection(id)
  const index = sec.entries.findIndex((e) => e.href === href)
  if (index === -1) {
    throw new Error(
      `docs registry: "${href}" is not registered in section "${id}" — add it to src/config/docs.ts`,
    )
  }
  return {
    entry: sec.entries[index],
    index,
    number: String(index + 1).padStart(2, '0'),
    prev: index > 0 ? sec.entries[index - 1] : null,
    next: index < sec.entries.length - 1 ? sec.entries[index + 1] : null,
  }
}
