# VaultEdu CRM v3.0 — Technical Product Requirements Document (PRD)

> **Executive Summary:** VaultEdu CRM v3.0 is a sovereign, zero-trust omnichannel admissions CRM engineered for Indian EdTech floors, private universities, and multi-campus coaching groups. Built for the **NOVA ’26 AI Hackathon at IIM Bangalore (TAWG Creatology EduCRM Case)**, it enforces zero raw PII exposure at the browser boundary, DPDP Act 2027 compliance by construction, 7-channel unified communication with live masked SMTP + `.ics` calendar dispatch, and direct-carrier unit economics **92.1% below** legacy Indian admissions stacks.

---

## 1. Document Control & Release Metadata

| Attribute | Value |
| :--- | :--- |
| **Product Name** | VaultEdu CRM — Sovereign Zero-Trust Omnichannel Admissions CRM |
| **Release Version** | `v3.0` |
| **Document Status** | Authoritative Submission Baseline (Code-Verified) |
| **Release Date** | December 27, 2026 |
| **Live Production URL** | https://vaultedu-crm.vercel.app |
| **GitHub Repository** | https://github.com/abhinavsingh27022006-boop/vaultedu-crm |
| **Case Study Track** | NOVA ’26 AI Hackathon (IIM Bangalore) — TAWG Creatology EduCRM Case |
| **Target Stack** | Next.js `15.5.31` (`^15.3.0`), React `19.1`, TypeScript `5.8`, Tailwind CSS `4.1`, Prisma ORM `6.6`, Supabase PostgreSQL (`ap-south-1` Mumbai), Vercel Serverless (`bom1` Mumbai) |
| **Live Verification Gate** | `12/12` `verify:live` HTTPS PASS (`hasLiveSmtp: true`, `hasEncryptionKey: true`, `hasJwtSecret: true`, `hasGeminiKey: true`, `db: connected`) |
| **Data Residency** | India — Mumbai (`ap-south-1` database, `bom1` Vercel compute region) |
| **Companion Artifacts** | [`architecture.md`](architecture.md) · [`architecture.svg`](architecture.svg) · [`SECURITY_NOTE.md`](SECURITY_NOTE.md) · [`COST_PER_USER.csv`](COST_PER_USER.csv) · [`PROBLEM_ANALYSIS_AND_SOLUTION.md`](PROBLEM_ANALYSIS_AND_SOLUTION.md) |

---

## 2. System Objectives & Success Metrics (KPIs)

VaultEdu CRM v3.0 optimizes three non-negotiable pillars simultaneously: **zero-trust security containment**, **counsellor workflow velocity**, and **sovereign unit economics**.

### 2.1 Security Containment KPIs

| Metric | Target / SLA | Enforcement Mechanism | Verification Source |
| :--- | :--- | :--- | :--- |
| **Raw Phone / Email Bytes in Client DOM & JSON** | `0 bytes` | `serializeLeadSafe()` / `serializeUserSafe()` allowlist DTOs + server-RAM-only decryption | `verify:sprint1`, `verify:sprint2`, `verify:live` (#6, #11, #12) |
| **Ciphertext / Hash / Password Exposure** | `0 keys` | Explicit stripping of `phoneEncrypted`, `emailEncrypted`, `phoneLookupHash`, `emailLookupHash`, `studentPasswordHash`, `passwordHash` | `verify:live` (#6, #11, #12), `verify:v3c` |
| **Session Kill-Switch Revocation SLA** | `<= 8 seconds` | Silent `GET /api/security/heartbeat` every `8,000 ms` inside `AppShell.tsx` | `verify:upgrade-a`, `verify:v3c`, `verify:live` (#10) |
| **Audit Ledger Cryptographic Integrity** | `100% valid` | Transactional SHA-256 hash chain (`sequenceNumber`, `prevHash`, `recordHash`, genesis `0×64`) | `POST /api/governance/audit/verify` |
| **Bulk Data Export Success Rate** | `0%` (`100%` HTTP `403`) | Hard-blocked `GET/POST /api/leads/export` + `GET /api/leads` query guards (`export=true`, `format=csv`, `limit>25`) | `verify:sprint2`, `verify:live` (#7) |
| **Pagination Scraping Cap** | `<= 25 rows / request` | Server-enforced `MAX_PAGE_LIMIT = 25` on `GET /api/leads` | `src/app/api/leads/route.ts` |
| **Insider Anomaly Detection** | `>= 15` views / `5 min` and `>= 3` copy/print / `10 min` | Automatic `anomalyFlag = true` inside `writeAuditLog()` and `/api/security/report-violation` | `src/lib/audit.ts`, `report-violation/route.ts` |

### 2.2 Operational Velocity KPIs

| Metric | Target / SLA | Enforcement Mechanism | Verification Source |
| :--- | :--- | :--- | :--- |
| **Warm-Lead `#1` Queue Pinning Latency** | `<= 5 seconds` | Student `10s` presence ping (`35s` online TTL) + Counsellor `5s` silent queue poll (`isOnlineNow` sorted first) | `verify:v3a`, `verify:live` (#12) |
| **First-Contact SLA Tracking Window** | `<= 15 minutes` | Configurable `OrgSetting.slaMinutes` (`default: 15`) stamps `Lead.slaDueAt` on capture and reassign | `src/lib/allocation.ts`, `/team` SLA Radar |
| **Duplicate Walk-In / Portal Leads** | `0 duplicates` | Keyed blind HMAC-SHA256 deduplication (`phoneLookupHash` & `emailLookupHash`) across kiosk, widget, CSV, and capture | `verify:sprint3a`, `verify:upgrade-a` |
| **Live Interaction Sync Audit Noise** | `0 audit rows` | `GET /api/leads/[id]/interactions`, `GET /api/meetings`, `POST /api/public/widget/ping`, and `200 OK` heartbeat emit zero audit entries | `verify:sprint3a`, `verify:v3a`, `verify:live` (#12) |
| **Counsellor Dossier Re-Open Latency** | Instant cache hit | Client-side `detailCacheRef` `Map` caches fetched dossiers and incrementally merges `4s` delta polls | `src/app/dashboard/page.tsx` |
| **AI Token Spend on Unchanged Leads** | `0 repeat tokens` | PostgreSQL `AiCache` keyed by `leadId` + `lastInteractionId` | `verify:sprint4`, `src/app/api/ai/assist/route.ts` |

### 2.3 Commercial Efficiency KPIs (200-Seat Primary Benchmark, Pre-GST Dec 2026 INR)

| Metric | 50-Seat Univ | **200-Seat EdTech (Primary)** | 500-Seat Group |
| :--- | :---: | :---: | :---: |
| **Platform-Only Cost / Seat / Month** | `₹123.90` | **`₹58.00`** | `₹42.80` |
| **All-In Loaded Cost / Seat / Month** | `₹286.49` | **`₹222.32`** | `₹207.46` |
| **Legacy SaaS + CPaaS + BSP Benchmark** | `₹2,800.00` | `₹2,800.00` | `₹2,800.00` |
| **Annual Institutional Savings vs. Legacy** | `₹15,08,104.88` | **`₹61,86,439.54`** *(`₹61.86L/yr`)* | `₹1,55,55,228.84` *(`₹1.56Cr/yr`)* |
| **Total Cost Reduction vs. Legacy** | `89.77%` | **`92.06%`** | `92.59%` |

> *Exact figures sourced verbatim from [`docs/COST_PER_USER.csv`](COST_PER_USER.csv) and [`src/components/UnitEconomicsSimulator.tsx`](../src/components/UnitEconomicsSimulator.tsx) (note: `₹61,86,439.54` is exact `12 × (₹5,60,000 − ₹44,463.372)`).*

---

## 3. Role-Based Access Control (RBAC) & Actor Matrix

VaultEdu CRM enforces least-privilege access at every API route handler via `enforcePerimeter(req, { requiredRoles })`. All staff accounts are created by a `MANAGER` — public staff self-signup does not exist.

| Actor / Role | Auth Mechanism & Token Scope | Allowed UI Surfaces & API Domains | Explicitly Allowed Capabilities | Hard Denials & Exact Error Codes |
| :--- | :--- | :--- | :--- | :--- |
| **Student / Parent** *(External Public / Widget)* | No auth for `/portal` (`/widget`) start & `/kiosk` check-in; HS256 `widgetToken` JWT (`24h` TTL, `aud: "vaultedu-widget"`, header `x-widget-token`) for session routes | `/portal` → `/widget`, `/kiosk`, `/economics`, `/api/public/*`, `/api/health` | Register enquiry with DPDP consent, optional `scrypt` return login, browse brochures, send Web Chat (auto-scrubbed), view **only** own `WEB_CHAT` messages & non-cancelled meetings, receive `.ics` emails & desktop pop-ups | Cannot access any staff `/api/*` (`401 UNAUTHENTICATED`); cannot read internal notes, calls, WhatsApp/SMS, or other students' records |
| **`COUNSELLOR`** *(Assigned Desk Staff)* | `vaultedu_session` HS256 `HttpOnly` JWT (`12h`) + `vaultedu_device` `HttpOnly` token (`30d`) + Office IP/CIDR allowlist | `/dashboard` (Cockpit, Kanban, My Schedule, Dialer), `/economics` | View/update **only assigned** leads (`<=25`/page), dispatch 7-channel gateway messages, schedule & remind own meetings, invoke Zero-PII AI Assist, inspect `Zero-Trust Proof`, trigger `Alt+L` lock | Unassigned lead/meeting access (`403 FORBIDDEN_ROLE`); `/team` & `/governance` APIs (`403 FORBIDDEN_ROLE`); CSV import (`403 FORBIDDEN_ROLE`); bulk export (`403 BLOCKED_EXPORT`); suspended/off-IP/unapproved device (`403 ACCOUNT_SUSPENDED` / `BLOCKED_IP` / `BLOCKED_DEVICE`) |
| **`TEAM_LEAD`** *(Floor Operations)* | Same Zero-Trust perimeter stack as `COUNSELLOR` | `/dashboard`, `/team`, `/economics` | All counsellor capabilities across floor leads (filterable by `assignedToId`), SLA Breach Radar, manual & Smart Auto-Reassign (`1–25` leads), Encrypted Bulk CSV Import (`<=100` rows, consent-gated) | `/governance` APIs including staff provision/suspend, IP/device management, audit verify, DPDP erasure & breach report (`403 FORBIDDEN_ROLE`); bulk export (`403 BLOCKED_EXPORT`) |
| **`MANAGER`** *(Executive & DPO Control)* | Same Zero-Trust perimeter stack as `COUNSELLOR` | `/dashboard`, `/team`, `/governance`, `/economics` | Full Team Lead powers + Two-Key staff onboarding & suspension, workstation `APPROVED`/`REVOKED`, Office IP/CIDR allowlist CRUD, `OrgSetting` policy controls, SHA-256 chain verify, DPDP Rule 8 erasure, Rule 7 72h DPBI report | Bulk export permanently disabled even for Managers (`403 BLOCKED_EXPORT`); self-suspend (`400 CANNOT_SUSPEND_SELF`); self-demote (`400 CANNOT_DEMOTE_SELF`); Manager downgrade (`400 PROTECTED_ROLE`); revoking own active workstation (`400 CANNOT_REVOKE_SELF`); deleting last active IP rule matching caller (`400 LAST_MATCHING_RULE`); auto-reassigning with zero active peers (`409 NO_ACTIVE_COUNSELLORS`) |

---

## 4. Detailed Technical Functional Requirements (`FR-1` – `FR-8`)

### FR-1: Zero-Trust Perimeter & Two-Key Staff Lifecycle

- **Network Perimeter (`src/lib/ip.ts`, `src/lib/perimeter.ts`):**
  - `extractClientIp()` parses `x-forwarded-for` (first hop) or `x-real-ip` and normalizes IPv4-mapped IPv6 addresses (`::ffff:x.x.x.x`).
  - `isIpAllowed()` matches exact IPv4/IPv6, loopback equivalence (`127.0.0.1` ↔ `::1`), and bitwise IPv4 CIDR ranges against active `OfficeIpAllowlist` rows (15s TTL in-memory cache with immediate invalidation via `invalidateIpAllowlistCache()`).
  - Non-allowlisted requests fail closed with HTTP `403 BLOCKED_IP` and append an immutable `AuditAction.BLOCKED_IP` ledger record.
  - Sandbox simulation supports `x-simulate-home-ip: true` header or `vaultedu_sim_home_ip` `HttpOnly` cookie resolving to `49.36.122.18` (`SIMULATED_HOME_IP`).
- **Workstation Token Binding:**
  - `vaultedu_device` stores a 32-byte random hex token in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie (`30-day` TTL). PostgreSQL persists only `tokenHash = sha256(rawToken)` and `fingerprintHash` (`RegisteredDevice`).
  - Missing, `PENDING`, or `REVOKED` tokens fail closed with `403 BLOCKED_DEVICE` and write `AuditAction.BLOCKED_DEVICE`.
- **Two-Key Staff Provisioning (`POST /api/governance/users`):**
  - **Key 1 (Identity):** `MANAGER` creates staff identity (`COUNSELLOR` or `TEAM_LEAD`, normalized specialties, `scrypt` `passwordHash`, `maxActiveLeads`: `40` for Counsellor / `60` for Team Lead) with **zero** auto-approved devices. Emits `STAFF_PROVISION`.
  - **Key 2 (Workstation Approval):** First login from an unregistered workstation is rejected on data endpoints with `403 BLOCKED_DEVICE` until a `MANAGER` approves the device via `PATCH /api/governance/devices/[id]` (`APPROVE_DEVICE`).
- **Instant Offboarding & 8-Second Kill-Switch (`PATCH /api/governance/users/[id]`, `GET /api/security/heartbeat`):**
  - Suspending a staff member sets `isActive = false`, optionally revokes all non-`REVOKED` devices (`revokedDevicesCount`), and automatically reallocates all open non-erased leads (`ENROLLED`/`LOST` excluded) via `allocateCounsellor(lead.programInterest, target.id)` (`reassignedLeadsCount`). Writes `STAFF_STATUS_CHANGE`.
  - Login immediately denies suspended accounts with `403 ACCOUNT_SUSPENDED`.
  - `AppShell.tsx` polls `GET /api/security/heartbeat` every `8,000 ms` (paused when `document.hidden`). On `200 OK`, zero audit entries are written. On `403` (`ACCOUNT_SUSPENDED`, `BLOCKED_IP`, `BLOCKED_DEVICE`), the UI immediately locks onto `PerimeterBlockedScreen`.
- **Judge Sandbox Gate (`POST /api/security/sandbox-enroll`):**
  - Active only when `DEMO_MODE !== "false"`; setting `DEMO_MODE=false` in production hard-blocks enrollment with `403 DEMO_MODE_DISABLED`.

### FR-2: Anti-Exfiltration & Analog Deterrence

- **Document-Level Copy / Cut / Select-All / Print / Context-Menu Interception (`src/components/ForensicWatermark.tsx`):**
  - `useAntiExfiltrationGuard` registers **capture-phase** document listeners (`keydown`, `copy`, `cut`, `contextmenu`).
  - `Ctrl/Cmd+P` is blocked **globally** including inside inputs.
  - `Ctrl/Cmd+A`, `Ctrl/Cmd+C`, `Ctrl/Cmd+X`, `copy`, `cut`, and `contextmenu` are blocked everywhere outside active editable elements (`INPUT`, `TEXTAREA`, `SELECT`, `contenteditable="true"`).
  - Active clipboard overwrite replaces `text/plain` clipboard payload with:
    `[BLOCKED BY VAULTEDU ZERO-TRUST POLICY — INCIDENT LOGGED TO SHA-256 AUDIT LEDGER]`
  - Text selection ranges are cleared immediately (`window.getSelection()?.removeAllRanges()`).
- **Violation Telemetry & 3-Strike Escalation (`POST /api/security/report-violation`):**
  - Client-side module-level debounce caps telemetry at `1` call per `2,000 ms` and attaches active `leadId` when viewing a dossier.
  - Server logs `AuditAction.BLOCKED_COPY_PRINT` (`COPY_ATTEMPT`, `CUT_ATTEMPT`, `PRINT_ATTEMPT`, `CONTEXT_MENU`). When an actor accumulates **`>= 3`** such violations in a `10-minute` rolling window, `anomalyFlag = true` is set with reason `"Repeated analog/clipboard exfiltration attempts (>=3 in 10 mins)"`.
- **Asymmetric Export Block & Row Cap:**
  - `GET /api/leads/export` and `POST /api/leads/export` permanently return `403 BLOCKED_EXPORT` across **all roles** (including `MANAGER`) and log `AuditAction.BLOCKED_EXPORT`.
  - `GET /api/leads` blocks `export=true`, `format=csv`, or `limit > 25` with `403 BLOCKED_EXPORT` and audit log; valid pages cap strictly at `25` rows (`default: 20`).
- **Forensic Watermark & Desk Privacy Lock (`AppShell.tsx`):**
  - `<ForensicWatermark>` renders a fixed diagonal `18-tile` rotated (`-24°`), low-opacity (`0.045`), `pointer-events-none` overlay stamped `userName • deviceName • detectedIp • HH:MM` (refreshed every `60s`).
  - **`Lock Desk` (`Alt+L`)** toggles a full-viewport blurred privacy shield across `/dashboard`, `/team`, and `/governance` to defeat shoulder-surfing without terminating the session.

### FR-3: Zero-PII Omnichannel Gateway (7 Channels)

- **Single Dispatch Contract (`src/lib/gateway.ts`):**
  - All 7 `ChannelType`s route through `sendOutboundViaGateway()` (outbound) and `ingestInboundViaGateway()` (inbound): `CALL`, `WHATSAPP`, `SMS`, `EMAIL`, `WEB_CHAT`, `VIDEO`, `WALK_IN`.
  - Checks RBAC (counsellors own-leads only), `consentStatus === GRANTED` (`403 CONSENT_BLOCKED`), and DPDP Rule 10 minor lock (`isMinor && !guardianConsentVerified && channel !== WALK_IN` → `403 MINOR_GUARDIAN_CONSENT_REQUIRED`).
- **Strict Masked DTOs (`src/lib/serializers.ts`):**
  - `serializeLeadSafe()` exposes `phoneMasked` (`+91-XXXXXX4821`), `emailMasked` (`ar***@gmail.com`), `hasStudentAccount`, `allowLiveEmail`, `isOnlineNow` (`<=35s`), and `lastActivity` — physically omitting encrypted blobs, lookup hashes, and password hashes.
  - `serializeUserSafe()` explicitly omits `passwordHash`.
- **In-RAM Resolution & Live Gmail SMTP + RFC-5545 `.ics` Mailer (`src/lib/mailer.ts`):**
  - Outbound `EMAIL` / `CALL` / `WHATSAPP` / `SMS` decrypt `emailEncrypted` or `phoneEncrypted` strictly inside server memory to resolve the destination address/number; values are never returned or logged.
  - `sendRealEmailIfPermitted()` sends real Gmail SMTP emails via `nodemailer` **only when `allowLiveEmail === true`** (preventing accidental emails to synthetic seeded records), enforces an `8,000 ms` SMTP timeout with graceful `SIMULATED_FALLBACK`, attaches RFC-5545 `.ics` calendar requests (`METHOD:REQUEST`, `BEGIN:VEVENT`), and zeros the local variable (`decryptedEmail = ""`) in `finally`.
- **WhatsApp Oct-2026 Cost Optimizer:**
  - Models Meta India direct INR billing (`₹0` BSP markup): Utility/Service messages inside the 24h Customer Service Window / utility templates at **`₹0.115/msg`** (first `1,000` org msgs/month free) vs. Marketing templates at **`₹0.8631/msg`** — tagging meeting confirmations and reminders explicitly as `UTILITY` (`estimatedCostInr: 0.115`).
- **Ephemeral Video Rooms & Chat Handoff:**
  - Outbound `VIDEO` generates an ephemeral `https://meet.jit.si/vaultedu-<lead6>-<hex>` room (or meeting-scoped `vaultedu-meet-<lead5>-<hex>`). If the lead has prior `WEB_CHAT` activity or `pushInviteToWebChat === true`, a `VIDEO_HANDOFF` card is pushed automatically into the student's Web Chat timeline.
- **Deterministic Inline Regex PII Scrubber (`src/lib/pii-scrubber.ts`):**
  - `scrubInlinePII()` runs before database persistence on every inbound/outbound body and meeting note, replacing matches in strict priority order:
    1. Explicit `+91` Indian mobile numbers → `[REDACTED-PHONE]`
    2. 12-digit Aadhaar numbers (`XXXX XXXX XXXX` / hyphenated / bare) → `[REDACTED-AADHAAR]`
    3. Email addresses → `[REDACTED-EMAIL]`
    4. Remaining 10-digit Indian mobile numbers (optional `91`/`0` prefix) → `[REDACTED-PHONE]`
  - Persists `piiRedactedCount` on `Interaction` for governance telemetry.

### FR-4: Public Intake Surfaces (`/portal` → `/widget` & `/kiosk`)

- **Interactive Student Admissions Portal (`/portal` redirects server-side to `/widget`):**
  - Brochure / fee-structure actions emit `POST /api/public/widget/activity` updating `Lead.lastOnlineAt` and `Lead.lastActivity` (optionally logging `[Portal Activity]` into `WEB_CHAT`).
  - `POST /api/public/widget/start` deduplicates against non-erased leads by `phoneLookupHash` or `emailLookupHash`, optionally hashes student password with `scrypt`, sets `allowLiveEmail = true` when a student supplies a real email, sends a non-blocking branded welcome email, and returns a signed HS256 `widgetToken` (`24h`, `aud: "vaultedu-widget"`).
  - Return student login (`POST /api/public/widget/login`) authenticates via `emailLookupHash` or `phoneLookupHash` + `verifyPassword()` (`timingSafeEqual`).
  - `POST /api/public/widget/ping` runs every **`10 seconds`** from the student browser updating **only** `Lead.lastOnlineAt` (supports `{ offline: true }` on tab exit); emits zero interactions and zero audit logs. Server computes `isOnlineNow` using a **`35-second` TTL**.
  - `GET /api/public/widget/messages` returns strictly `WEB_CHAT` messages + non-cancelled `ScheduledMeeting` rows for the scoped `leadId` — triggering **OS Web Notifications** (`Notification` API) and a **Web Audio API chime** on counsellor replies, video handoffs, or scheduled meeting cards.
- **Campus Reception Walk-In Kiosk (`/kiosk`, `POST /api/public/kiosk/checkin`):**
  - Requires explicit `consentGranted: true` (`DPDP-2027-v1.0`), captures dynamic `<18` guardian verification fields (`guardianName`, `guardianConsentVerified`), deduplicates via `captureOrDeduplicateLead()` (`phoneLookupHash` HMAC-SHA256), routes to a specialization-matched counsellor, generates a `VK-<4-char>-<2-digit>` token, and records a `WALK_IN` interaction via `ingestInboundViaGateway()`.

### FR-5: Counsellor High-Velocity Cockpit (`/dashboard`)

- **4 Integrated Workspace Modes:**
  1. **Cockpit View (3-Pane):** Priority queue (left), masked dossier & unified 7-channel chronological timeline (center), channel composer + AI Assist + Zero-Trust Proof drawer (right).
  2. **6-Stage Kanban Pipeline (`KanbanPipelineBoard.tsx`):** Drag/button stage transitions across the 6 active pipeline columns (`NEW_LEAD`, `ATTEMPTED`, `CONNECTED`, `COUNSELLING`, `APPLICATION_STARTED`, `ENROLLED`; `LOST` is tracked separately inside the `PipelineStage` enum).
  3. **My Schedule Day Planner (`/api/meetings`):** Lists today/upcoming counselling sessions (`VIDEO`, `CALL`, `WALK_IN`) with status updates (`SCHEDULED`, `COMPLETED`, `CANCELLED`), Jitsi launch links, and 1-click multi-channel reminder pings (`POST /api/meetings/[id]/remind` → Web Chat card + Gmail `.ics` invite + WhatsApp utility receipt).
  4. **Power-Dialer Focus Mode:** Streamlined rapid-call queue with masked dialing, call timer, and quick disposition logging via `POST /api/gateway/send`.
- **Warm-Lead `#1` Priority Sorting (`GET /api/leads`):**
  - Deterministic server-side sort across paginated online/offline queries: **(1)** `isOnlineNow === true` ordered by `lastOnlineAt desc`, **(2)** SLA-breached `NEW_LEAD` (`!firstContactedAt && slaDueAt < now`), **(3)** `updatedAt desc`.
- **Silent Polling Hygiene & In-Memory Detail Cache:**
  - `5s` silent queue refresh (`GET /api/leads`), `4s` delta timeline poll (`GET /api/leads/[id]/interactions?after=<iso>`), `30s` meeting agenda sync (`GET /api/meetings`), and `8s` kill-switch heartbeat — all guarded by `document.hidden` and `inFlight`/`loadingDossierRef` locks so polls never collide or spam `VIEW_PROFILE`.
  - `detailCacheRef` (`Map<string, LeadDetailCacheEntry>`) renders cached dossiers instantaneously on repeat selection and updates incrementally as delta polls or meetings arrive.
- **Zero-Trust Proof Inspector:** Modal displaying exact masked fields returned to the browser, confirmation of omitted ciphertext/hashes, and the live `64-char` SHA-256 `recordHash` and `sequenceNumber` logged for that dossier view.

### FR-6: Privacy-Safe AI Assist (`POST /api/ai/assist`, `src/lib/ai.ts`)

- **Model & SDK:** `@google/genai` targeting **`gemini-3.5-flash-lite`** with strict JSON output (`responseMimeType: "application/json"`) and `8,000 ms` timeout. No incompatible sampling parameters (`temperature`, `topP`, `topK`, `frequencyPenalty`, `presencePenalty`) are passed.
- **Pre-Egress Tokenization & Inspectable Proof:**
  - `stripIdentityAndPii()` replaces full/token occurrences of student name with `[STUDENT]`, guardian name with `[GUARDIAN]`, and executes `scrubInlinePII()` across the last `12` timeline interactions before calling Gemini.
  - Response returns `piiStrippedProof` (`rawNameRemoved`, `rawContactRemoved`, `payloadPreview` capped at `140` chars) rendered inside the UI.
- **Zero-Repeat-Token Caching:** PostgreSQL `AiCache` stores `briefJson` + `draftEn` + `draftHinglish` keyed by `leadId` + `lastInteractionId`. Unchanged timelines return `source: "postgres-cache"` with zero external API tokens.
- **Deterministic Local Fallback:** Missing `GEMINI_API_KEY`, timeout (`>8s`), or schema failure seamlessly falls back to `buildDeterministicFallback()` (`source: "deterministic-fallback"`).
- **DPDP Rule 10 `<18` Minor Prohibition:** For any lead with `isMinor === true`, system instructions prohibit behavioral intent scoring, urgency labeling, persuasion, or profiling; `prioritySignal` is hard-locked to `"SLA-ONLY (DPDP Rule 10: Behavioral Profiling Disabled for <18)"` and drafts remain strictly parent/guardian-inclusive.

### FR-7: Team Lead Delegation & Encrypted Ingestion (`/team`)

- **15-Minute SLA Breach Radar (`GET /api/team/overview`):** Flags active `NEW_LEAD` records with `firstContactedAt === null && slaDueAt < now && consentStatus === GRANTED`, displaying `minutesOverdue`, live counsellor utilization (`activeLeadCount / maxActiveLeads`), 7-stage funnel counts, and latest `20` redacted cross-floor interactions.
- **Weighted Round-Robin Specialist Routing (`src/lib/allocation.ts`):**
  - Selects active `COUNSELLOR`s matching normalized program specialty tokens (`split(",")`, ignoring `"all"`/`"general"`), preferring specialists below `maxActiveLeads`, then any under-cap counsellor, ordered by ascending active-lead count with deterministic `id.localeCompare()` tie-breaking. Computes `slaDueAt = now + OrgSetting.slaMinutes`.
- **1-Click Smart Auto-Reassign (`POST /api/team/reassign`):** Accepts `1–25` `leadIds` with explicit `targetCounsellorId` or `autoAllocate: true` (excluding current owner), resets `slaDueAt`, and logs `REASSIGN_LEAD` per lead.
- **Encrypted Bulk CSV Import (`POST /api/leads/import-csv`):**
  - Restricted to `TEAM_LEAD` and `MANAGER`. Uses an RFC-4180 parser (`<=100` rows, `<=50,000` chars), requires headers `fullName`, `age`, `phone`, `programInterest`, `consentGranted` (optional `email`, `campusOrTrack`).
  - Skips non-consented rows (`skippedNoConsent`) and malformed rows (`skippedInvalid`), HMAC-deduplicates existing phones (`deduplicated` + logs `CSV_REPEAT_INQUIRY`), encrypts new phone/email with AES-256-GCM at rest, auto-locks `<18` minors (`guardianConsentVerified: false`), allocates via `allocateCounsellor()`, and writes **one** aggregate, PII-free `CSV_IMPORT` audit record.

### FR-8: Manager Governance, DPDP Act 2027 & Unit Economics (`/governance`, `/economics`)

- **Append-Only SHA-256 Audit Ledger (`src/lib/audit.ts`):**
  - Every security and workflow mutation inserts an `AuditLog` row inside `prisma.$transaction` linking monotonic `sequenceNumber`, `prevHash` (genesis `"0".repeat(64)`), and `recordHash = SHA256(JSON({ seq, prevHash, actorId, leadId, action, ipAddress, deviceId, createdAtIso }))`.
  - `POST /api/governance/audit/verify` recomputes every link `1..N` and reports `{ valid, totalRecords, brokenAtSequence? }`.
  - Velocity anomaly check flags `>= 15` `VIEW_PROFILE` events by one actor inside `5 min` (plus `>= 3` `BLOCKED_COPY_PRINT` in `10 min` in `report-violation`).
- **DPDP Act 2027 Statutory Controls:**
  - **Rule 10 (Minors `<18`):** Gateway blocks remote outbound (`CALL`/`WHATSAPP`/`SMS`/`EMAIL`/`WEB_CHAT`/`VIDEO`) and meeting scheduler blocks remote `VIDEO`/`CALL` until `guardianConsentVerified = true` via `PATCH /api/leads/[id]`; AI profiling disabled.
  - **Rule 8 (Right to Erasure — `POST /api/governance/dpdp/erase/[leadId]`):** Atomically overwrites `fullName` → `Erased Principal #<last6>`, `phoneEncrypted` → `"ERASED_DPDP_RULE_8"`, `phoneMasked`/`emailMasked` → `"[ERASED]"`, `phoneLookupHash` → `"erased_<id>"`, clears `emailEncrypted`/`guardianName`, sets `consentStatus = ERASED` & `erasedAt`, purges all `Interaction.bodyRedacted` bodies to `"[Content purged per DPDP Act Right to Erasure]"`, deletes `AiCache`, preserves aggregate funnel counts (`stage`), and writes `ERASE_PII`.
  - **Rule 7 (72-Hour Breach Notice — `POST /api/governance/dpdp/breach-report`):** Generates structured preliminary report `DPBI-72H-YYYYMMDD-XXXXXX` with `+72h` statutory deadline, flagged actors, blocked attempt counts (`BLOCKED_IP`, `BLOCKED_DEVICE`, `BLOCKED_EXPORT`), live chain verification status, containment actions, and logs `GENERATE_BREACH_REPORT`.
- **Interactive Unit Economics (`/economics`):** Public client simulator (`src/components/UnitEconomicsSimulator.tsx`) supporting 50 / 200 / 500-seat presets and custom seat, voice, WhatsApp, SMS, and AI sliders in exact parity with `docs/COST_PER_USER.csv`.

---

## 5. Data Model & Cryptographic Specification

### 5.1 Complete PostgreSQL Schema — 9 Models (`prisma/schema.prisma`)

| # | Prisma Model (Table) | Key Fields & Relations | Encryption / Masking Posture | Key Indexes |
| :---: | :--- | :--- | :--- | :--- |
| 1 | **`User`** | `id`, `name`, `email` (`@unique`), `passwordHash`, `role` (`UserRole`), `specialization`, `maxActiveLeads` (`40`), `isActive` (`true`), relations to devices, leads, interactions, audit logs, meetings | `passwordHash` (`scrypt` salted hash) — stripped by `serializeUserSafe()` | `@unique(email)` |
| 2 | **`RegisteredDevice`** | `id`, `userId` (FK cascade), `deviceName`, `fingerprintHash` (`@unique`), `tokenHash` (`@unique`), `status` (`DeviceStatus`), `lastIp`, `approvedBy`, `revokedAt` | Stores SHA-256 hashes only — raw cookie token never persisted | `@@index([userId, status])` |
| 3 | **`OfficeIpAllowlist`** | `id`, `label`, `ipOrCidr` (`@unique`), `isActive`, `createdBy` | Non-PII CIDR/IP allowlist rules | `@unique(ipOrCidr)` |
| 4 | **`Lead`** | `id`, `fullName`, `age`, `isMinor`, `guardianConsentVerified`, `guardianName`, `phoneEncrypted`, `phoneMasked`, `phoneLookupHash` (`@unique`), `emailEncrypted`, `emailMasked`, `emailLookupHash`, `studentPasswordHash`, `allowLiveEmail`, `lastOnlineAt`, `lastActivity`, `programInterest`, `campusOrTrack`, `sourceChannel`, `stage`, `assignedToId` (FK `SetNull`), `slaDueAt`, `firstContactedAt`, `nextFollowupAt`, `consentStatus`, `consentTimestamp`, `consentNoticeVersion` (`"DPDP-2027-v1.0"`), `erasedAt` | AES-256-GCM encrypted contacts + HMAC-SHA256 blind lookups + `scrypt` student password — all stripped by `serializeLeadSafe()` | `@@index([assignedToId, stage])`, `@@index([slaDueAt])`, `@@index([consentStatus])`, `@@index([emailLookupHash])` |
| 5 | **`ScheduledMeeting`** *(`@@map("scheduled_meetings")`)* | `id`, `leadId` (FK cascade), `counsellorId` (FK cascade), `title`, `channel`, `scheduledAt`, `durationMins` (`30`), `joinUrl`, `location`, `notesRedacted`, `status` (`MeetingStatus`), `reminderSentAt` | `notesRedacted` scrubbed by `scrubInlinePII()`; targets decrypted only in server RAM for `.ics`/email | `@@index([counsellorId, scheduledAt])`, `@@index([leadId, scheduledAt])` |
| 6 | **`Interaction`** | `id`, `leadId` (FK cascade), `channel`, `direction`, `bodyRedacted`, `piiRedactedCount`, `metadata` (`Json`), `actorId` (FK `SetNull`), `createdAt` | `bodyRedacted` scrubbed pre-insert; metadata stores masked target only | `@@index([leadId, createdAt])` |
| 7 | **`AuditLog`** | `id`, `sequenceNumber` (`@unique`), `actorId` (FK `SetNull`), `actorEmail`, `leadId`, `action` (`AuditAction`), `ipAddress`, `deviceId`, `details`, `anomalyFlag`, `anomalyReason`, `prevHash`, `recordHash`, `createdAt` | Append-only ledger — zero raw student phone/email | `@@index([actorId, action, createdAt])`, `@@index([anomalyFlag])`, `@@index([sequenceNumber])` |
| 8 | **`AiCache`** | `id`, `leadId` (`@unique`, FK cascade), `lastInteractionId`, `briefJson`, `draftEn`, `draftHinglish`, `updatedAt` | Generated strictly from tokenized `[STUDENT]`/`[GUARDIAN]` prompts | `@unique(leadId)` |
| 9 | **`OrgSetting`** | `id` (`"default"`), `institutionName`, `institutionMode`, `enforceIpLock`, `enforceDeviceLock`, `slaMinutes` (`15`), `anomalyViewThreshold` (`15`), `anomalyWindowMinutes` (`5`), `updatedAt` | Non-PII singleton configuration | `@id("default")` |

### 5.2 Complete Enum Catalog — 9 Enums (`prisma/schema.prisma`)

| Enum | Exact Members |
| :--- | :--- |
| **`UserRole`** | `COUNSELLOR`, `TEAM_LEAD`, `MANAGER` |
| **`DeviceStatus`** | `PENDING`, `APPROVED`, `REVOKED` |
| **`ChannelType`** | `CALL`, `WHATSAPP`, `SMS`, `EMAIL`, `WEB_CHAT`, `VIDEO`, `WALK_IN` |
| **`InteractionDirection`** | `INBOUND`, `OUTBOUND`, `SYSTEM` |
| **`PipelineStage`** | `NEW_LEAD`, `ATTEMPTED`, `CONNECTED`, `COUNSELLING`, `APPLICATION_STARTED`, `ENROLLED`, `LOST` |
| **`ConsentStatus`** | `GRANTED`, `WITHDRAWN`, `ERASED` |
| **`AuditAction`** *(20 types)* | `LOGIN_SUCCESS`, `VIEW_PROFILE`, `VIEW_TIMELINE`, `SEND_COMMUNICATION`, `UPDATE_STAGE`, `REASSIGN_LEAD`, `BLOCKED_IP`, `BLOCKED_DEVICE`, `BLOCKED_EXPORT`, `APPROVE_DEVICE`, `REVOKE_DEVICE`, `WITHDRAW_CONSENT`, `ERASE_PII`, `GENERATE_BREACH_REPORT`, `AI_ASSIST`, `BLOCKED_COPY_PRINT`, `CSV_IMPORT`, `SCHEDULE_MEETING`, `STAFF_PROVISION`, `STAFF_STATUS_CHANGE` |
| **`MeetingStatus`** | `SCHEDULED`, `COMPLETED`, `CANCELLED` |
| **`InstitutionMode`** | `EDTECH_200`, `UNIVERSITY_50` |

### 5.3 Cryptographic Primitives & Key Material (`src/lib/crypto.ts`, `src/lib/auth.ts`, `src/lib/audit.ts`)

| Mechanism | Algorithm & Parameters | Format / Encoding | Purpose |
| :--- | :--- | :--- | :--- |
| **Field Encryption at Rest** | `AES-256-GCM` (`node:crypto`), 32-byte `ENCRYPTION_KEY` (64 hex), random `12-byte` IV, GCM AuthTag | `ivHex:authTagHex:cipherHex` | Encrypts `Lead.phoneEncrypted` and `Lead.emailEncrypted` |
| **Blind Lookup & Deduplication** | `HMAC-SHA256` keyed by `ENCRYPTION_KEY` | 64-char hex digest | Normalized last-10 phone (`phoneLookupHash`) & lowercased email (`emailLookupHash`) |
| **Password Hashing** | `crypto.scryptSync`, random `16-byte` salt, `64-byte` derived key, `crypto.timingSafeEqual` | `saltHex:derivedHex` | `User.passwordHash` and `Lead.studentPasswordHash` |
| **Tamper-Evident Audit Chain** | `SHA-256` over canonical JSON (`seq`, `prevHash`, `actorId`, `leadId`, `action`, `ipAddress`, `deviceId`, `createdAtIso`) | 64-char hex digest (`0×64` genesis) | `AuditLog.prevHash` → `AuditLog.recordHash` chain + `RegisteredDevice.tokenHash`/`fingerprintHash` |
| **Session & Widget Tokens** | `HS256` JWT via `jose` (`JWT_SECRET`) | `HttpOnly; SameSite=Lax; Secure` cookie (`12h` staff) or header token (`24h` widget, `aud: "vaultedu-widget"`) | Stateless staff & scoped student authentication |

---

## 6. Complete API Contract Surface (39 Route Handlers)

Every live `src/app/api/**/route.ts` handler is listed below with its exact HTTP methods, perimeter/role requirements, and audit side-effect contract.

### 6.1 Health, Auth & Perimeter (8 Routes)

| Route Path | Methods | Auth / Role Gate | Audit Side-Effect |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | `0` audit rows (DB + env readiness probe) |
| `/api/auth/login` | `POST` | Public (`isActive` check) | Writes `LOGIN_SUCCESS` |
| `/api/auth/logout` | `POST` | Public (clears `vaultedu_session` only) | `0` audit rows |
| `/api/auth/me` | `GET` | Session JWT (`authenticateSession`) | `0` audit rows (read-only status) |
| `/api/security/heartbeat` | `GET` | `enforcePerimeter` (any role) | **`0` audit rows on `200 OK`** (`BLOCKED_IP`/`BLOCKED_DEVICE` on `403`) |
| `/api/security/report-violation` | `POST` | `enforcePerimeter` (any role) | Writes `BLOCKED_COPY_PRINT` (anomaly at `>=3/10m`) |
| `/api/security/sandbox-enroll` | `POST` | Session JWT + `DEMO_MODE !== "false"` | Writes `APPROVE_DEVICE` |
| `/api/security/simulate-perimeter` | `POST` | Session JWT | `0` audit rows (toggles simulation cookie) |

### 6.2 Public Student Portal & Campus Kiosk (7 Routes)

| Route Path | Methods | Auth / Role Gate | Audit Side-Effect |
| :--- | :--- | :--- | :--- |
| `/api/public/kiosk/checkin` | `POST` | Public (explicit `consentGranted: true`) | `0` audit rows (HMAC dedup + `WALK_IN` interaction) |
| `/api/public/widget/start` | `POST` | Public (explicit `consentGranted: true`) | `0` audit rows (HMAC dedup + welcome email if real) |
| `/api/public/widget/login` | `POST` | Public (HMAC lookup + `scrypt` verify) | `0` audit rows |
| `/api/public/widget/activity` | `POST` | `x-widget-token` JWT (`verifyWidgetToken`) | `0` audit rows (updates `lastOnlineAt` / `lastActivity`) |
| `/api/public/widget/ping` | `POST` | `x-widget-token` JWT (`verifyWidgetToken`) | **`0` audit rows, `0` interactions** (10s presence heartbeat) |
| `/api/public/widget/message` | `POST` | `x-widget-token` JWT (`verifyWidgetToken`) | `0` audit rows (inline PII-scrubbed `WEB_CHAT`) |
| `/api/public/widget/messages` | `GET` | `x-widget-token` JWT (`verifyWidgetToken`) | **`0` audit rows** (strictly `WEB_CHAT` + non-cancelled meetings) |

### 6.3 Leads, Bulk Controls, Unified Gateway, Meetings & AI (12 Routes)

| Route Path | Methods | Auth / Role Gate | Audit Side-Effect |
| :--- | :--- | :--- | :--- |
| `/api/leads` | `GET` | `enforcePerimeter` (any role; Counsellor scoped) | **`0` audit rows on valid `<=25` read** (`BLOCKED_EXPORT` on `export=true`, `csv`, or `limit>25`) |
| `/api/leads/capture` | `POST` | `enforcePerimeter` (any role) | `0` audit rows (HMAC dedup + allocation) |
| `/api/leads/export` | `GET`, `POST` | Session JWT (hard-blocked all roles) | Always `403` + writes `BLOCKED_EXPORT` |
| `/api/leads/import-csv` | `POST` | `enforcePerimeter` (`TEAM_LEAD`, `MANAGER`) | Writes `1` aggregate PII-free `CSV_IMPORT` row |
| `/api/leads/[id]` | `GET`, `PATCH` | `enforcePerimeter` (Counsellor: assigned only) | `GET`: `VIEW_PROFILE` (anomaly `>=15/5m`) · `PATCH`: `UPDATE_STAGE` |
| `/api/leads/[id]/interactions` | `GET` | `enforcePerimeter` (Counsellor: assigned only) | **`0` audit rows** (`4s` silent delta poll) |
| `/api/gateway/send` | `POST` | `enforcePerimeter` (Counsellor: assigned only) | Writes `SEND_COMMUNICATION` inside `gateway.ts` |
| `/api/gateway/simulate-inbound` | `POST` | `enforcePerimeter` (Counsellor: assigned only) | `0` audit rows (inline PII scrub + `ATTEMPTED` → `CONNECTED`) |
| `/api/meetings` | `GET`, `POST` | `enforcePerimeter` (Counsellor: own only) | `GET`: **`0` audit rows** · `POST`: `SCHEDULE_MEETING` |
| `/api/meetings/[id]` | `PATCH` | `enforcePerimeter` (Counsellor: own only) | `0` audit rows (status/reschedule + scrubbed notes) |
| `/api/meetings/[id]/remind` | `POST` | `enforcePerimeter` (Counsellor: own only) | `0` audit rows (Web Chat + `.ics` email + WA utility receipt) |
| `/api/ai/assist` | `POST` | `enforcePerimeter` (Counsellor: assigned only) | Writes `AI_ASSIST` on fresh run (`0` on `AiCache` hit) |

### 6.4 Team Operations & Manager Governance (12 Routes)

| Route Path | Methods | Auth / Role Gate | Audit Side-Effect |
| :--- | :--- | :--- | :--- |
| `/api/team/overview` | `GET` | `enforcePerimeter` (`TEAM_LEAD`, `MANAGER`) | `0` audit rows |
| `/api/team/reassign` | `POST` | `enforcePerimeter` (`TEAM_LEAD`, `MANAGER`) | Writes `REASSIGN_LEAD` per reassigned lead |
| `/api/governance/overview` | `GET` | `enforcePerimeter` (`MANAGER`) | `0` audit rows (`groupBy`/`aggregate` summary) |
| `/api/governance/settings` | `PATCH` | `enforcePerimeter` (`MANAGER`) | `0` audit rows (invalidates `OrgSetting` cache) |
| `/api/governance/ip-allowlist` | `POST` | `enforcePerimeter` (`MANAGER`) | `0` audit rows (invalidates IP allowlist cache) |
| `/api/governance/ip-allowlist/[id]` | `DELETE` | `enforcePerimeter` (`MANAGER`) | `0` audit rows (`LAST_MATCHING_RULE` guard) |
| `/api/governance/devices/[id]` | `PATCH` | `enforcePerimeter` (`MANAGER`) | Writes `APPROVE_DEVICE` or `REVOKE_DEVICE` |
| `/api/governance/users` | `POST` | `enforcePerimeter` (`MANAGER`) | Writes `STAFF_PROVISION` |
| `/api/governance/users/[id]` | `PATCH` | `enforcePerimeter` (`MANAGER`) | Writes `STAFF_STATUS_CHANGE` |
| `/api/governance/audit/verify` | `POST` | `enforcePerimeter` (`MANAGER`) | `0` audit rows (read-only full hash-chain check) |
| `/api/governance/dpdp/erase/[leadId]` | `POST` | `enforcePerimeter` (`MANAGER`) | Writes `ERASE_PII` |
| `/api/governance/dpdp/breach-report` | `POST` | `enforcePerimeter` (`MANAGER`) | Writes `GENERATE_BREACH_REPORT` |

---

## 7. Non-Functional Requirements, Performance & Live-vs-Simulated Boundaries

### 7.1 Serverless Performance & Resilience Invariants

- **Region Co-Location:** `vercel.json` pins serverless functions to `"regions": ["bom1"]` (Mumbai), matching Supabase PostgreSQL in `ap-south-1` (Mumbai) to minimize cross-region TLS/DB round-trip latency and preserve Indian data residency.
- **Connection-Pool Discipline (`P2024` Prevention):** Critical serverless paths (`enforcePerimeter`, `GET /api/leads`, `GET /api/governance/overview`) execute Prisma queries **sequentially** rather than bursting parallel connections under `connection_limit=1` pooler constraints, and consolidate aggregates via `groupBy` / `aggregate`.
- **In-Memory Perimeter Caching:** `OrgSetting` and active `OfficeIpAllowlist` rows use a `15,000 ms` TTL cache in `src/lib/perimeter.ts`, immediately invalidated on mutations via `invalidateOrgSettingCache()` and `invalidateIpAllowlistCache()`.
- **Zero-Audit-Spam & Tab-Visibility Polling:** High-frequency polling loops (`5s` queue, `4s` interactions, `30s` meetings, `8s` heartbeat, `10s` student ping) enforce zero audit writes on `200 OK`, pause when `document.hidden === true`, and guard against overlapping requests (`inFlight` flags).
- **UI Ergonomics & Print Deliverables:** Primary cockpit tuned for `1280×720` laptop viewports (`lockViewport` support in `AppShell.tsx`). Executive print packs render strictly on **single-page A4** sheets: [`SECURITY_NOTE.html`](SECURITY_NOTE.html) (A4 Portrait) and [`COST_PER_USER.html`](COST_PER_USER.html) (A4 Landscape).

### 7.2 System Topology Diagram (Mermaid)

```mermaid
flowchart LR
  subgraph IN["Intake & 7 Channels"]
    P1["Student Portal (/portal -> /widget)"]
    P2["Campus Walk-In Kiosk (/kiosk)"]
    P3["Voice, WA, SMS & Email Adapters"]
    P4["Ephemeral Jitsi Video"]
  end
  subgraph EDGE["Vercel bom1 Mumbai (Next.js 15.5)"]
    PM["Perimeter Gate (IP + Device + 8s Heartbeat)"]
    GW["Unified Gateway + Scrubber + SMTP/.ics"]
    AI["Gemini 3.5 Flash-Lite ([STUDENT] Tokenized)"]
  end
  subgraph DB["Supabase ap-south-1 Mumbai"]
    PG[("PostgreSQL (9 Models, 9 Enums)")]
  end
  subgraph UI["Protected Staff Workstations"]
    C1["Cockpit / Kanban / Schedule / Dialer"]
    C2["Team Lead SLA & Encrypted CSV Import"]
    C3["Manager Governance & DPDP 2027"]
  end
  IN <--> GW
  GW <--> PM
  PM <--> PG
  GW -.-> AI
  AI <--> PG
  PM -->|"Masked Zero-PII DTOs"| UI
```

### 7.3 Honest Boundary: Hackathon Live (`₹0`) vs. Production India Stack

| Capability | Live Hackathon Build (`₹0` Out-of-Pocket) | Production India Stack (`ap-south-1` Mumbai) |
| :--- | :--- | :--- |
| **Student Portal, Chat & Presence** | **LIVE** — `/portal` → `/widget`, HMAC dedup, `scrypt` login, `10s` heartbeat, OS notifications & Web Audio chime | Same native module bundled in fixed compute tier (`₹0/min`) |
| **Campus Walk-In Kiosk** | **LIVE** — `/kiosk`, HMAC dedup, `<18` guardian lock, `VK-...` token | Same on-prem/tablet web surface (`₹0`) |
| **Email & Calendar Invites** | **LIVE** — Gmail SMTP (`nodemailer`), guarded by `allowLiveEmail === true`, RFC-5545 `.ics` invites | **AWS SES Mumbai** (`ap-south-1`, `₹0.009/email` = `₹1.80/seat/mo`) + `.ics` |
| **Live Video Counselling** | **LIVE** — Ephemeral `meet.jit.si` rooms + live `VIDEO_HANDOFF` chat cards | Self-hosted Jitsi Meet + Coturn TURN server bundled in VPS (`₹0/min`) |
| **Security, Two-Key, Copy Lock & DPDP** | **LIVE** — Real PostgreSQL IP/device lock, 8s kill-switch, clipboard overwrite, `Alt+L`, SHA-256 chain, Rules 7/8/10 | Same engine + corporate WireGuard VPN, static WAN CIDR, MDM/mTLS certs & `DEMO_MODE=false` |
| **AI Co-Pilot** | **LIVE** — `gemini-3.5-flash-lite` + Postgres `AiCache` + deterministic fallback | Same model & cache over regional VPC egress / enterprise DPA |
| **Voice Telephony (PSTN/SIP)** | **SIMULATED ADAPTER** — Masked softphone + call disposition via `gateway.ts` | **Plivo India Direct SIP Trunk** (`₹0.38/min` + `₹200/mo` DID per 50 seats) |
| **WhatsApp Business Last-Mile** | **SIMULATED ADAPTER** — Unified Meta Cloud adapter + Oct-2026 cost optimizer | **Meta WhatsApp Cloud API India Direct** (`₹0.115` utility / `₹0.8631` mktg, `₹0` BSP) |
| **SMS Last-Mile** | **SIMULATED ADAPTER** — Unified DLT adapter + inline PII scrubbing | **Direct TRAI DLT SMS** (`₹0.17/SMS`) |

---

## 8. Commercial Unit Economics & Automated Verification Sign-Off

### 8.1 Audited Pre-GST India Unit Economics (`docs/COST_PER_USER.csv`)

Default monthly workload per active seat: `250` outbound voice mins, `180` WhatsApp messages (`83%` Utility/Service with first `1,000/mo` org-wide free deducted + `17%` Marketing), `50` DLT SMS segments, `200` AWS SES emails, and `150` cached Gemini 3.5 Flash-Lite micro-assists.

| Line Item (Pre-GST Dec 2026 INR) | 50-Seat Univ Org / Mo | 50-Seat / Seat | 200-Seat EdTech Org / Mo | 200-Seat / Seat | 500-Seat Group Org / Mo | 500-Seat / Seat |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Section A: Fixed Sovereign Infra Bundle** *(Mumbai VPS + VPN/TURN + backups + DLT + SSL)* | `₹6,195.00` | `₹123.90` | `₹11,600.00` | `₹58.00` | `₹21,400.00` | `₹42.80` |
| **Section A: VaultEdu Per-Seat SaaS License** | `₹0.00` | `₹0.00` | `₹0.00` | `₹0.00` | `₹0.00` | `₹0.00` |
| **Subtotal A — Platform Cost / Seat / Mo** | **`₹6,195.00`** | **`₹123.90`** | **`₹11,600.00`** | **`₹58.00`** | **`₹21,400.00`** | **`₹42.80`** |
| **B1:** Voice Calls (Plivo Direct SIP @ `₹0.38/min`) | `₹4,750.00` | `₹95.00` | `₹19,000.00` | `₹95.00` | `₹47,500.00` | `₹95.00` |
| **B2:** Domestic DID Rental (`₹200/mo` per 50 seats) | `₹200.00` | `₹4.00` | `₹800.00` | `₹4.00` | `₹2,000.00` | `₹4.00` |
| **B3:** WhatsApp (Meta Oct-2026 INR, `₹0` BSP) | `₹2,064.59` | `₹41.29` | `₹8,603.37` | `₹43.02` | `₹21,680.93` | `₹43.36` |
| **B4:** DLT Transactional SMS (`₹0.17/SMS`) | `₹425.00` | `₹8.50` | `₹1,700.00` | `₹8.50` | `₹4,250.00` | `₹8.50` |
| **B5:** Transactional Email (AWS SES `₹0.009/email`) | `₹90.00` | `₹1.80` | `₹360.00` | `₹1.80` | `₹900.00` | `₹1.80` |
| **B6:** Native Web Chat, WebRTC Video & Kiosk | `₹0.00` | `₹0.00` | `₹0.00` | `₹0.00` | `₹0.00` | `₹0.00` |
| **B7:** Gemini 3.5 Flash-Lite AI (`₹0.08/assist`, cached) | `₹600.00` | `₹12.00` | `₹2,400.00` | `₹12.00` | `₹6,000.00` | `₹12.00` |
| **Subtotal B — Variable Consumption / Mo** | **`₹8,129.59`** | **`₹162.59`** | **`₹32,863.37`** | **`₹164.32`** | **`₹82,330.93`** | **`₹164.66`** |
| **All-In Loaded Cost / Mo (A + B)** | **`₹14,324.59`** | **`₹286.49`** | **`₹44,463.37`** | **`₹222.32`** | **`₹1,03,730.93`** | **`₹207.46`** |
| **Legacy Benchmark (`₹2,800/seat/mo`)** | `₹1,40,000.00` | `₹2,800.00` | `₹5,60,000.00` | `₹2,800.00` | `₹14,00,000.00` | `₹2,800.00` |
| **Monthly Savings vs. Legacy** | `₹1,25,675.41` | `₹2,513.51` | `₹5,15,536.63` | `₹2,577.68` | `₹12,96,269.07` | `₹2,592.54` |
| **Annual Institutional Savings** | **`₹15,08,104.88`** | `₹30,162.10` | **`₹61,86,439.54`** | `₹30,932.20` | **`₹1,55,55,228.84`** | `₹31,110.46` |
| **Total Cost Reduction (%)** | **`89.77%`** | `89.77%` | **`92.06%`** | `92.06%` | **`92.59%`** | `92.59%` |

### 8.2 Automated Verification Sign-Off (`package.json` Scripts)

| Script Command | Source File | Coverage Scope | Sign-Off Status |
| :--- | :--- | :--- | :--- |
| `npm run verify:sprint1` | `scripts/verify-sprint1.ts` | DB seed integrity, AES-256-GCM round-trip, Zero-PII DTO serializer, inline PII scrubber, DPDP state, SHA-256 chain | Included in release suite |
| `npm run verify:sprint2` | `scripts/verify-sprint2.ts` | Unauth `401`, login session cookie, unregistered device `403`, sandbox enroll, home IP `403`, export `403` & 25-row cap | Included in release suite |
| `npm run verify:sprint3a` | `scripts/verify-sprint3a.ts` | DPDP Rule 10 minor lock & guardian unlock, 7-channel gateway, live PII scrubbing, kiosk dedup, Web Chat sync | Included in release suite |
| `npm run verify:sprint4` | `scripts/verify-sprint4.ts` | Team SLA reassign, device approve/revoke, Gemini Zero-PII & `AiCache`, minor AI block, Rule 8 erasure, 72h DPBI notice | Included in release suite |
| `npm run verify:upgrade-a` | `scripts/verify-upgrade-a.ts` | Copy/print telemetry, 8s kill-switch heartbeat, Zero-Trust Proof, Chat → Video handoff card, encrypted CSV import guards | Included in release suite |
| `npm run verify:v3a` | `scripts/verify-v3a.ts` | Student signup + warm-lead `#1` priority, `scrypt` return login, zero-spam pings, meeting scheduler + `.ics`/reminders | Included in release suite |
| `npm run verify:v3c` | `scripts/verify-v3c.ts` | RBAC guard, Key 1 provisioning (zero `passwordHash` leak), Key 2 device block, suspend + 8s kill-switch, self-suspend guard | Included in release suite |
| **`npm run verify:live`** | `scripts/verify-live.ts` | **12-check live HTTPS smoke test** (`health` incl. `hasLiveSmtp: true`, public pages, `401`, login, enroll, Zero-PII, `403` export, AI assist, `/economics`, `8s` heartbeat, `/portal` + `/api/meetings`, staff roster zero-leak + live warm-lead `#1`) | **`12/12 PASS` (Production)** |

---

## 9. Appendix: Plain-English Synopsis & Jargon Translator

### The "Digital Bank Locker" Analogy

Think of a traditional CRM like leaving **every student's phone number printed on sticky notes across 200 desks** — anyone can snap a photo, export an Excel sheet, or message the student from their personal phone on the way home. **VaultEdu CRM works like a Digital Bank Locker with a built-in Intercom:**

- Counsellors can **talk, chat, email, send calendar invites, and launch video calls** with every student in seconds — **without ever seeing or holding the raw phone number or email address.**
- The locker itself sits inside **Mumbai, India** (`ap-south-1`), and only opens when the right staff member sits at the right approved office computer on the office Wi-Fi.

### The 5 Simple Locks

1. **Office Gate Lock:** You can only open the locker from approved office internet — logging in from home hits a locked door.
2. **Two-Key Hiring & Instant Exit Lock:** New hires need a Manager to create their login (*Key 1*) AND approve their desk computer (*Key 2*). When someone leaves, one click locks their desk within 8 seconds and safely hands their students to active teammates.
3. **Hidden Number Intercom:** Students' real phone numbers and emails stay locked inside the server vault; staff see only masked labels like `+91-XXXXXX4821` and `ar***@gmail.com`, yet calls, WhatsApp, and real calendar emails still reach the student instantly.
4. **Anti-Copy & Privacy Shield:** Trying to copy, cut, print, or right-click student details overwrites the clipboard and logs the attempt. Stepping away for coffee? Press **`Alt+L`** to blur the whole screen, while a faint diagonal name/IP watermark deters phone photos.
5. **Unbreakable Diary & Minor Protection:** Every view, click, and block is stamped into a tamper-proof diary (change one old line and the math catches it). For students under 18, remote outreach and AI profiling stay locked until a parent or guardian verifies consent.

### Why Counsellors Actually Prefer It

Security usually slows staff down and pushes them back to personal WhatsApp. VaultEdu flips that script: live students browsing fee brochures jump straight to **`#1` (`● LIVE ONLINE • WARM`)**, all 7 channels sit in one single timeline with built-in **`My Schedule`** reminders and 1-click **Video rooms**, and an AI helper writes polite English/Hinglish follow-ups in one click (without leaking names or phone numbers).

### Why Colleges & EdTech CFOs Buy It

One platform replaces fragmented CRMs, expensive WhatsApp middlemen, and separate video/scheduling tools — slashing annual spend from `₹2,800/seat/month` down to **`₹222/seat/month` all-in** (saving **`₹61.86 Lakhs/year`** at 200 seats) while closing DPDP Act 2027 compliance gaps carrying penalties up to `₹250 Cr`.

### Jargon Translator

| Technical Term | Plain-English Meaning |
| :--- | :--- |
| **`AES-256-GCM` Field Encryption** | Bank-grade digital padlock that scrambles each student's phone and email into unreadable gibberish inside the database, with a tamper seal. |
| **`HMAC-SHA256` Blind Lookup** | A secret digital fingerprint that lets the system spot duplicate phone numbers or return logins **without** ever unlocking the real number. |
| **`Zero-PII DTO` / Masking** | The server sends only censored clues (`+91-XXXXXX4821`, `ab***@gmail.com`) to the staff screen so browser inspection reveals nothing sensitive. |
| **`SHA-256` Hash-Chained Audit Ledger** | A digital diary where every page includes a math fingerprint of the previous page — altering even one character breaks the chain immediately. |
| **`Two-Key` Provisioning & `8s` Kill-Switch** | Hiring requires *both* an account AND an approved desk computer; firing revokes access across every open tab within 8 seconds automatically. |
| **`DPDP Act 2027` (Rules 7, 8 & 10)** | India's data privacy law: Rule 10 protects kids under 18, Rule 8 lets students demand deletion without breaking charts, and Rule 7 requires 72-hour breach reporting. |
| **RFC-5545 `.ics` Calendar Invite** | The universal calendar attachment that turns a masked email into a 1-click "Add to Calendar" card in Gmail or Outlook. |
