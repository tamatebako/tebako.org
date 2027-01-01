// The perf page's authored layer: axis presentation for the benchmark
// covenant's cells. The machine-readable data lives in the generated
// src/data/perf.json — this file is the human layer on top: what each
// axis measures and in which order the page walks them. An axis
// missing here renders with its raw name and no blurb; nothing breaks.

export interface AxisMeta {
  label: string
  blurb: string
}

// The covenant's cell order, grouped: what a user feels first, what a
// packager repeats last.
export const AXIS_ORDER = [
  'first-response',
  'boot-to-entry',
  'boot-bytes',
  'steady',
  'compile',
  'filesystem',
  'concurrency',
  'mmap-heavy',
  'mounted-vs-native',
  'memory',
  'teardown',
  'update-bytes',
  'store-size',
  'author-loop',
] as const

export const AXIS_META: Record<string, AxisMeta> = {
  'first-response': {
    label: 'First response',
    blurb:
      'The wrapper, mount, and interpreter boot a user feels once per dispatch, cold store and warm. The budget is absolute: against a fast native baseline the fixed cost is the measurement, not a ratio.',
  },
  'boot-to-entry': {
    label: 'Boot to entry',
    blurb:
      'The time from dispatch to the payload\'s first output, cold store and warm. Where first response measures a whole run, this axis isolates its front: everything up to the first byte the entrypoint produces.',
  },
  'boot-bytes': {
    label: 'Boot bytes',
    blurb:
      'The wire bytes a lazy mount fetches from the remote image before the interpreter handoff. A startup list in the payload names the blocks the boot phase needs; this axis reads what those bytes cost before any payload code runs.',
  },
  steady: {
    label: 'Steady state',
    blurb:
      'Compute and sequential-read throughput against the same interpreter installed on the system. The workloads run long enough that the fixed boot cost amortizes away; what remains is a property of tebako, not of the runner.',
  },
  compile: {
    label: 'Warm compile',
    blurb:
      'A compile-class workload — the metanorma document suite — run warm against the same suite packed by the v1 toolchain. The bound is a floor: the current runtime must never compile slower than the world it replaced.',
  },
  filesystem: {
    label: 'Filesystem',
    blurb:
      'The per-call cost of routing file operations through the mount, measured by walking the runtime\'s own tree. The bound records the measured worst leg with headroom; the gate trips on regression, never on the architecture\'s honest cost.',
  },
  concurrency: {
    label: 'Concurrency',
    blurb:
      'The same tree walk as the filesystem axis, asked by sixteen threads at once and read against the native interpreter. The shim\'s routing layer and the store are the shared state; the bound is a first-calibration bound in the single-way filesystem class.',
  },
  'mmap-heavy': {
    label: 'Mapped reads',
    blurb:
      'A read-heavy sweep through the POSIX mmap tier, against the same interpreter mapping the file from the host path. The ratio is what the mapped extent path costs relative to the host page cache path.',
  },
  'mounted-vs-native': {
    label: 'Mounted vs native',
    blurb:
      'A standard-library workload executed from the mounted runtime image, against the same interpreter installed on the system. The bound records the measured worst leg with headroom; the ratio is the cost of running real interpreter code through the mount.',
  },
  memory: {
    label: 'Memory',
    blurb:
      'The resident set the mount machinery carries at steady state, as an absolute peak across every workload leg.',
  },
  teardown: {
    label: 'Teardown',
    blurb:
      'The lifecycle pair: the exit tail a finished dispatch shows, and exec-cache materialization measured against whole-image extraction of the same runtime.',
  },
  'update-bytes': {
    label: 'Update bytes',
    blurb:
      'The share of a new image that an update transfers: delta bytes over new-image bytes, for a small version bump of a large payload. The figure comes from an incremental re-press against the previous pressed artifact.',
  },
  'store-size': {
    label: 'Store size',
    blurb:
      'The local store\'s resident bytes against the authored size budget, after the set of installs a run performs. Eviction keeps pinned versions and each name\'s newest version; this axis reads whether the budget holds without trading them away.',
  },
  'author-loop': {
    label: 'The author loop',
    blurb:
      'The press-and-run cycle a packager repeats while working: re-pressing an unchanged project, and the first execution of a pressed package, warm store.',
  },
}

// The last-N readings the page renders per triplet; the data file
// carries the full published window.
export const TREND_READING_CAP = 12
