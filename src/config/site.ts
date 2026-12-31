export const SITE = {
  name: 'Tebako',
  title: 'Tebako — The treasure box for applications',
  description:
    'Tebako packages applications into self-contained, cross-platform executables. One file, zero dependencies, every platform, any runtime.',
  url: 'https://www.tebako.org',
  tagline: 'The treasure box for applications.',
  github: 'https://github.com/tamatebako/tebako',
  samplesRepo: 'https://github.com/tamatebako/tebako-samples',
  docs: '/docs/',
  contactEmail: 'open.source@ribose.com',
  legal: {
    name: 'Ribose Group Inc.',
    tos: '/terms/',
    privacy: '/privacy/',
  },
}

export interface NavChild {
  label: string
  href: string
  description?: string
}

export interface NavItem {
  label: string
  href: string
  children?: NavChild[]
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Product',
    href: '/features/',
    children: [
      {
        label: 'Why tebako',
        href: '/features/',
        description: 'The six capabilities every package shares.',
      },
      {
        label: 'Runtimes',
        href: '/runtimes/',
        description: 'Every published runtime line and platform, with capability tags.',
      },
      {
        label: 'Compare',
        href: '/compare/',
        description: 'Measured installs and the competitive benchmark verdict.',
      },
      {
        label: 'Trust',
        href: '/trust/',
        description: 'The trust chain, verify what you downloaded, and the CRA map.',
      },
      {
        label: 'Air-gap',
        href: '/airgap/',
        description: 'Offline bundles, profiles, and the verifier for isolated sites.',
      },
      {
        label: 'Compliance',
        href: '/compliance/',
        description: 'The compliance bundle, SBOM, OpenVEX, and the CRA evidence map.',
      },
    ],
  },
  {
    label: 'Solutions',
    href: '/who/',
    children: [
      {
        label: 'For app teams',
        href: '/for/apps/',
        description: 'One signed file per OS, runtime fetched once per machine.',
      },
      {
        label: 'For platform teams',
        href: '/for/platform/',
        description: 'Signed runtimes in a shared store with jails and audit.',
      },
      {
        label: 'For agents',
        href: '/for/agents/',
        description: 'One-liner tools behind an MCP gateway with per-call bounds.',
      },
      {
        label: 'For government & air-gap',
        href: '/for/government/',
        description: 'Profiles, a signed completion certificate, and an offline verifier.',
      },
    ],
  },
  { label: 'Docs', href: '/docs/' },
  { label: 'Blog', href: '/blog/' },
  { label: 'GitHub', href: SITE.github },
]

export const FOOTER_LINKS = {
  Project: [
    { label: 'Features', href: '/features/' },
    { label: 'Architecture', href: '/architecture/' },
    { label: 'Benchmarks', href: '/benchmarks/' },
    { label: "Who it's for", href: '/who/' },
    { label: 'FAQ', href: '/faq/' },
    { label: 'About', href: '/about/' },
  ],
  Solutions: [
    { label: 'For app teams', href: '/for/apps/' },
    { label: 'For platform teams', href: '/for/platform/' },
    { label: 'For agents', href: '/for/agents/' },
    { label: 'For government & air-gap', href: '/for/government/' },
  ],
  Resources: [
    { label: 'Blog', href: '/blog/' },
    { label: 'GitHub', href: SITE.github },
    { label: 'Samples', href: SITE.samplesRepo },
    { label: 'Documentation', href: SITE.docs },
    { label: 'Runtimes', href: '/runtimes/' },
    { label: 'Compare', href: '/compare/' },
    { label: 'Trust', href: '/trust/' },
    { label: 'Air-gap', href: '/airgap/' },
    { label: 'Compliance', href: '/compliance/' },
    { label: 'Payload catalog', href: '/catalog/' },
    { label: 'Performance', href: '/perf/' },
    { label: 'Reproducibility', href: '/reproducibility/' },
    { label: 'Version catalog', href: '/versions/' },
    { label: 'The Tebako Volume', href: '/book/' },
    { label: "Running code you don't trust", href: '/docs/guides/untrusted-code/' },
  ],
  Community: [
    { label: 'Report an issue', href: `${SITE.github}/issues` },
    { label: 'Ribose Inc.', href: 'https://www.ribose.com' },
    { label: 'Terms of Service', href: SITE.legal.tos },
    { label: 'Privacy Policy', href: SITE.legal.privacy },
  ],
}
