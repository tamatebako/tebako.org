# tebako.org — Claude Code Guide

The tebako.org website: Astro 7 (static), Tailwind CSS 4, Vue islands for interactive chrome, AsciiDoc for all content.

## Architecture

Every docs page and blog post is an **AsciiDoc collection entry** (`.adoc` file), rendered through one of three dynamic `[slug]` routes. No docs page is hand-written template code.

```
content                          rendering                    gates (CI)
_docs/architecture/  25 .adoc →  [slug].astro (thin wrapper) → astro check
_docs/guides/        37 .adoc →  [slug].astro (thin wrapper) → vitest
_docs/reference/     20 .adoc →  [slug].astro (thin wrapper) → build
_posts/              35 .adoc →  blog/[slug].astro           → link checker
```

Three deep modules hold the system:

- **`src/config/docs.ts`** — the docs registry: sections, order, labels, hrefs, shipped/planned status. The guides section clusters its entries into labelled `groups` (`Start`, `Package & ship`, `Run safely`, `Air-gap & compliance`, `Agents & tools`); `entries` stays the flat reading order derived from them. Navigation, breadcrumbs, numbering, and prev/next derive from it. `tests/docs-registry.test.ts` asserts its invariants against the filesystem.
- **`src/config/series.ts`** — the blog series registry: a reading order over chapters. An entry is either a whole post (`/blog/<slug>/`) or an anchored chapter inside one (`/blog/<slug>/#<anchor>`) — the three tutorials each carry five chapters in a single article. A post may still declare membership in frontmatter (`series` + `series_post`), and the adoc loader then renders the series box at build time. `tests/series.test.ts` pins every entry to its post file and anchor.
- **`src/content/loaders/adoc-loader.ts`** — converts .adoc to HTML: frontmatter extraction, series-block injection, Asciidoctor conversion. `tests/adoc-loader.test.ts` covers 14 unit tests including the `__tpkg__` emphasis trap.

The machine-readable surface is emitted by `scripts/emit-docs-md.mjs` at build time
from the `astro:build:done` hook in `astro.config.mjs`: a Markdown endpoint at
`/docs/<section>/<slug>.md` for every `_docs/**` page (linked from the page's
`<link rel="alternate" type="text/markdown">`), plus `/llms.txt` and `/llms-full.txt`
listing every docs page. JSON-LD builders live in `src/lib/jsonld.ts`: `Organization`
and `WebSite` on every page through `BaseLayout`, `SoftwareApplication` on the
homepage, `BreadcrumbList` on docs pages, and `FAQPage` on `/faq` (the FAQ entries are
shared in `src/config/faq.ts`). `tests/machine-surface.test.ts` and
`tests/jsonld.test.ts` pin the endpoints, llms.txt coverage, and the JSON-LD blocks.

The payload catalog (`/catalog/`) is a different kind of page: it renders a
checked-in generated data file, never a build-time fetch. `tools/build-catalog.mjs`
fetches the official aggregate registry (tebako-packages/registry), validates and
normalizes it, and writes `src/data/catalog.json` — fail-closed on a malformed
registry, with artifact sizes enriched from the GitHub releases API (degrading to
null sizes, never a failed run). `.github/workflows/catalog.yml` regenerates it on
the registry's `registry-updated` dispatch, daily, and on demand; drift lands by
auto-merging PR. Descriptions and kind presentation are the authored layer in
`src/config/catalog.ts`; `tests/catalog.test.ts` pins the data file's invariants.

The performance covenant page (`/perf/`) is the same pattern pointed at the
benchmark gate. `tools/build-perf.mjs` reads the covenant
(tamatebako/tebako's `benchmarks/covenant.yaml`) and the bench-history branch
(the trend feed plus the per-release verdicts), derives per-cell × triplet ×
release readings with the gate's own selection and worst-leg aggregation, and
writes `src/data/perf.json` — fail-closed on a malformed feed, and fail-closed
when the derived latest release disagrees with the verdict the gate published
(the page and the gate cannot drift). `.github/workflows/perf.yml` regenerates
it on `perf-updated`/`bench-update` dispatches, daily, and on demand; drift
lands by auto-merging PR. Axis presentation is the authored layer in
`src/config/perf.ts`; `tests/perf.test.ts` pins the data file's invariants and
the sparkline geometry.

The runtimes matrix (`/runtimes/`) is the same pattern pointed at the runtime
families. `tools/build-runtimes.mjs` reads the aggregate registry
(tebako-packages/registry's `tpkg-registry.yaml`) and the published runtime
release cards (`<stem>.manifest.json`), derives the newest published version
line per flavor (plain, `-jit`, `-ft`) per runtime payload, one cell per
platform triplet with the capability tokens its card declares, and writes
`src/data/runtimes.json` — fail-closed on a malformed registry, degrading a
cell whose card cannot be read to an unbadged state. `.github/workflows/runtimes.yml`
regenerates it on `registry-updated`, daily, and on demand; drift lands by
auto-merging PR. Labels, the one-line install and probe commands, and the
triplet display labels are the authored layer in `src/config/runtimes.ts`;
`tests/runtimes.test.ts` pins the data file's invariants and the generator's
fixture cases.

The compare page (`/compare/`) renders two generated files: `src/data/compare.json`
(`tools/build-compare.mjs`, the pydata install measurement) and
`src/data/competitive.json` (`tools/build-competitive.mjs`). The competitive
data carries one of two explicit states: `verdict` — the signed competitive
verdict from tamatebako/tebako's `bench-history` branch, with its citation URL,
its sha256 digest (checked against the verdict's own sidecar, fail-closed on a
mismatch) and its rows — or `no-verdict`, the suite's declared facts only (the
families, the mechanisms and their declared isolation posture, the honest
concessions) and never a number. `.github/workflows/competitive.yml`
regenerates it on `bench-update`, daily, and on demand. `src/lib/competitive.ts`
holds the typed access and the formatters; `tests/competitive.test.ts` pins the
data invariants and the generator's fixture cases.

The trust, air-gap, and compliance hubs (`/trust/`, `/airgap/`, `/compliance/`)
are hand-written pages rendered from the authored registry in
`src/config/trust.ts`: the chain of trust, the verify-what-you-downloaded
recipes, the CRA dates and requirement-to-evidence map (the day count is
computed at build time by `src/lib/trust.ts`), and the offline proofs.
`tests/trust-hub.test.ts` pins the links against the filesystem and the nav
entries.

## Writing rules (enforced by CI)

`tests/prose-lint.test.ts` sweeps all content for banned vocabulary and structural violations. The rules:

- **Complete sentences** — no fragments, no staccato ("No Homebrew. No apt.")
- **No smart-ass phrasing** — no "rides the bus", no "three-layer telescope", no "not a vibe"
- **Artifact + action** — "The following command on X outputs Y", not "What a real compile looks like, from the acceptance runs"
- **No dates or provenance meta** — no "from our acceptance runs on 30 August"
- **No internal references** — no spec numbers, no PROGRESS files, no `// source:` comments in visible prose
- **User-relevant only** — describe the system to users, never the project to itself

Scoped exemptions: pre-2026 posts (frozen history), the 404 page's nautical theme, spec citations in docs pages (established provenance style).

## Adding content

**A docs page** (any section):
1. Create `_docs/<section>/<slug>.adoc` with frontmatter: `title`, `description`, optional `heading` and `lede`
2. Add one entry to the matching section in `src/config/docs.ts`
3. `npm test` fails if the entry and the file disagree

Exception: the `_docs/reference/schema-*.adoc` pages are generated twins of
the product repository's `docs/spec/schemas/*.yaml` grammars. Never create or
edit them by hand — `ruby tools/sync-schemas.rb [<product-repo>]` regenerates
them, `--check` is the drift gate (`.github/workflows/schema-sync.yml`), and
each page records its source blob SHA in a `// source:` marker.

**A blog post**:
1. Create `_posts/<date>-<slug>.adoc` with frontmatter: `title`, `date`, `categories`, `author`, `excerpt`
2. For a series post: add `series: <series-id>` and `series_post: <n>`
3. Series boxes are rendered automatically from `src/config/series.ts`

## Known AsciiDoc traps

- `__tpkg__` in inline prose corrupts to `<em>tpkg</em>` (Asciidoctor emphasis pairing). Fix: wrap in `+…+` unconstrained span. Inside code blocks, it renders correctly.
- `|` inside a table cell silently drops the row. Escape as `\|`.
- `image::` macro splits alt text on commas. Use `++++` passthrough `<figure>` for diagrams.
- YAML frontmatter values containing `: ` must use folded `>-` style.

## CSS traps

- The header bar has `backdrop-filter`, which makes it the **containing block for fixed-position descendants**. Any fullscreen overlay rendered inside the header must be `<Teleport to="body">` — but guarded by an `isClient` flag (Astro SSRs islands in isolation; hydrating an unguarded Teleport makes Vue delete the `<header>`).

## Commands

```
npm run dev        # http://localhost:4321
npm run build      # dist/ + Pagefind index
npm run check      # astro check (types/templates)
npm test           # vitest (49 tests)
npm run preview    # serve the production build
npm run catalog        # regenerate src/data/catalog.json from the aggregate registry
npm run catalog:check  # drift gate: committed file vs a fresh regeneration
npm run runtimes       # regenerate src/data/runtimes.json from the registry + release cards
npm run competitive    # regenerate src/data/competitive.json from the suite + published verdict
```

Clear the Astro content cache when debugging loader changes: `rm -rf node_modules/.astro`.
