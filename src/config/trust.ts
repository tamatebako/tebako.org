// The trust hub's authored layer: the chain of trust as the hub tells
// it, the verify-what-you-downloaded commands (the spellings the guides
// publish), the CRA dates and the requirement-to-evidence map, and the
// offline proofs an isolated site can run. The regulatory dates and the
// shipped/planned status of each row are the only authored facts here;
// the day counts are computed at build time by src/lib/trust.ts and the
// deep links resolve through tests/trust-hub.test.ts.

export interface HubLink {
  label: string
  href: string
}

export interface TrustStep {
  title: string
  proves: string
  body: string
  links: HubLink[]
}

export const TRUST_CHAIN: TrustStep[] = [
  {
    title: 'Root of trust',
    proves: 'The signing keys in the rest of the chain belong to the project.',
    body:
      'Every signed tebako artifact verifies against a tamatebako root key. The root anchor is embedded in the tools at build time, so the tools compare fingerprints on the operator\'s behalf, and the armored public key is published at a stable URL. The certifying primary stays offline.',
    links: [
      { label: 'The trust anchor', href: '/docs/reference/trust-anchor/' },
      { label: 'tebako-key.asc', href: '/.well-known/tebako-key.asc' },
    ],
  },
  {
    title: 'Signing subkeys: classical and post-quantum arms',
    proves: 'Who made these exact bytes.',
    body:
      'The root certifies two signing arms: a classical Ed25519 subkey that makes every `.asc` signature, and a composite ML-DSA-65+Ed25519 subkey that makes the `.pqc.asc` arm. Release signing runs keyless: a signing-enabled release job proves its short-lived identity to the signing authority per request, and a consumer verifies the signature against the published root without contacting that authority.',
    links: [
      { label: 'Chain of trust', href: '/docs/architecture/chain-of-trust/' },
      { label: 'Trust anchor', href: '/docs/reference/trust-anchor/' },
    ],
  },
  {
    title: 'Per-asset digest sidecars',
    proves: 'The bytes you hold are the bytes the registry names.',
    body:
      'Next to every cached and every released asset sits a `.sha256` sidecar, and the sidecar itself is authenticated by a detached `.sha256.asc` (plus its `.pqc.asc` on an armed line). Installation downloads to a temporary path, hashes the bytes against the registry-published digest, and only then renames the file into place. A mismatch installs nothing. Runs never re-verify, which is what keeps a run fast.',
    links: [
      { label: 'Verify integrity', href: '/docs/guides/verify/' },
      { label: 'The store', href: '/docs/architecture/store/' },
    ],
  },
  {
    title: 'Detached signature arms',
    proves: 'A key in the root chain signed these exact bytes, classically and post-quantum.',
    body:
      'A release carries `<asset>.asc` beside the classical arm and `<asset>.pqc.asc` beside the post-quantum arm. Every declared arm is verified fail closed: an arm that cannot be fetched, an invalid signature, and a signer outside the trusted set each have a named exit code. An unsigned artifact stays first-class with a warning until `TEBAKO_REQUIRE_SIGNED=1` makes it fail closed.',
    links: [
      { label: 'Verify integrity', href: '/docs/guides/verify/' },
      { label: 'Trust anchor', href: '/docs/reference/trust-anchor/' },
    ],
  },
  {
    title: 'CycloneDX SBOM',
    proves: 'The component inventory the producer recorded for these bytes.',
    body:
      'Each payload, runtime executable, and runtime environment image ships a CycloneDX 1.6 bill of materials (`<stem>.cdx.json`) beside its own signature, and the compliance bundle carries one SBOM per subject. Any scanner that reads CycloneDX can check it against an advisory database independently of the producer.',
    links: [
      { label: 'CRA compliance & article map', href: '/docs/guides/compliance/' },
      { label: 'Runtime manifest schema', href: '/docs/reference/schema-runtime-manifest/' },
    ],
  },
  {
    title: 'Build provenance',
    proves: 'The named workflow in the named repository, at the named ref, built the artifact whose digest it names.',
    body:
      'Release workflows emit SLSA Provenance v1 in-toto statements for every release asset into the GitHub attestation store. Verify one with `gh attestation verify` and compare the subject digest it reports against the value in the `.sha256` sidecar; a missing or malformed attestation fails the lookup.',
    links: [
      { label: 'CRA compliance & article map', href: '/docs/guides/compliance/' },
      { label: 'Build reproducibility', href: '/docs/architecture/build-reproducibility/' },
    ],
  },
  {
    title: 'Verdicts',
    proves: 'What was verified, with which inputs, and with which evidence digests — re-checkable offline.',
    body:
      'Reproducibility, compliance, and benchmark results are published as signed verdicts, each with its own `.sha256` sidecar and classical and post-quantum arms. A verdict is re-checked offline with `tebako audit evidence verify` or the standalone `tebako-verify verdict`, and the reproducibility record is rendered on this site.',
    links: [
      { label: 'Signed verification verdicts', href: '/docs/guides/evidence-verdicts/' },
      { label: 'The reproducibility record', href: '/reproducibility/' },
    ],
  },
]

export interface VerifyRecipe {
  id: string
  title: string
  when: string
  lines: string[]
  links: HubLink[]
}

// The verify-what-you-downloaded quickstart. Every command is the
// spelling a guide publishes.
export const VERIFY_RECIPES: VerifyRecipe[] = [
  {
    id: 'sidecar',
    title: 'Check the digest sidecar',
    when: 'Any downloaded asset, before anything else.',
    lines: [
      '# compare the bytes against the sidecar the release published',
      '$ shasum -a 256 -c metanorma-1.19.2-macos-arm64.tfs.sha256   # macOS',
      '$ sha256sum -c metanorma-1.19.2-macos-arm64.tfs.sha256      # Linux',
    ],
    links: [
      { label: 'Verify integrity', href: '/docs/guides/verify/' },
      { label: 'Trust anchor', href: '/docs/reference/trust-anchor/' },
    ],
  },
  {
    id: 'package',
    title: 'Verify a package you already have',
    when: 'A pressed package or a bare image, with a tebako installation.',
    lines: [
      '# re-run the checks now and print the trust lines',
      '$ tebako inspect --verify ./myapp',
      '# validate the package trailers',
      '$ tebako-pkg validate ./myapp',
    ],
    links: [
      { label: 'Verify integrity', href: '/docs/guides/verify/' },
      { label: 'info & inspect', href: '/docs/guides/info-inspect/' },
    ],
  },
  {
    id: 'signature',
    title: 'Verify the detached signature offline',
    when: 'No network and no store: the standalone verifier.',
    lines: [
      '# both declared arms must verify against the trusted key set',
      '$ tebako-verify signature --keyring publisher.asc ./myapp',
      '# or, against the release root keys',
      '$ tebako-pkg verify metanorma-1.19.2-macos-arm64.tfs',
    ],
    links: [
      { label: 'Verify on the receiving side', href: '/docs/guides/tebako-verify/' },
      { label: 'Verify integrity', href: '/docs/guides/verify/' },
    ],
  },
  {
    id: 'provenance',
    title: 'Verify the build provenance',
    when: 'The machine can reach the GitHub attestation store.',
    lines: [
      '$ gh attestation verify metanorma-1.19.2-macos-arm64.cdx.json \\',
      '    --repo tebako-packages/metanorma',
    ],
    links: [
      { label: 'CRA compliance & article map', href: '/docs/guides/compliance/' },
      { label: 'Trust anchor', href: '/docs/reference/trust-anchor/' },
    ],
  },
  {
    id: 'compliance',
    title: 'Verify a compliance bundle',
    when: 'One signed directory holding the SBOM, provenance, advisory snapshot, VEX, and reproducibility record.',
    lines: [
      '$ sha256sum -c tebako-compliance-<version>.tar.gz.sha256',
      '$ TEBAKO_HOME=/tmp/audit tebako keys import <signer-public-key.asc>',
      '$ TEBAKO_HOME=/tmp/audit tebako compliance verify tebako-compliance-<version>.tar.gz',
      '# or, with no tebako installation at all',
      '$ tebako-verify compliance compliance.tar.gz --anchors anchors/',
    ],
    links: [
      { label: 'Build a compliance bundle', href: '/docs/guides/compliance-bundle/' },
      { label: 'Verify on the receiving side', href: '/docs/guides/tebako-verify/' },
    ],
  },
  {
    id: 'verdict',
    title: 'Verify a signed verdict',
    when: 'A reproducibility, compliance, or benchmark verdict.',
    lines: [
      '$ tebako audit evidence verify repro.verdict.json',
      '$ tebako-verify verdict verdict.json --anchors anchors/',
    ],
    links: [
      { label: 'Signed verification verdicts', href: '/docs/guides/evidence-verdicts/' },
      { label: 'Verify on the receiving side', href: '/docs/guides/tebako-verify/' },
    ],
  },
]

// The EU Cyber Resilience Act dates the compliance hub counts from.
export interface CraDate {
  id: string
  label: string
  iso: string
  display: string
  note: string
}

export const CRA_DATES: CraDate[] = [
  {
    id: 'reporting',
    label: 'Reporting obligations apply',
    iso: '2026-09-11',
    display: '11 September 2026',
    note:
      'Vulnerability and incident reporting under Article 14 applies to every software manufacturer placing a product on the EU market.',
  },
  {
    id: 'full',
    label: 'Full application',
    iso: '2027-12-11',
    display: '11 December 2027',
    note:
      'Every remaining obligation applies from this date: the essential requirements, the technical documentation, the software bill of materials, the conformity assessment, and the declaration of conformity — including for products already on the market.',
  },
]

export type EvidenceStatus = 'shipped' | 'planned'

export interface EvidenceRow {
  requirement: string
  produces: string
  status: EvidenceStatus
  guide: HubLink
  verify: string | null
  issue: string | null
}

// The requirement-to-evidence map: what tebako produces for a CRA
// evidence file today, and the two rows that are planned.
export const CRA_EVIDENCE_MAP: EvidenceRow[] = [
  {
    requirement: 'Annex I, Part II, point (1); Article 13(24) and 13(25) — software bill of materials',
    produces:
      'tebako compliance bundle and tebako sbom emit CycloneDX 1.6 sbom.cdx.json plus one sbom.<role>.cdx.json per additional subject, with package URLs, component identities, and digests.',
    status: 'shipped',
    guide: { label: 'CRA compliance & article map', href: '/docs/guides/compliance/' },
    verify: 'tebako compliance verify <bundle>',
    issue: null,
  },
  {
    requirement: 'Annex I, Part II, points (2), (4), (5), (6); Article 13(6) to 13(8) — vulnerability handling and disclosure',
    produces:
      'advisories/advisory-ledger.yaml snapshots the advisories and vex.json states affected, not_affected, or under_investigation per component and pin with a mechanical justification. On an isolated site, tebako advisory bundle, apply, and verify carry the refresh across the gap and fail by name when the snapshot is stale.',
    status: 'shipped',
    guide: { label: 'Build a compliance bundle', href: '/docs/guides/compliance-bundle/' },
    verify: 'tebako advisory verify --max-age 30',
    issue: null,
  },
  {
    requirement: 'Article 13(12) and Article 31 with Annex VII — technical documentation',
    produces:
      'One signed compliance bundle: compliance.json, provenance.intoto.json, reproducibility.json, the signature arms under signatures/, and a README.txt carrying the exact offline verification commands.',
    status: 'shipped',
    guide: { label: 'Build a compliance bundle', href: '/docs/guides/compliance-bundle/' },
    verify: 'tebako compliance verify <bundle>',
    issue: null,
  },
  {
    requirement: 'Article 13(21) — corrective measures, withdrawal, or recall',
    produces:
      'Signed quarantined and yanked registry rows carrying the reason, advisory IDs, and replacement; consumers resolve around the bad version and journal the skip or refusal.',
    status: 'shipped',
    guide: { label: 'Yank & quarantine', href: '/docs/guides/yank-quarantine/' },
    verify: null,
    issue: null,
  },
  {
    requirement: 'Article 14 — reporting obligations',
    produces:
      'Retained evidence a vendor can cite in its early-warning, notification, and final-report process: the audit ledger, tebako audit export, and tebako audit evidence verify. The reporting act and its deadlines remain the vendor\'s.',
    status: 'shipped',
    guide: { label: 'Audit ledger & telemetry', href: '/docs/guides/audit/' },
    verify: 'tebako audit evidence verify <verdict>',
    issue: null,
  },
  {
    requirement: 'Receiving-side proof — a checklist answered on an isolated host',
    produces:
      'A declarative configuration profile baked into the bundle, a signed package completion certificate answering a checklist, and the standalone verifier that re-checks it with no installation, no network, and no store.',
    status: 'shipped',
    guide: { label: 'Air-gap government receiving', href: '/docs/guides/airgap-govt/' },
    verify: 'tebako-verify certificate app-completion.tar.gz --anchors anchors/',
    issue: null,
  },
  {
    requirement: 'Annex VII technical-documentation pack and a requirement-to-evidence map',
    produces:
      'A machine-readable map naming, for each Annex I essential requirement, the artifact and digest that proves it, beside the Annex VII sections and an Article 14 timeline record. Planned in the product repository.',
    status: 'planned',
    guide: { label: 'CRA compliance & article map', href: '/docs/guides/compliance/' },
    verify: null,
    issue: 'https://github.com/tamatebako/tebako/issues/1424',
  },
  {
    requirement: 'CNSA 2.0 signature profile and a cryptography bill of materials (CBOM)',
    produces:
      'An ML-DSA-87 signature profile, a post-quantum-only verification policy, and a CycloneDX CBOM. Today every signed release carries composite ML-DSA-65+Ed25519 beside the classical Ed25519 arm. Planned in the product repository.',
    status: 'planned',
    guide: { label: 'The trust anchor', href: '/docs/reference/trust-anchor/' },
    verify: null,
    issue: 'https://github.com/tamatebako/tebako/issues/1425',
  },
]

export interface OfflineProof {
  title: string
  body: string
  command: string | null
  links: HubLink[]
}

// What an isolated site can prove about a delivery with no network.
export const OFFLINE_PROOFS: OfflineProof[] = [
  {
    title: 'A package completion certificate',
    body:
      'A checklist answered by a signed certificate: every check row passes, every evidence copy hashes to its recorded digest, and each classical and post-quantum arm verifies against the trust anchors you supply.',
    command: 'tebako-verify certificate app-completion.tar.gz --anchors anchors/',
    links: [{ label: 'Air-gap government receiving', href: '/docs/guides/airgap-govt/' }],
  },
  {
    title: 'A compliance bundle',
    body:
      'The manifest, every evidence digest, subject and SBOM agreement, provenance coverage, the advisory snapshot and its mechanical VEX derivation, the reproducibility record, and every signature arm.',
    command: 'tebako-verify compliance compliance.tar.gz --anchors anchors/',
    links: [{ label: 'Build a compliance bundle', href: '/docs/guides/compliance-bundle/' }],
  },
  {
    title: 'The bundle itself',
    body:
      'BUNDLE.yaml and BUNDLE.files.yaml hash every file, match every size and symlink target, refuse a missing or extra file, and re-check every payload image and runtime artifact against its digest marker.',
    command: 'tebako-verify bundle app-bundle.tar.gz --anchors anchors/',
    links: [{ label: 'Air-gapped distribution', href: '/docs/guides/airgap/' }],
  },
  {
    title: 'The standalone verifier binary',
    body:
      'Check the verifier you carry across the gap before you trust its answers: its digest against the sidecar, then its detached signature against the publisher key.',
    command: 'tebako-verify signature --keyring publisher.asc tebako-verify-<version>-<platform>',
    links: [{ label: 'Verify on the receiving side', href: '/docs/guides/tebako-verify/' }],
  },
  {
    title: 'VEX and advisory freshness',
    body:
      'An advisory bundle carries the ledger snapshot and its OpenVEX derivation across the gap; the freshness gate fails by name when the applied snapshot is older than the window you set.',
    command: 'tebako advisory verify --max-age 30',
    links: [
      { label: 'The vulnerability process', href: 'https://github.com/tamatebako/tebako/blob/main/docs/vulnerability-process.md' },
      { label: 'Build a compliance bundle', href: '/docs/guides/compliance-bundle/' },
    ],
  },
  {
    title: 'Reproducibility verdicts',
    body:
      'A signed reproducibility verdict records which runtime legs two independent builds reproduced byte for byte, each leg citing the release asset digest and the workflow that re-proves it.',
    command: 'tebako audit evidence verify repro.verdict.json',
    links: [
      { label: 'The reproducibility record', href: '/reproducibility/' },
      { label: 'Signed verification verdicts', href: '/docs/guides/evidence-verdicts/' },
    ],
  },
  {
    title: 'A sealed run receipt',
    body:
      'An air-gap run appends its receipt to the sealed audit ledger; the offline auditor report is written and verified without a network.',
    command: 'tebako audit report verify report.json',
    links: [
      { label: 'Audit ledger & telemetry', href: '/docs/guides/audit/' },
      { label: 'Air-gapped distribution', href: '/docs/guides/airgap/' },
    ],
  },
]

// What a compliance bundle directory carries (the layout the compliance
// bundle guide publishes).
export const BUNDLE_CONTENTS: Array<{ path: string; description: string }> = [
  { path: 'compliance.json', description: 'The schema-versioned manifest of subjects and evidence.' },
  { path: 'sbom.cdx.json', description: 'The primary subject, CycloneDX 1.6; one sbom.<role>.cdx.json per additional subject.' },
  { path: 'provenance.intoto.json', description: 'An in-toto Statement v1 with the SLSA Provenance v1 predicate.' },
  { path: 'advisories/advisory-ledger.yaml', description: 'The advisory snapshot, or a valid empty ledger recorded as empty.' },
  { path: 'vex.json', description: 'The OpenVEX document derived mechanically from the advisory snapshot and the SBOM.' },
  { path: 'reproducibility.json', description: 'The signed reproducibility verdict, when one is supplied.' },
  { path: 'signatures/', description: 'The classical and post-quantum arms over every evidence file and sidecar.' },
  { path: 'README.txt', description: 'The exact offline verification commands.' },
]

// What a release carries beside the artifact it publishes.
export const RELEASE_EVIDENCE: Array<{ asset: string; description: string }> = [
  { asset: '<artifact>.tfs', description: 'The runnable image; its digest is mirrored in the registry row.' },
  { asset: '<artifact>.tfs.sha256', description: 'The digest trust anchor in sidecar form.' },
  { asset: '<artifact>.tfs.asc', description: 'The detached classical signature over the image.' },
  { asset: '<artifact>.tfs.pqc.asc', description: 'The post-quantum arm over the image, on an armed line.' },
  { asset: '<stem>.cdx.json', description: 'The CycloneDX 1.6 bill of materials for the same leg, with its own signature.' },
  { asset: 'closure-<version>.json', description: 'The resolved dependency closure the image was pressed from.' },
  { asset: 'tebako-compliance-<version>.tar.gz', description: 'The release compliance bundle with its sidecar and signature arms.' },
]

// The deep guides every hub page links beside its own content.
export const DEEP_GUIDES: Array<HubLink & { description: string }> = [
  {
    label: 'Verify integrity',
    href: '/docs/guides/verify/',
    description: 'The SHA-256 sidecar anchor, strict signature checks, and signing your own artifacts.',
  },
  {
    label: 'Verify on the receiving side',
    href: '/docs/guides/tebako-verify/',
    description: 'tebako-verify checks a bundle, certificate, compliance bundle, verdict, or signature with no installation, no network, and no store.',
  },
  {
    label: 'Audit ledger & telemetry',
    href: '/docs/guides/audit/',
    description: 'Structured event records, audit export, redaction, sealing, and transparency anchors.',
  },
  {
    label: 'Signed verification verdicts',
    href: '/docs/guides/evidence-verdicts/',
    description: 'The durable verdict document, where it is stored, and offline verification.',
  },
  {
    label: 'CRA compliance & article map',
    href: '/docs/guides/compliance/',
    description: 'Each CRA evidence obligation mapped to the tebako artifact or command that supplies it.',
  },
  {
    label: 'Build a compliance bundle',
    href: '/docs/guides/compliance-bundle/',
    description: 'tebako compliance bundle and verify: SBOMs, provenance, OpenVEX, classical and post-quantum signatures, and offline checks.',
  },
  {
    label: 'Air-gapped distribution',
    href: '/docs/guides/airgap/',
    description: 'Offline bundles with verify, install, diff, and upgrade, and the self-hosted OCI alternative.',
  },
  {
    label: 'Air-gap government receiving',
    href: '/docs/guides/airgap-govt/',
    description: 'Configuration profiles baked into the bundle, evidence staging, and the signed completion certificate.',
  },
  {
    label: 'Yank & quarantine',
    href: '/docs/guides/yank-quarantine/',
    description: 'Signed registry row statuses, status-aware resolution, and the VEX coupling.',
  },
  {
    label: 'The trust anchor',
    href: '/docs/reference/trust-anchor/',
    description: 'The root fingerprints, the public key, and the full verification walk for a downloaded artifact.',
  },
]
