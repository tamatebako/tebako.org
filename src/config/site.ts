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

export interface NavItem {
  label: string
  href: string
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Features', href: '/features/' },
  { label: 'Architecture', href: '/architecture/' },
  { label: 'Benchmarks', href: '/benchmarks/' },
  { label: "Who it's for", href: '/who/' },
  { label: 'Docs', href: '/docs/' },
  { label: 'Blog', href: '/blog/' },
  { label: 'FAQ', href: '/faq/' },
  { label: 'About', href: '/about/' },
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
  Resources: [
    { label: 'Blog', href: '/blog/' },
    { label: 'GitHub', href: SITE.github },
    { label: 'Samples', href: SITE.samplesRepo },
    { label: 'Documentation', href: SITE.docs },
    { label: 'Payload catalog', href: '/catalog/' },
    { label: 'Performance', href: '/perf/' },
    { label: 'Compare installs', href: '/compare/' },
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
