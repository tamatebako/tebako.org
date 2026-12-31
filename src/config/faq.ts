// FAQ entries are shared by the FAQ page and its FAQPage JSON-LD block.
export interface FaqEntry {
  q: string
  a: string
  // Plain-text rendering of `a` for the FAQPage JSON-LD block (no markup).
  text?: string
}

const code = (s: string) =>
  `<code class="rounded bg-[var(--tb-c-divider)] px-1.5 py-0.5 font-[var(--font-mono)] text-[0.85em] text-[var(--tb-c-accent)]">${s}</code>`

export const FAQS: FaqEntry[] = [
  {
    q: 'What is Tebako?',
    a: `Tebako is a packaging and loading ecosystem. It packages any payload — applications, data, fonts, native tools, runtimes themselves — into mountable images that stitch into single executables or install through registries you host. Ruby is the first runtime instance; the loader neither knows nor cares what language it starts.`,
  },
  {
    q: 'Is it only for Ruby?',
    a: `No — Ruby is simply first. The architecture is generic across four axes: any runtime, any platform, any payload, any composition. Runtime factories publish Ruby 3.1 through 4.0, CPython 3.11 through 3.14, Node.js, Bun, Java on OpenJDK and GraalVM, JRuby, TruffleRuby, PHP, Julia, R, and .NET; the runtime coverage matrix at /docs/reference/runtime-coverage/ lists every published version line and platform.`,
  },
  {
    q: 'What platforms does it support?',
    a: `Eight platform triplets: aarch64 and x86_64 macOS, x86_64 and aarch64 Linux (gnu and musl), and x86_64 and aarch64 Windows (UCRT). Native-extension payloads press per triplet; pure-language payloads can ship as one universal image.`,
  },
  {
    q: 'How does it work?',
    a: `A package is up to three parts glued by a trailer at the end of the file: a small Rust loader, a runtime (the interpreter executable plus its environment image), and your payload images. At run time the images mount in-process through a virtual filesystem — they are never extracted — and the driver hands control to your entrypoint.`,
  },
  {
    q: 'What does my user have to install?',
    a: `Nothing but the package. A lean package resolves its runtime on first run: it downloads once into the machine-wide cache at ${code('~/.tebako')}, sha256-verified, and every package on the machine shares it. A fat package carries the runtime inside and resolves nothing. Either way: download it and run it.`,
    text: `Nothing but the package. A lean package resolves its runtime on first run: it downloads once into the machine-wide cache at ~/.tebako, sha256-verified, and every package on the machine shares it. A fat package carries the runtime inside and resolves nothing. Either way: download it and run it.`,
  },
  {
    q: 'How big is a package?',
    a: `The loader is size-gated under 3 MB per platform in CI. A lean package adds only your payload image on top of that — the runtime is shared per machine instead of duplicated inside every binary, so the per-app size stops carrying the world.`,
  },
  {
    q: 'Can I package web apps like Rails or Sinatra?',
    a: `Yes. Tebako packages any Ruby application, including web frameworks — the entire gem dependency tree, native extensions, and assets travel inside the payload image. Declarative jails control what host files the running app can see.`,
  },
  {
    q: 'How is Tebako different from Docker?',
    a: `Docker images need a daemon, a registry, and kernel namespaces. A tebako package is a file; the runtime is a directory in a cache; isolation is a user-space filesystem jail declared per run. No background service, no root, nothing left running.`,
  },
  {
    q: 'Is it free and open source?',
    a: 'Yes. Tebako is open source under the BSD-2-Clause license, maintained by Ribose and the tamatebako organization on GitHub. Contributions are welcome.',
  },
  {
    q: 'What does the name mean?',
    a: 'Tebako (手箱) is short for tamatebako (玉手箱) — the legendary treasure box from the Japanese folktale of Urashima Tarō. Just as the box protected something precious, Tebako protects and carries your software. Read the full story on our About page.',
  },
]
