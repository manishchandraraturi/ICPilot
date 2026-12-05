# progress.md — Living tracker (agents update this at the end of every slice)

> Rules: append, do not rewrite history. Newest entries at the TOP of each log. Never delete a `SPEC GAP`; only mark it resolved with evidence.

## 1. Phase status

| Phase | Title | Status | Started | Done | Commit/Tag | Notes |
|---|---|---|---|---|---|---|
| P0 | Repo, scaffold, tooling, CI skeleton, health route | DONE | 2026-11-29 | 2026-11-29 | a75c27f / phase-P0-done | Slices 0a (64124e5) + 0b (a75c27f) complete; ADD-07 DONE |
| P1 | Design system + app shell (exact glass UI from reference images) | DONE | 2026-12-02 | 2026-12-03 | ea80254 / phase-P1-done | Slices 1a–1d complete; /design-preview screenshots verified |
| P2 | Database, auth, organizations, RLS, demo account, labeled seed data | IN PROGRESS | 2026-12-03 | | | Slice 2a migrations, Drizzle schema, DB client, RLS complete (e1fd7ee); 2b-2d pending |
| P3 | Core infra: LLM adapter, jobs, live event feed (Supabase Realtime), metering hooks, quota guard, logging | DONE | 2026-12-03 | 2026-12-03 | phase-P3-done | Slices 3a–3c complete; UI-03, ADD-05, ADD-06 DONE |
| P4 | Module 1a: Product intake (chat + structured form) | DONE | 2026-12-04 | 2026-12-04 | phase-P4-done | Slices 4a–4c complete; INT-01..INT-05 DONE; evidence/P4/intake-1440x900.png |
| P5 | Module 1b: ICP engine, confidence scores, expansion, accept/adjust/dismiss | DONE | 2026-12-04 | 2026-12-04 | phase-P5-done | Slices 5a–5c complete; ICP-01..ICP-07 DONE; evidence/P5/icp-1440x900.png |
| P6 | Search, scraping, RAG store (sources, chunks, embeddings, SSRF guard) | DONE | 2026-12-04 | 2026-12-04 | phase-P6-done | Slices 6a–6c complete; DIS-02 DONE; optional Playwright worker deferred (D6) |
| P7 | Module 2a: Buyer discovery with verified citations and negative-signal filter | DONE | 2026-12-04 | 2026-12-04 | phase-P7-done | Slices 7a–7d complete; DIS-01, DIS-03, DIS-04, DIS-05 DONE; evidence/P7/leads-1440x900.png |
| P8 | Module 2b: Competitor discovery and landscape mapping | DONE | 2026-12-04 | 2026-12-05 | phase-P8-done | Slices 8a–8c complete; COM-01..COM-04 DONE; evidence/P8/competitors-1440x900.png |
| P9 | Module 3a: Knowledge graph (Neo4j schema, sync, graph view, warm-intro paths) | IN PROGRESS | 2026-12-05 | | | Slice 9a Neo4j driver client, constraints.cypher, idempotent MERGE sync, rebuild script |
| P10 | Module 3b: Signal ingestion, graph reasoning queries, Fit & Intent scoring | TODO | | | | |
| P11 | Module 4a: Enrichment pipeline (4 vendors, MX check, inline indicators) | TODO | | | | |
| P12 | Module 4b: Outreach synthesis + HITL approval gateway | TODO | | | | |
| P13 | Module 4c: Messaging layer (dispatch modes, webhooks, rate limits, compliance) | TODO | | | | |
| P14 | Module 5a: Kanban pipeline, attribution, audit log | TODO | | | | |
| P15 | Module 5b: Analytics, split-testing, CSV export | TODO | | | | |
| P16 | Integration pass: end-to-end flow, Agent Thinking wired everywhere | TODO | | | | |
| P17 | BONUS: Flexprice metering and credit gating | TODO | | | | |
| P18 | BONUS: Band multi-agent orchestration | TODO | | | | |
| P19 | BONUS: Snyk SAST + SCA in CI/CD | TODO | | | | |
| P20 | Hardening: citation eval harness, e2e tests, a11y, theme toggle, perf | TODO | | | | |
| P21 | Deployment (Vercel + Supabase + Neo4j Aura), demo dataset, health page | TODO | | | | |
| P22 | Deliverables: README, system design doc, viability brief, demo script, final audit | TODO | | | | |

Status values: `TODO`, `IN PROGRESS`, `BLOCKED`, `DONE`.

## 2. SPEC GAP log (must stay honest)

| Date | ID | Gap (CAPITALS) | Reason | Resolved? |
|---|---|---|---|---|
| 2026-12-04 | D6 | PLAYWRIGHT WORKER NOT BUILT (OPTIONAL PER ARCHITECTURE D6) | Optional Docker Playwright worker deferred per phases.md P6 task 6 | Optional |

## 3. Decisions (ADR-lite)

| Date | Decision | Why | Alternatives rejected | Approved by |
|---|---|---|---|---|
| 2026-11-24 | Neo4j Aura instead of Kùzu | Kùzu repo archived Oct 2025; embedded DB unfit for serverless | Kùzu | pack |
| 2026-11-24 | Supabase Realtime for Agent Thinking feed | SSE cut by serverless timeouts | SSE | pack |
| 2026-11-24 | Email via SMTP/Gmail first, SendGrid optional | SendGrid retired free plan (2025) | SendGrid-only | pack |
| 2026-11-24 | LinkedIn = manual-send task | No public messaging API; automation violates terms | LinkedIn automation | pack |

## 4. External facts the agent had to look up (record real endpoints/steps here)

| Date | Service | What was confirmed | Source URL |
|---|---|---|---|
| 2026-12-04 | Tavily | `POST https://api.tavily.com/search` (`api_key` in JSON body, `results[].{url,title,content,published_date}`) | https://docs.tavily.com/documentation/api-reference/endpoint/search |
| 2026-12-04 | Serper | `POST https://google.serper.dev/search` (`X-API-KEY` header, `organic[].{link,title,snippet,date}`) | https://serper.dev/ |
| | Flexprice | (auth header, wallet/entitlement endpoints) | |
| | Band | (how agents connect, SDK package names) | |
| | Hunter/Apollo/Clearbit/Prospeo | (endpoints, free limits) | |

## 5. Open questions for the human

- Need Supabase Auth & DB env vars in `.env.local` to verify live one-click demo login (`ADD-01`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`.

## 6. Slice log (newest first)

- 2026-12-04 · P7/7b · Pure-code `CitationVerifier` (`citation-text.ts`, `citation-verifier.ts`: normalized exact + `>= 0.90` sliding-window token-set + company/title grounding) (`DIS-03`, `DIS-04` IN PROGRESS) · pending
- 2026-12-04 · P7/7a · Discovery query planner (`query-planner.ts`), candidate schema (`schema.ts`, no LLM `verified` flag), and untrusted-chunk extractor (`extractor.ts`) (`DIS-01`, `DIS-03`, `DIS-04` IN PROGRESS) · 765da59
- 2026-12-04 · P6/6c · RAG text chunker (`chunker.ts`), 768-dim `pgvector` indexing & cosine retrieval (`store.ts`, `retrieve.ts`), prompt-injection defense test, `DIS-02` DONE, tagged `phase-P6-done` · 95ab6aa
- 2026-12-04 · P6/6b · Safe Readability web scraper (`src/lib/scrape/*`), SSRF IP/port/LinkedIn/redirect guard, `robots.txt` checker, source typing, `ingestPublicUrl()` (`sources` store), unit + Postgres integration tests (`DIS-02` IN PROGRESS) · 956f841
- 2026-12-04 · P6/6a · Tavily + Serper `SearchProvider` adapters (`src/lib/search/*`), `executeWebSearch` with `api_cache` + `provider_quota`, unit + Postgres integration tests (`DIS-02` IN PROGRESS) · 8d1df8d
- 2026-12-04 · P5/5c · ICP expansion segments (`src/lib/icp/expansions.ts`), `approveIcpVersion()` (`editor.ts`), `/api/icp/expansions/*` + `/api/icp/[id]/approve`, `<ExpansionSegmentsCard>` + Approve ICP UI, `evidence/P5/icp-1440x900.png` (`ICP-06`, `ICP-07` DONE; P5 DONE) · 6098201
- 2026-12-04 · P5/5b · Versioned ICP editor (`src/lib/icp/editor.ts`), `GET/POST /api/icp`, `PATCH /api/icp/[id]`, `/icp` glass UI (`ConfidenceRing`, `IcpFieldCard`, `IcpWorkspace`), unit + Postgres integration tests (`ICP-01`..`ICP-05` DONE) · 7bffe20
- 2026-12-04 · P5/5a · Official NAICS/SIC lookup tables (`naics.ts`, `sic.ts`), deterministic confidence rubric (`confidence.ts`), ICP Zod schemas (`schema.ts`), and versioned `generateIcpVersion()` (`generator.ts`) (`ICP-01`..`ICP-05` IN PROGRESS) · 40053ac
- 2026-12-04 · P4/4c-fix · Verified `npm run test:integration` (13/13 across 6 files), captured `evidence/P4/intake-1440x900.png` (`Urbanist`, `hasItalic=false`), `INT-01`..`INT-05` DONE, tagged `phase-P4-done` · 43f41f6
- 2026-12-05 · P9/9c · Named graph query registry (`src/lib/graph/queries.ts`, 5 canonical queries + `meter('graph_queries_evaluated', 1)` + `findWarmPathsInProjection`), founder profile persistence & `/api/settings/founder-profile` + `<FounderProfileForm>` on `/settings`, unit + live Postgres integration tests (`GRA-03` IN PROGRESS) · pending
- 2026-12-05 · P9/9b · Incremental Neo4j node & relationship writers (`src/lib/graph/writers.ts`, `domain-sync.ts`) for all 6 spec edges (`WORKS_AT`, `PREVIOUSLY_EMPLOYED_AT`, `COMPETES_WITH`, `MATCHED_TO`, `CONTACTED_VIA`, `REPLIED_TO`) + additive edges, wired into discovery/competitors persistence, unit tests (`tests/unit/graph-writers.test.ts`) · d570344
- 2026-12-05 · P9/9a · `neo4j-driver` client (`src/lib/graph/neo4j.ts`), `graph/constraints.cypher` (6 constraints + 2 indexes), Postgres -> Neo4j idempotent `MERGE` sync (`sync.ts`), `scripts/rebuild-graph.ts`, `/api/health` graph status, unit + Postgres integration tests (`GRA-01`, `GRA-02` IN PROGRESS) · ea7109f
- 2026-12-05 · P8/sign-off · Live Postgres `test:integration` (17/17 files, 24/24 tests), raw SQL `unverified_claims = 0`, `COM-01`..`COM-04` DONE, `phase-P8-done` · 4ea6ede
- 2026-12-05 · P8/8c · `/api/competitors/run`, `GET /api/competitors`, `/competitors` three-lane & comparison glass UI, `tests/unit/competitors-ui.test.tsx`, `tests/integration/competitors-api.test.ts`, `evidence/P8/competitors-1440x900.png` (`test:integration` & SQL check blocked on Docker Desktop) · bd43b72
- 2026-12-05 · P8/8b · Comparative differentiation & battlecards (`src/lib/competitors/differentiation.ts`, `COM-04`), org query & landscape summary (`query.ts`), resumable `'competitors'` job handler (`job-handler.ts`), unit + live Postgres integration tests (`COM-01`..`COM-04` IN PROGRESS) · a266729
- 2026-12-04 · P8/8a · Competitor discovery (`src/lib/competitors/discover.ts`), classification (`direct`/`indirect`/`alternative`), pure-code claim/pricing citation verification & `"Pricing not public"` fallback (`persist.ts`), unit + live Postgres integration tests (`COM-01`..`COM-03` IN PROGRESS) · 303d29e
- 2026-12-04 · P7/7d · `/api/discovery/run`, `/api/leads*`, `/leads` & `/leads/[id]` glass UI, fixed `intake-chat.tsx` lint warning, `tests/unit/leads-ui.test.tsx`, `tests/integration/leads-api.test.ts`, `evidence/P7/leads-1440x900.png`, `phase-P7-done` (`DIS-01`, `DIS-03`, `DIS-04`, `DIS-05` DONE) · dd88187
- 2026-12-04 · P7/7c · Negative-signal filter (`src/lib/discovery/negative-signals.ts`, `DIS-05`), persona role matcher (`src/lib/discovery/persona-match.ts`, `DIS-04`), transactional lead/citation/event persistence (`src/lib/discovery/persist.ts`, `DIS-03`), resumable `'discovery'` job handler (`src/lib/discovery/job-handler.ts`, `DIS-01`), unit + live Postgres integration tests · 9bcbd14
- 2026-12-04 · P4/4c · Polished `/intake` glass UI (starter chips, `Ctrl+Enter`, `NOT_CONFIGURED` banner), added `tests/unit/intake-sync.test.tsx` + `scripts/capture-p4-screenshots.ts` (`test:integration` blocked on Docker Desktop) · 36cf70e
- 2026-12-04 · P4/4b · Conversational intake chat (`src/lib/intake/chat.ts`, `merge.ts`, `POST /api/intake/chat`), `intake_messages` persistence, `<IntakeChat>` + live chat-form sync (`INT-01`..`INT-05` IN PROGRESS) · 8883197
- 2026-12-04 · P4/4a · Intake Zod schema (`src/lib/intake/schema.ts`), `computeIntakeCompleteness`, `getOrCreateActiveIntake`/`saveIntakeForm` (`src/lib/intake/service.ts`), `GET/PUT /api/intake`, `/intake` structured form + `<MissingFieldsCard>` (`INT-01`..`INT-05` IN PROGRESS) · fbe7a25
- 2026-12-03 · P3/3c · Canonical `agent_events` emitter (`src/lib/events/emit.ts`), `GET /api/events`, `useAgentEvents` (Supabase Realtime + 2s polling fallback), `AgentDrawer` live wiring, `meter()` + `assertCredits()` (`src/lib/billing/meter.ts`), `/settings` + `POST /api/settings/test-run`, `evidence/P3/settings-agent-drawer-1440x900.png` (`UI-03` DONE; P3 DONE) · pending
- 2026-12-03 · P3/3b · Resumable job runner (`src/lib/jobs/*`), `/api/jobs/[id]` + `/step` + `/api/cron/jobs-tick`, DB TTL cache (`src/lib/cache.ts`), 90% monthly quota guard (`src/lib/quota.ts`), token-bucket rate limiter (`src/lib/rate-limit.ts`), unit + Postgres integration tests (`ADD-05`, `ADD-06` DONE) · bbd7e02
- 2026-12-03 · P2/2d · Fictional .example demo seed JSONs, Zod seed-loader, scripts/seed-demo.ts, SampleBadge, SampleDataToggle, SAMPLE DATA pill, unit + Postgres integration tests, evidence/P2/sample-data-labeling-1440x900.png (ADD-02 DONE; P2 remains IN PROGRESS awaiting .env.local Supabase keys for ADD-01 live login) · f55ed0e
- 2026-12-03 · P2/2c · Supabase Auth (@supabase/ssr), org bootstrap, session guard, glass /login + demo server action, evidence/P2/login-1440x900.png (awaiting .env.local Supabase keys for live login) · 8e9da8f

- 2026-12-03 · P2/2b · 0005_integrity_triggers.sql (lead citation, audit_log immutability, suppression_list) + vitest.integration.config.ts + db-integrity.test.ts + rls.test.ts (NOSUPERUSER) · 67ec0b7
- 2026-12-03 · P2/2a · SQL migrations 0001..0004 (41 tables + RLS), scripts/migrate.ts, modular Drizzle schema, DB client, db-schema.test.ts · e1fd7ee
- 2026-12-03 · P1/1d · Dense DataGrid + cells, glass states, /design-preview, 4 responsive Playwright screenshots (1440/1280/1024/768), data-grid.test.tsx · ea80254
- 2026-12-03 · P1/1c · Glass cards (FolderCard, PlusTile, DropZone, HeroMetric, FilterChips) & plain-SVG charts (BandChart, GaugeCard, BarsCard), glass-cards-charts.test.tsx · 96338a8
- 2026-12-03 · P1/1b · App Shell (TopNav, Sidebar, PageHeader, Dock, AgentDrawer, AppShell), (app) layout/page, shell.test.tsx · cabb314
- 2026-12-02 · P1/1a · Design tokens, Urbanist font, glass.css, 6 glass primitives, token/primitive unit tests · d9accae
- 2026-11-29 · P0/0b · Zod env, Result, AppError + HTTP map, redacting pino logger, error boundaries, /api/health, check-env, ESLint process.env guard, unit tests · a75c27f
- 2026-11-29 · P0/0a · Repo folders, Next.js 16 App Router + TS strict + Tailwind v4 + ESLint/Vitest/Playwright/Drizzle tooling + Zod strict smoke test · 64124e5
<!-- append slice entries here: date · phase/slice · summary · commit hash -->
- 2026-12-05 · **P9/9d** · Added `POST /api/graph/query` & `POST /api/graph/rebuild`, `/graph` interactive explorer (`ForceGraphExplorer`, `WarmPathFinder`, `GraphWorkspace`, Saved Named Queries), unit tests (`tests/unit/graph-ui.test.tsx`), live Postgres integration test (`tests/integration/graph-api.test.ts`), and `evidence/P9/graph-1440x900.png`. `GRA-01`..`GRA-03` remain `IN PROGRESS` awaiting `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD` in `.env.local`.
- 2026-12-05 · **P10/10a** · Added `src/lib/signals/{types,schema,extractor,store,index}.ts` (canonical 10 signal types, `<source>` extraction with URL allowlist, pure-code `verifyCitation` + company/competitor grounding, idempotent Postgres `signals` deduplication, `USES` competitor-customer edge sync, and best-effort Neo4j `Signal` + `HAS_SIGNAL` sync), `tests/unit/signals-extraction.test.ts`, and `tests/integration/signals-store.test.ts`.
- 2026-12-05 · **P10/10b** · Added `getSignalRefreshStatus`, `refreshSignalsForOrg`, `refreshSignalsAcrossOrgs` (`src/lib/signals/refresh.ts`), `GET /api/cron/signals` (timing-safe `CRON_SECRET`), `POST /api/signals/refresh`, `<SignalRefreshBar>` wired into `/leads` & `/leads/[id]`, `tests/unit/signals-refresh.test.tsx`, and `tests/integration/signals-refresh.test.ts`.
- 2026-12-05 · **P10/10c** · Added `evaluateJobReqSignals` (45d/90d windows), `evaluateDisplacementOpportunities`, `syncLikelyEvaluatingFlags`, and `getGraphReasoningInsights` (`src/lib/signals/reasoning.ts`), `<GraphInsightsPanel>` wired into `/graph`, `tests/unit/signals-reasoning.test.tsx`, and `tests/integration/signals-reasoning.test.ts`.
- 2026-12-05 · **P10/10d** · Added `FIT_WEIGHTS`, `INTENT_POINTS`, `INTENT_HALF_LIFE_DAYS`, `COMPOSITE_WEIGHTS`, `TIER_THRESHOLDS` (`src/lib/scoring/config.ts`), `computeFitScore`, `computeIntentScore`, `computeCompositeScore`, `computeTier` (`engine.ts`), `scoreAndPersistLead`, `reScoreLeadsForCompany` (`service.ts`), `<ScoreBreakdownPopover>`, `<ScoringWeightsCard>`, `tests/unit/scoring-engine.test.tsx`, `tests/integration/scoring-refresh.test.ts`, and `evidence/P10/leads-scoring-1440x900.png`. `phase-P10-done` withheld until Docker Desktop integration tests pass.
- 2026-12-05 · **P11/11a** · Added `ENRICHMENT_PROVIDER_NAMES`, `EnrichmentProvider` contract, `splitPersonName`, `normalizeLinkedinProfileUrl` (`src/lib/enrichment/types.ts`), Hunter.io (`/v2/email-finder`, `/v2/domain-search`, `api_key` redaction) and Apollo (`/api/v1/people/match`, `/api/v1/organizations/enrich`, `X-Api-Key`) adapters, and `tests/unit/enrichment-hunter-apollo.test.ts`.
- 2026-12-05 · **P11/11b** · Added Clearbit (`src/lib/enrichment/clearbit.ts`), Prospeo (`src/lib/enrichment/prospeo.ts`), `getEnrichmentProviders` & `getEnrichmentProviderStatuses` (`src/lib/enrichment/registry.ts`), and `tests/unit/enrichment-clearbit-prospeo.test.ts`.
- 2026-12-05 · **P11/11c** · Added `extractEmailDomain` & `verifyEmailDomainMx` (`src/lib/enrichment/mx.ts` via `node:dns/promises`), `runEnrichmentWaterfallForField` (`waterfall.ts` with early-stop & invalid-MX downgrade), `assertCredits` & `debitCreditsForLead` (`src/lib/billing/credits.ts`), `enrichLeadById` (`service.ts`), `tests/unit/enrichment-waterfall-mx.test.ts`, and `tests/integration/enrichment-pipeline.test.ts` (integration pending Docker Desktop).
- 2026-12-05 · **P11/11d** · Added `POST /api/enrichment/run`, `<EnrichmentCell>` & `<EnrichmentWorkspace>` (`src/components/features/enrichment/`), `/enrichment` page, `tests/unit/enrichment-ui.test.tsx`, and `evidence/P11/enrichment-1440x900.png`. `phase-P11-done` withheld until Docker Desktop integration tests pass.
- 2026-12-05 · **P12/12a** · Added `outreachDraftPayloadSchema` (`schema.ts`), `DEFAULT_SEQUENCE_BLUEPRINT` (5-step Email/LinkedIn), `PERSONA_MESSAGING_RULES`, `resolvePersonaRule`, `extractValuePropositions`, `buildVariantId` (`templates.ts`), `validateOutreachDraft` (`validator.ts` enforcing word limit, single CTA, banned phrases, signal grounding, & numeric verification), and `tests/unit/outreach-validator.test.ts`.
- 2026-12-05 · **P12/full** · Added `generateSequenceForLead` with 2x validator retry + Reviewer (`generator.ts`), HITL service & `assertMessageApprovedForDispatch` (`hitl.ts`), `listOutreachQueueForOrg` (`query.ts`), `POST /api/outreach/generate`, `PATCH /api/outreach/messages/[id]`, split-view `/outreach` HITL UI, `recordOutreachSentGraphEdge`/`recordOutreachReplyGraphEdge`, `tests/unit/outreach-hitl.test.tsx`, `tests/integration/outreach-hitl.test.ts`, and `evidence/P12/outreach-1440x900.png`. `phase-P12-done` withheld until Docker Desktop integration tests pass.
- 2026-12-05 · **P13/full** · Added `src/lib/dispatch/{types,compliance,sender,index}.ts` (CAN-SPAM footer, RFC 8058 `List-Unsubscribe` headers, case-insensitive `suppression_list`, `DISPATCH_MODE` `dry_run`/`sandbox`/`live` + `assertMessageApprovedForDispatch` gate), `POST /api/outreach/dispatch`, `GET`/`POST /api/unsubscribe`, `tests/unit/dispatch-compliance.test.ts`, and `tests/integration/dispatch-suppression.test.ts` (integration pending Docker Desktop).
- 2026-12-05 · **P13/full (13a–13d)** · Added `nodemailer` + `@types/nodemailer`, `src/lib/messaging/{types,compliance,providers,webhooks,index}.ts` (`dry_run`, `smtp`, `gmail`, `sendgrid` adapters; HMAC unsubscribe token signing/verification; compliance footer + sandbox allowlist + daily/hourly rate limits + suppression; HMAC-SHA256 webhook signature & 10-min timestamp verification + event processing), `POST /api/webhooks/email`, `PATCH /api/settings/dispatch-mode` (admin-only + `'ENABLE LIVE DISPATCH'`), and `tests/unit/messaging-compliance.test.tsx` (186/186 unit tests passing; `test:integration` pending Docker Desktop).
