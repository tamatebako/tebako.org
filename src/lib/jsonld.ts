import { SITE } from '../config/site'

export interface JsonLdNode {
  '@context': string
  '@type': string
  [key: string]: unknown
}

const CONTEXT = 'https://schema.org'

export interface BreadcrumbItem {
  name: string
  url: string
}

export interface FaqItem {
  q: string
  a: string
}

function absolute(pathOrUrl: string): string {
  return new URL(pathOrUrl, SITE.url).toString()
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function organizationJsonLd(): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'Organization',
    name: SITE.name,
    url: absolute('/'),
    logo: absolute('/web-app-manifest-512x512.png'),
    description: SITE.description,
    sameAs: [SITE.github],
    parentOrganization: {
      '@type': 'Organization',
      name: SITE.legal.name,
      url: 'https://www.ribose.com',
    },
  }
}

export function websiteJsonLd(): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'WebSite',
    name: SITE.name,
    url: absolute('/'),
    description: SITE.description,
    publisher: { '@type': 'Organization', name: SITE.name, url: absolute('/') },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE.url}/?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }
}

export function softwareApplicationJsonLd(): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'SoftwareApplication',
    name: SITE.name,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'macOS, Linux, Windows',
    license: 'https://opensource.org/licenses/BSD-2-Clause',
    description: SITE.description,
    url: absolute('/'),
    downloadUrl: `${SITE.github}/releases`,
    isAccessibleForFree: true,
    publisher: { '@type': 'Organization', name: SITE.name, url: absolute('/') },
  }
}

export function breadcrumbListJsonLd(items: BreadcrumbItem[]): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absolute(item.url),
    })),
  }
}

export function faqPageJsonLd(faqs: FaqItem[]): JsonLdNode {
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: stripHtml(faq.a),
      },
    })),
  }
}
