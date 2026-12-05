import { PROJECTS } from "@/lib/const";
import {
  patternById,
  PATTERN_LIBRARY_URL,
  type ArchitecturePattern,
} from "@/lib/architecture-patterns";

/**
 * Case studies for the twelve portfolio projects. Every claim is assembled from
 * sources that already exist on the site — `const.ts` project copy, the
 * architecture showcase, the open-source repository cards and the experience
 * record — and deliberately avoids inventing metrics or outcomes.
 */
export interface CaseStudyLink {
  label: string;
  url: string;
}

export interface CaseStudy {
  slug: string;
  /** Title as it appears in `PROJECTS`; the page derives tech and links from it. */
  project: string;
  title: string;
  category: string;
  role: string;
  period?: string;
  summary: string;
  problem: string[];
  approach: string[];
  architecture: string[];
  verification: string;
  /** Related pattern ids resolved against the architecture pattern set. */
  patternIds: string[];
  references?: CaseStudyLink[];
}

export function projectSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function caseStudyHref(title: string): string {
  return `/work/${projectSlug(title)}`;
}

export function projectByTitle(title: string): (typeof PROJECTS)[number] | undefined {
  return PROJECTS.find((project) => project.title === title);
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    slug: "docita",
    project: "Docita",
    title: "Docita",
    category: "Healthcare SaaS",
    role: "Independent SaaS venture — built and maintained end to end",
    period: "Aug 2025 – Present",
    summary:
      "Independent healthcare SaaS for scheduling, patient records, prescriptions, billing and inventory, built with React/Vite, NestJS and PostgreSQL.",
    problem: [
      "Clinics run scheduling, prescriptions, diagnostics and billing across disconnected paper and spreadsheet records, with no single auditable trail.",
      "Healthcare data raises the bar: cross-tenant isolation, scoped role permissions, field encryption and sensitive-data audit logging have to be structural, not bolted on.",
      "Payments, notifications and document workflows must survive retries and partial failures without duplicate effects.",
    ],
    approach: [
      "Built the product end to end in a TypeScript monorepo — React/Vite clinical forms with shared Zod validation and TanStack Query server state on the front; NestJS, Prisma and PostgreSQL APIs behind.",
      "Implemented clinic-scoped resource policies, configurable PostgreSQL Row-Level Security, patient-field encryption and sensitive-data audit hooks.",
      "Implemented PostgreSQL jobs with bounded retries, claim fencing and manual dead-letter replay; selected transactional events use an outbox. Payment webhook paths verify HMAC signatures before guarded invoice updates.",
      "Built internal dashboards for activity, API latency percentiles, errors, telemetry gaps and queue outcomes.",
    ],
    architecture: [
      "Clinic-scoped authorization and configurable PostgreSQL RLS policies",
      "Selected transactional outbox events and jobs with manual recovery boundaries",
      "Prisma migrations and tenant-scoped transactional writes",
      "Shared Zod contracts, runtime input validation and TanStack Query server state",
    ],
    verification:
      "Source and test suites cover specific API, worker and frontend behavior. Real-database contention and tenant-role enforcement require isolated integration evidence; the appointment browser check currently opens a form rather than completing a write. These mechanisms do not establish deployed isolation, provider completion, customer adoption or production performance.",
    patternIds: [
      "transactional-outbox",
      "rls-abac",
      "observer-sse",
      "state-machine",
      "distributed-lock",
    ],
  },
  {
    slug: "hookledger",
    project: "HookLedger",
    title: "HookLedger",
    category: "Billing Webhooks & Drift Auditing",
    role: "Author & maintainer — ledger, WS tunnel, reconciler and CLI",
    period: "2026",
    summary:
      "Self-hosted billing webhook ledger, zero-dependency WebSocket localhost replay tunnel, scheduled entitlement drift auditor, and DLQ alert monitor for Stripe, Razorpay, LemonSqueezy, and Paddle.",
    problem: [
      "Billing webhooks fail silently during deploys, signature rotations, or transient 5xx responses, leaving paying customers locked out (paid_missing_access) or canceled accounts retaining access (canceled_retains_access).",
      "Hosted webhook proxies generally forward opaque JSON payloads without verifying provider raw-byte signatures before parsing, ordering events by provider timestamp, or reconciling your database's live entitlements.",
    ],
    approach: [
      "Verify raw-byte HMAC signatures (Stripe-Signature, X-Razorpay-Signature, X-Signature, Paddle-Signature, X-HookLedger-Signature) with timingSafeEqual prior to JSON parsing, supporting 24h dual-secret rotation.",
      "Deduplicate atomically on ingestion, return 202 Accepted immediately, order ledger reduction monotonically by provider_created_at, and support paginated direct Provider API sync (Stripe, Razorpay, LemonSqueezy).",
      "Add a zero-dependency RFC-6455 WebSocket CLI tunnel (`hookledger listen`) for NAT-friendly localhost replay, bulk DLQ replay (up to 500 events), and encrypted Slack, Discord, HMAC Webhook, and Email alerts.",
      "Run out of the box in a single Docker container backed by node:sqlite WAL, alongside PostgreSQL FORCE ROW LEVEL SECURITY migrations (001–003) and strict SSRF egress validation.",
    ],
    architecture: [
      "Raw-byte HMAC signature gate and 202 Accepted idempotent ingestion queue with circuit breaker & DLQ",
      "Monotonic provider-timestamp state reducer + read-only `/api/entitlements-snapshot` diff reconciler",
      "Zero-dependency RFC-6455 WebSocket localhost tunnel (`ws_tunnel` delivery channel) and scheduled drift/DLQ alerts",
      "AES-256-GCM envelope-encrypted secrets, SHA-256 `hl_key_...` API keys, RBAC, and PostgreSQL FORCE RLS DDL",
    ],
    verification:
      "Verified locally via `npm run typecheck`, `npm test`, `npm run build`, and realistic billing incident fixtures in the v1.0.2 MIT release. It targets self-hosted engineering teams; third-party production adoption metrics are not claimed here.",
    patternIds: ["transactional-outbox", "rls-abac", "observer-sse"],
    references: [
      {
        label: "HookLedger on GitHub",
        url: "https://github.com/CVamsi27/hookledger",
      },
      {
        label: "Idempotency & Retry Deep Dive",
        url: "https://study.buildora.work/30-architecture/30.3-infra-patterns/02-failure-and-recovery/30.3.2.06-idempotency-retry-deep-dive",
      },
    ],
  },
  {
    slug: "checkoutguard",
    project: "CheckoutGuard",
    title: "CheckoutGuard",
    category: "Synthetic Revenue Monitoring",
    role: "Author & maintainer — Playwright auditor, alert dispatcher and SSRF guard",
    period: "2026",
    summary:
      "Synthetic revenue-path and checkout flow monitor auditing desktop and mobile CTAs, pricing visibility, embedded checkout handoffs, and multi-channel alerts with 2-strike flap protection.",
    problem: [
      "Standard uptime pings return HTTP 200 even when a pricing page throws client-side JS errors, a full-screen consent or chat widget covers the mobile checkout button, or a Stripe/Razorpay checkout handoff silently breaks.",
      "Naively alerting on single transient browser blips creates noisy false positives, while running arbitrary user-configured URLs through Playwright creates SSRF exposure.",
    ],
    approach: [
      "Execute pooled headless Chromium audits across Desktop (1280x800) and Mobile (390x844) scoring six deterministic checks (0–100): page availability, console/network health, desktop CTA, mobile CTA occlusion, pricing visibility, and checkout handshake.",
      "Follow same-tab redirects, popups, and embedded overlays (Stripe Embedded, LemonSqueezy overlay, Razorpay modal) while surfacing Turnstile and reCAPTCHA anti-bot gates as explicit diagnostics.",
      "Stream real-time audit steps over SSE, apply 2-strike flap protection with configurable cooldowns and recovery alerts, encrypt Slack/Discord/Telegram/Email/HMAC webhook channels with AES-256-GCM, and capture failing .zip Playwright traces.",
      "Enforce pre-navigation DNS validation plus Playwright request/redirect interception blocking private, loopback, CGNAT, link-local, and IMDS targets when ALLOW_LOCALHOST_TARGETS is disabled.",
    ],
    architecture: [
      "Bounded Chromium BrowserPool with context isolation, automatic recycling every 100 runs, and linked 20s AbortController timeouts",
      "6-check deterministic scoring engine + post-click embedded checkout and anti-bot DOM/iframe probes",
      "Async 202 queue with SSE progress streaming, 2-strike flap evaluator, and encrypted multi-channel alerts",
      "Magic-link workspace auth, CSRF Origin checks, DNS/redirect SSRF defense, and PostgreSQL FORCE RLS migration DDL",
    ],
    verification:
      "Verified deterministically across the built-in `/demo/*` healthy, broken, embedded checkout, and anti-bot targets, SSRF interceptors, and local SQLite persistence; external customer production adoption is unvalidated.",
    patternIds: ["rls-abac", "observer-sse"],
    references: [
      {
        label: "CheckoutGuard on GitHub",
        url: "https://github.com/CVamsi27/checkoutguard",
      },
    ],
  },
  {
    slug: "rls-rehearsal",
    project: "RLS Rehearsal",
    title: "RLS Rehearsal",
    category: "PostgreSQL Security & CI Tooling",
    role: "Author & maintainer — harness, CLI, control pass and GitHub Action",
    period: "2026",
    summary:
      "Executable multi-tenant isolation verification for PostgreSQL Row-Level Security: fails CI when an unfiltered query crosses a tenant boundary, and proves the test itself is load-bearing via a failing control pass.",
    problem: [
      "A single forgotten workspace filter in a multi-tenant SaaS query exposes another customer's rows, and standard mocked-repository unit tests pass right through it.",
      "Even when integration tests exist, a poorly scoped superuser role or bypassed RLS policy can give false green confidence.",
    ],
    approach: [
      "Seed two synthetic tenants into the same PostgreSQL tables under a non-privileged role and run explicit cross-tenant read and write assertions inside rolled-back transactions.",
      "Include an explicit control pass that disables RLS in a disposable database so the exact same assertion must fail loudly — proving the policy is genuinely load-bearing.",
      "Packaged as a CLI (`rls-rehearsal`) and GitHub Action with safety guards that refuse remote or privileged database targets.",
    ],
    architecture: [
      "Disposable PostgreSQL harness executing scoped role + session settings (`SET ROLE`, JWT/tenant claims)",
      "Cross-tenant read/write isolation matrix wrapped in rollback-safe transactions",
      "Control-mode failure verification proving the test detects a disabled or broken policy",
      "Machine-readable JSON / Markdown / JUnit reports for CI pipelines",
    ],
    verification:
      "Automated checks verify the isolation matrix passes under active RLS and fails when the control pass disables RLS on tested paths. It is an alpha tool against synthetic fixtures — not a penetration test and not full coverage of every query path.",
    patternIds: ["rls-abac"],
    references: [
      {
        label: "RLS Rehearsal on GitHub",
        url: "https://github.com/CVamsi27/rls-rehearsal",
      },
      {
        label: "PostgreSQL RLS Study Guide",
        url: "https://study.buildora.work/20-backend/20.4-database/01-postgresql-foundations/20.4.1.06-row-level-security",
      },
    ],
  },
  {
    slug: "retryglass",
    project: "Retryglass",
    title: "Retryglass",
    category: "Queue Reliability & Failure Testing",
    role: "Author & maintainer — crash-point sweep & Vitest reproduction generator",
    period: "2026",
    summary:
      "Crash-point sweep for BullMQ workers that surfaces duplicate and lost same-job side effects and compiles them into reproducible Vitest cases.",
    problem: [
      "Background workers commonly apply an external side effect (sending an email, charging an invoice, writing a ledger row) and crash before acknowledging the job — causing the retry to duplicate the effect.",
      "Conversely, acknowledging too early or swallowing errors silently drops work. Both bugs are invisible in happy-path tests.",
    ],
    approach: [
      "Instrument a local BullMQ worker with deterministic crash-point sweeps before and after effect boundaries.",
      "Classify observed outcomes strictly into duplicate effects vs lost effects using a business idempotency key.",
      "Generate a failing Vitest reproduction case that stays red until bounded retries, idempotency guards, or reconciliation are added.",
    ],
    architecture: [
      "Deterministic crash-point injector across BullMQ job execution stages",
      "Duplicate vs lost effect classifier keyed on business-level idempotency keys",
      "Reproducible Vitest scenario output for regression locking in CI",
    ],
    verification:
      "Verified on synthetic invoice and notification fixtures with a local BullMQ worker (v0.1.0-alpha.2). It proves determinism and same-job retry safety on modeled crash points — not production cluster throughput or broker failure modes.",
    patternIds: ["transactional-outbox", "distributed-lock"],
    references: [
      {
        label: "Retryglass on GitHub",
        url: "https://github.com/CVamsi27/retryglass",
      },
      {
        label: "Idempotency & Retry Deep Dive",
        url: "https://study.buildora.work/30-architecture/30.3-infra-patterns/02-failure-and-recovery/30.3.2.06-idempotency-retry-deep-dive",
      },
    ],
  },
  {
    slug: "developer-pain-lab",
    project: "Developer Pain Lab",
    title: "Developer Pain Lab",
    category: "Executable Failure Verification Suite",
    role: "Author & researcher — unified failure-path verification suite",
    period: "2026",
    summary:
      "Research frame and tool index uniting four focused failure-path checks — Retryglass, Deployproof, Rolloutproof, and Revokeproof — around one thesis: executable failure evidence beats claims.",
    problem: [
      "Most teams test the happy path while real production incidents cluster around four unverified seams: retried jobs, packaged artifacts missing source files, migration rollbacks, and open sessions retaining access after revocation.",
    ],
    approach: [
      "Retryglass: sweeps BullMQ crash points to catch duplicate or lost same-job effects.",
      "Deployproof: verifies whether a built Node output folder still secretly imports files from the source repository.",
      "Rolloutproof: rehearses migration-first deployments and application rollback compatibility against disposable PostgreSQL.",
      "Revokeproof: runs a browser-driven check verifying whether an already-open session loses access immediately after revocation.",
    ],
    architecture: [
      "Four independent, small CLI/harness repositories sharing one failure-first verification model",
      "Deterministic local fixtures with explicit failing controls so every check proves it can catch the failure it targets",
    ],
    verification:
      "All four repositories are public alpha releases with passing local test suites and documented limits. External production adoption is unvalidated and explicitly labelled as such.",
    patternIds: ["transactional-outbox", "rls-abac"],
    references: [
      {
        label: "Developer Pain Lab Index",
        url: "https://github.com/CVamsi27/developer-pain-lab",
      },
      {
        label: "Deployproof on GitHub",
        url: "https://github.com/CVamsi27/deployproof",
      },
      {
        label: "Rolloutproof on GitHub",
        url: "https://github.com/CVamsi27/rolloutproof",
      },
      {
        label: "Revokeproof on GitHub",
        url: "https://github.com/CVamsi27/revokeproof",
      },
    ],
  },
  {
    slug: "senior-full-stack-bible",
    project: "Senior Full Stack Bible",
    title: "Senior Full Stack Bible",
    category: "Knowledge Engine",
    role: "Author & maintainer — curriculum, examples and verification tooling",
    summary:
      "A structured engineering study library for senior full-stack preparation, with canonical lessons, worked examples, separate revision and automated verification gates.",
    problem: [
      "Senior interview preparation is fragmented: scattered notes, outdated question lists, and no way to tell whether a guide is still correct.",
      "Reference material drifts — dead links, shallow topics and inconsistent structure compound across hundreds of chapters.",
    ],
    approach: [
      "Organized canonical teaching across frontend, backend, architecture, platform, quality, realtime and interview topics.",
      "Two terminal interview tracks: Abroad Full-Stack (EU/US startups) and Indian SDE (FAANG/Big Tech).",
      "All 23 Gang of Four design patterns implemented with production TypeScript and rationale, plus 31 production system design case studies.",
      "Added Python verification gates for generated metrics, structure, links, freshness and teaching flow.",
    ],
    architecture: [
      "Canonical chapters and learning-flow indexes across seven technical study areas",
      "2 terminal interview tracks: Abroad Full-Stack (EU/US startups) and Indian SDE (FAANG/Big Tech)",
      "All 23 Gang of Four (GoF) design patterns implemented with production TypeScript and rationale",
      "Automated metric, structure, freshness and link verification",
    ],
    verification:
      "Claims on this page come from the repository's own verification gates: structural checks, metric drift, dead links and teaching-flow verification all run in CI, so the corpus is checked rather than promised.",
    patternIds: [],
    references: [
      { label: "Explore all 23 patterns in the Bible", url: PATTERN_LIBRARY_URL },
    ],
  },
  {
    slug: "teamops",
    project: "TeamOps",
    title: "TeamOps",
    category: "Real-Time Platform",
    role: "Designed & built — real-time collaboration engine",
    summary:
      "Real-time collaboration platform: WebSocket task synchronization across clients on decoupled NestJS microservices with PostgreSQL persistence.",
    problem: [
      "Teams coordinating live work need task state that converges across clients without polling or manual refreshes.",
      "Real-time systems lose events at the edges — disconnects, retries and multi-instance deployments all threaten message delivery.",
    ],
    approach: [
      "Low-latency collaborative boards broadcast task mutations over a WebSocket event bus, with presence updates for concurrent clients.",
      "The backend is split into decoupled NestJS microservices with PostgreSQL persistence and Prisma modeling, so broadcasting and data concerns evolve separately.",
      "The case study examines committed state, event intent, authorization and reconnect handling; these mechanisms need source and failure checks before stronger delivery claims.",
    ],
    architecture: [
      "WebSocket event flow for task mutations; latency needs a defined workload and measurement",
      "Outbox/reconnect boundary to verify with crashes, duplicate delivery and replay",
      "Multi-tenant PostgreSQL isolation with Prisma ORM data modeling",
      "Authentication and RBAC permissions for shared workspaces",
    ],
    verification:
      "Disconnect, retry and duplicate-delivery behavior require reproducible checks of this project revision. No measured latency, complete replay guarantee or production usage is asserted here.",
    patternIds: ["observer-sse", "transactional-outbox"],
  },
  {
    slug: "super-tic-tac-toe",
    project: "Super Tic Tac Toe",
    title: "Super Tic Tac Toe",
    category: "Game Engine",
    role: "Designed & built — algorithmic game",
    summary:
      "Strategic 9-board Tic Tac Toe with recursive win conditions, a depth-first Minimax AI with alpha-beta pruning, and mobile-optimized touch mechanics.",
    problem: [
      "Nested 9-board Tic Tac Toe is tactically deep — naive move trees explode and flat heuristics produce unconvincing opponents.",
      "Touch games live or die on input latency and clarity, not just rules.",
    ],
    approach: [
      "A recursive 9-board game engine with dynamic win-condition evaluation and a zero-dependency game state machine.",
      "Depth-first Minimax search with alpha-beta pruning and evaluation heuristics: unbeatable in the classic 3x3 mode and tactically evaluated on nested boards.",
      "Clean separation between the algorithmic game loop and the presentation layer, with touch interactions tuned for high-refresh mobile viewports.",
    ],
    architecture: [
      "State-space search exploring game trees with evaluation heuristics",
      "Unbeatable AI in 3x3 mode and tactical evaluation for 9-grid nested boards",
      "Low-latency touch interactions for high-refresh mobile viewports",
      "Clean separation between algorithmic game loop and presentation layer",
    ],
    verification:
      "Claims stay scoped: perfect play is claimed for the classic 3x3 mode, where Minimax is exhaustive; nested-board play is tactically evaluated rather than claimed perfect, and the game's copy says exactly that.",
    patternIds: [],
  },
  {
    slug: "digital-library",
    project: "Digital Library",
    title: "Digital Library",
    category: "Full-Stack System",
    role: "Designed & built — end-to-end type safety study",
    summary:
      "A full-stack bookstore with end-to-end type safety from database schema to UI — tRPC contracts, Zod validation and relational queries via Prisma.",
    problem: [
      "Every layer boundary is a place for types to drift — especially between a client, an API and a database schema.",
      "Runtime input is untrusted even in a demo: contracts need validation, not assertions.",
    ],
    approach: [
      "End-to-end type sharing across the network boundary with tRPC contracts — no code generation step.",
      "Runtime schema parsing with Zod for strict input validation at the edges.",
      "Optimistic UI mutations with TanStack Query caching and invalidation, on relational queries and migrations with Prisma and PostgreSQL.",
    ],
    architecture: [
      "Zero-code-gen type sharing across the network boundary using tRPC contracts",
      "Runtime schema parsing with Zod ensuring strict input validation",
      "Optimistic UI mutations with TanStack Query caching and invalidation",
      "Relational querying and migrations with Prisma on PostgreSQL",
    ],
    verification:
      "Type safety is compile-time by construction; anything crossing the network is parsed with Zod at runtime, so malformed input fails as a validation error rather than undefined behavior.",
    patternIds: [],
  },
  {
    slug: "task-manager",
    project: "Task Manager",
    title: "Task Manager",
    category: "Productivity System",
    role: "Designed & built — workflow-driven Kanban",
    summary:
      "State-driven Kanban with enforced workflow transitions, accessible drag-and-drop and full relational persistence via Prisma and PostgreSQL.",
    problem: [
      "Kanban state transitions invite invalid jumps — everything drags into everything and the workflow stops meaning anything.",
      "Drag and drop must also work for keyboard and touch users, not just the mouse.",
    ],
    approach: [
      "A state-driven pipeline validates movement against the workflow rules rather than allowing free-form reordering.",
      "Accessible drag-and-drop mechanics with responsive UI feedback.",
      "Full relational persistence via Prisma and PostgreSQL.",
    ],
    architecture: [
      "State-driven Kanban pipeline with automated workflow transitions",
      "Accessible drag-and-drop mechanics with responsive UI feedback",
      "Relational persistence via Prisma and PostgreSQL",
    ],
    verification:
      "Movement is validated centrally, so the same rules reject an invalid drop everywhere rather than per-view logic — the board's behavior is testable at one seam.",
    patternIds: [],
  },
  {
    slug: "portfolio",
    project: "Portfolio",
    title: "Editorial Engineering Portfolio",
    category: "Editorial Web",
    role: "Designed & built — this website",
    summary:
      "The site you are reading: an editorial engineering portfolio pairing crisp typographic hierarchy with interactive technical case studies and strict edge hardening.",
    problem: [
      "Technical portfolios often force visitors to choose between shallow link lists and walls of prose before they can inspect real engineering decisions.",
      "Deep case studies, interactive architecture diagrams, and sandbox previews need to feel fast, legible in both light and dark modes, and strictly scoped at the edge.",
    ],
    approach: [
      "Editorial design system built with fluid display typography, hair-line rules, and high-contrast light and dark tokens.",
      "Per-project case study dossiers (/work/*) that keep the home index concise while giving every system room for context, tradeoffs, and verification.",
      "Keyboard-first navigation with a command palette (⌘K), interactive terminal drawer (~), resume viewer (R), and section shortcuts.",
      "Strict host allowlists and baseline security headers (CSP, frame denial, referrer and permissions policies) enforced at the Next.js edge boundary.",
    ],
    architecture: [
      "Next.js App Router showcase paired with static metadata generation (sitemap, OpenGraph, and canonical origins)",
      "Editorial design system with fluid typography and dark/light theme fidelity",
      "Edge proxy enforcing canonical host rules, strict security headers, and route hygiene for public case studies",
    ],
    verification:
      "Public routes, canonical metadata, mobile viewport overflow, and security headers are covered by Playwright E2E checks across the portfolio index and every /work/* case study.",
    patternIds: [],
  },
];

export function getCaseStudy(slug: string): CaseStudy | undefined {
  return CASE_STUDIES.find((study) => study.slug === slug);
}

export function caseStudyNeighbours(slug: string): {
  previous: CaseStudy;
  next: CaseStudy;
} {
  const index = CASE_STUDIES.findIndex((study) => study.slug === slug);
  const count = CASE_STUDIES.length;
  const safeIndex = index === -1 ? 0 : index;
  return {
    previous: CASE_STUDIES[(safeIndex - 1 + count) % count],
    next: CASE_STUDIES[(safeIndex + 1) % count],
  };
}

export interface CaseStudyPatternLink {
  name: string;
  url: string;
}

export function caseStudyPatterns(study: CaseStudy): CaseStudyPatternLink[] {
  return study.patternIds
    .map((id) => patternById(id))
    .filter((pattern): pattern is ArchitecturePattern => Boolean(pattern))
    .map((pattern) => ({ name: pattern.name, url: pattern.stackUrl }));
}
