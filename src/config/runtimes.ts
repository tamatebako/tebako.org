// The /runtimes/ page's authored layer: the display order, the human
// label, the one-line install and probe commands (the spellings the
// guides use), and the deep links per runtime family. The matrix itself
// — version lines, platform cells, capability tags — comes from the
// generated src/data/runtimes.json; a payload missing from this file
// renders with its raw payload name and no commands, nothing breaks.

export interface RuntimeLink {
  label: string
  href: string
}

export interface RuntimeMeta {
  label: string
  blurb: string
  // The exact `tebako install` spelling for this runtime: the engine form
  // for the engines the guides document, the payload-name form otherwise.
  install: string
  // A `tebako run` probe that prints the interpreter's own version, only
  // where the guides document one for the family.
  probe: string | null
  legacy?: boolean
  links: RuntimeLink[]
}

// Display order: the languages a visitor installs first, the variants
// beside their parent engine, the legacy payload name last.
export const RUNTIME_ORDER: string[] = [
  'ruby',
  'python',
  'node',
  'bun',
  'openjdk',
  'openjdk-graalvm',
  'jruby',
  'truffleruby',
  'truffleruby-jvm',
  'php',
  'julia',
  'r',
  'dotnet',
  'tebako-runtime-python',
]

const CHOOSE = { label: 'Choose and use a runtime', href: '/docs/guides/choose-runtime/' }
const OWN = { label: "A runtime's own commands", href: '/docs/guides/runtimes/' }
const CAPS = { label: 'Runtime capabilities & JIT policy', href: '/docs/guides/runtime-capabilities/' }
const COVERAGE = { label: 'Runtime coverage matrix', href: '/docs/reference/runtime-coverage/' }

export const RUNTIME_META: Record<string, RuntimeMeta> = {
  ruby: {
    label: 'Ruby (MRI)',
    blurb:
      'The MRI Ruby interpreter and its environment image. The loader picks ZJIT on Ruby 4.1 and newer and YJIT on 3.1 through 4.0 unless the environment or the payload says otherwise.',
    install: 'tebako install ruby',
    probe: 'tebako run ruby --version',
    links: [CHOOSE, { label: 'JIT across runtimes', href: '/docs/guides/ruby-jit/' }, OWN, CAPS],
  },
  python: {
    label: 'Python (CPython)',
    blurb:
      'The CPython interpreter and its environment image, with the console scripts the build staged. The -jit and -ft flavor lines publish beside the plain line as their own rows.',
    install: 'tebako install python',
    probe: 'tebako run python --version',
    links: [
      CHOOSE,
      { label: 'Free-threaded Python', href: '/docs/guides/python-free-threaded/' },
      { label: 'JIT across runtimes', href: '/docs/guides/ruby-jit/' },
      OWN,
    ],
  },
  node: {
    label: 'Node.js',
    blurb:
      'The Node.js interpreter and its environment image. The image declares node, npm, npx, and corepack; the package-manager commands are not declared on Windows.',
    install: 'tebako install node',
    probe: 'tebako run node --version',
    links: [CHOOSE, OWN, { label: 'Agent tool cookbook', href: '/docs/guides/agent-cookbook/' }],
  },
  bun: {
    label: 'Bun',
    blurb: 'The Bun interpreter and its environment image, declaring bun and bunx.',
    install: 'tebako install bun',
    probe: 'tebako run bun --version',
    links: [CHOOSE, OWN],
  },
  openjdk: {
    label: 'Java (Temurin)',
    blurb:
      'The Eclipse Temurin build of OpenJDK and its environment image, published on every platform triplet. The java engine also accepts the GraalVM distribution below.',
    install: 'tebako install java',
    probe: 'tebako run java --version',
    links: [CHOOSE, OWN],
  },
  'openjdk-graalvm': {
    label: 'Java (GraalVM)',
    blurb:
      'The GraalVM Community Edition JDK and its environment image on the platforms its upstream publishes: Linux x86-64, macOS arm64, macOS x86-64, and Windows x86-64.',
    install: 'tebako install openjdk-graalvm',
    probe: null,
    links: [CHOOSE, OWN],
  },
  jruby: {
    label: 'JRuby',
    blurb: 'The JRuby runtime: Ruby on the JVM, listed under the ruby engine family.',
    install: 'tebako install jruby',
    probe: null,
    links: [CHOOSE, OWN],
  },
  truffleruby: {
    label: 'TruffleRuby (native)',
    blurb:
      'The TruffleRuby runtime, native build. Its published legs wait on two upstream fixes, so the matrix shows three platforms today.',
    install: 'tebako install truffleruby',
    probe: null,
    links: [CHOOSE, OWN],
  },
  'truffleruby-jvm': {
    label: 'TruffleRuby (JVM)',
    blurb: 'The TruffleRuby runtime, JVM build, published on macOS arm64 and Linux x86-64 (glibc).',
    install: 'tebako install truffleruby-jvm',
    probe: null,
    links: [CHOOSE, OWN],
  },
  php: {
    label: 'PHP',
    blurb:
      'The CLI interpreter, built from the php.net release tarballs. The -jit flavor line carries the OPcache tracing JIT and publishes on the same POSIX legs as the plain line.',
    install: 'tebako install php',
    probe: 'tebako run php --version',
    links: [CHOOSE, { label: 'JIT across runtimes', href: '/docs/guides/ruby-jit/' }, OWN],
  },
  julia: {
    label: 'Julia',
    blurb: 'Julia, repacked from the official julialang.org prebuilt archive.',
    install: 'tebako install julia',
    probe: 'tebako run julia --version',
    links: [CHOOSE, OWN],
  },
  r: {
    label: 'R',
    blurb: 'An Rscript-semantics runner built from CRAN source for headless pipelines.',
    install: 'tebako install r',
    probe: "tebako run r -e 'cat(R.version.string, \"\\n\")'",
    links: [CHOOSE, OWN],
  },
  dotnet: {
    label: '.NET',
    blurb: "The .NET SDK muxer, repacked from Microsoft's per-RID SDK builds.",
    install: 'tebako install dotnet',
    probe: 'tebako run dotnet --info',
    links: [CHOOSE, OWN],
  },
  'tebako-runtime-python': {
    label: 'Python (legacy payload name)',
    blurb:
      'The legacy payload name of the CPython runtime. Its published rows stay installable, and new work resolves the python payload.',
    install: 'tebako install tebako-runtime-python',
    probe: null,
    legacy: true,
    links: [CHOOSE, COVERAGE],
  },
}

// The capability badge labels, in the generator's vocabulary order.
export const CAPABILITY_LABELS: Record<string, string> = {
  zjit: 'zjit',
  yjit: 'yjit',
  jit: 'jit',
  free_threaded: 'free_threaded',
  musl: 'musl',
  sdk: 'sdk',
  windows_signed: 'windows_signed',
}

export const CAPABILITY_BLURB: Record<string, string> = {
  zjit: 'Ruby ZJIT is available on the interpreter and the loader selects it as the default JIT.',
  yjit: 'Ruby YJIT is available on the interpreter and the loader selects it as the default JIT when ZJIT is not declared.',
  jit: 'The interpreter carries its own JIT and turns it on by default (a Python or PHP -jit line).',
  free_threaded: 'The interpreter was built with the free-threaded option (a Python -ft line) and follows PYTHON_GIL at run time.',
  musl: 'The leg targets or links the musl C library.',
  sdk: 'The release carries the platform development SDK.',
  windows_signed: 'The Windows executable carries the platform signature.',
}

// The platform axis labels, keyed by the canonical triplet the data
// file carries. A triplet missing here renders as its raw string.
export const TRIPLET_AXIS_LABELS: Record<string, string> = {
  'aarch64-macos': 'macOS arm64',
  'x86_64-macos': 'macOS x86-64',
  'x86_64-linux-gnu': 'Linux x86-64 glibc',
  'aarch64-linux-gnu': 'Linux arm64 glibc',
  'x86_64-linux-musl': 'Linux x86-64 musl',
  'aarch64-linux-musl': 'Linux arm64 musl',
  'x86_64-windows-ucrt': 'Windows x86-64',
  'aarch64-windows-ucrt': 'Windows arm64',
}

// The guides the page's footer points at, beside the per-runtime links.
export const RUNTIMES_GUIDES: RuntimeLink[] = [
  CHOOSE,
  OWN,
  CAPS,
  { label: 'JIT across runtimes', href: '/docs/guides/ruby-jit/' },
  { label: 'Free-threaded Python', href: '/docs/guides/python-free-threaded/' },
  { label: 'Install tebako', href: '/docs/guides/install/' },
  { label: 'Payload catalog', href: '/catalog/' },
  COVERAGE,
  { label: 'Trust hub', href: '/trust/' },
]
