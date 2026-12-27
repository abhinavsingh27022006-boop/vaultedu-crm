# VaultEdu CRM (v3.0)

**Sovereign, Zero-Trust Omnichannel Admissions CRM for Indian EdTech & Higher Education**  
*Entry for the **NOVA ’26 AI Hackathon at IIM Bangalore** — **TAWG Creatology EduCRM Case***

> **"Zero-trust containment only works when working inside the vault is faster than personal WhatsApp."**  
> VaultEdu CRM locks raw student PII inside Mumbai (`ap-south-1`) with AES-256-GCM encryption, office-IP & two-key workstation binding, global copy/print locks + `Alt+L` desk shield, permanent `403` export blocks, and a SHA-256 hash-chained audit ledger — while giving counsellors a live-presence omnichannel cockpit covering all 7 channels, real masked Gmail + `.ics` scheduling, and day-planner workflows at **₹222/seat/month all-in** (92.1% below legacy ₹2,800/seat EdTech CRMs).

---

## Quick-Access Live Entry Points (5 Surfaces)

| Surface | URL | Description |
| :--- | :--- | :--- |
| **1. Staff Login (1-Click Role Cards)** | https://vaultedu-crm.vercel.app/login | Zero-trust staff entry — **recommended: Ananya Deshmukh (`MANAGER`)** for full-access single-session evaluation |
| **2. Interactive Student Admissions Portal** | https://vaultedu-crm.vercel.app/portal *(→ `/widget`)* | Course fee brochures, real student signup/login, real Gmail SMTP + `.ics` calendar invites, desktop pop-up alerts & live video handoff |
| **3. Campus Walk-In Check-In Kiosk** | https://vaultedu-crm.vercel.app/kiosk | Reception check-in with HMAC-SHA256 dedup & specialization round-robin routing |
| **4. Interactive ₹/Seat Unit Economics Simulator** | https://vaultedu-crm.vercel.app/economics | Live Dec 2026 India pre-GST unit economics model (exact parity with `COST_PER_USER.csv`) |
| **5. Live Production Health Check** | https://vaultedu-crm.vercel.app/api/health | Live PostgreSQL connectivity, crypto/JWT/Gemini/SMTP readiness probe |

### Submission Deliverables Index

| Deliverable | Path | Status |
| :--- | :--- | :--- |
| **Vector System Architecture Diagram (v3.0)** | [`docs/architecture.svg`](docs/architecture.svg) | Ready |
| **Technical Architecture & Sequence Specs (v3.0)** | [`docs/architecture.md`](docs/architecture.md) | Ready |
| **Comprehensive Technical PRD (v3.0)** | [`docs/PRD.md`](docs/PRD.md) | Ready |
| **Problem Analysis & Proposed Solution (v3.0)** | [`docs/PROBLEM_ANALYSIS_AND_SOLUTION.md`](docs/PROBLEM_ANALYSIS_AND_SOLUTION.md) | Ready |
| **Synthetic Indian Higher-Ed Seed Script** | [`prisma/seed.ts`](prisma/seed.ts) | Ready |
| **DPDP 2027 & Zero-Trust Security Note (v3.0)** | [`docs/SECURITY_NOTE.md`](docs/SECURITY_NOTE.md) • [`docs/SECURITY_NOTE.html`](docs/SECURITY_NOTE.html) *(1-page A4 Portrait PDF)* | Ready |
| **Unit Economics Line-Item Sheet & CSV (v3.0)** | [`docs/COST_PER_USER.csv`](docs/COST_PER_USER.csv) • [`docs/COST_PER_USER.md`](docs/COST_PER_USER.md) • [`docs/COST_PER_USER.html`](docs/COST_PER_USER.html) *(1-page A4 Landscape PDF)* | Ready |

---

## 2-Minute Judge Evaluation Guide (v3.0)

> **Built-in Guided Tour:** Once signed in, open the collapsible **`Demo Guide (0/7)`** floating pill in the bottom-left corner for a 7-step interactive checklist with talking points and deep links across every v3.0 feature.

### First-Visit Onboarding: Judge Sandbox Gate
When you open the staff dashboard from a non-office laptop, VaultEdu's **real** server-side perimeter middleware rejects the request with a genuine `403 Perimeter Blocked` screen.  
Click **"Enroll This Workstation & Whitelist My Office IP"** once to register your current IP and hardware-bound `HttpOnly` workstation token in PostgreSQL (`ap-south-1`), then enter the cockpit.

### Demo Credentials (Password for all accounts: `VaultEdu@2026`)

| Email | Role | Best For Testing |
| :--- | :--- | :--- |
| **`ananya@vaultedu.in`** *(Recommended)* | `MANAGER` | **Full-access single session:** Cockpit, My Schedule, Team Lead, Two-Key Staff Provision/Suspend, SHA-256 Chain Verify, DPDP Rule 8 Erasure & 72h DPBI Breach Notice |
| `rohan@vaultedu.in` | `TEAM_LEAD` | SLA Breach Radar, Smart Auto-Reassignment, Team Load Balance & Encrypted Bulk CSV Import |
| `priya@vaultedu.in` | `COUNSELLOR` | 3-Pane Cockpit (5 rich 7-channel leads), Kanban Pipeline, My Schedule, Power-Dialer Mode & Gemini 3.5 Flash-Lite Assist |
| `vikram@vaultedu.in` | `COUNSELLOR` | Pre-seeded insider anomaly (18 rapid `VIEW_PROFILE` events + blocked IP & export attempts in Audit Ledger) |

*(Note: `arjun@vaultedu.in` / `COUNSELLOR` is also seeded for B.Tech specialization round-robin routing and a completed initial screening meeting.)*

### 6 High-Signal Things to Test in 2 Minutes

1. **Perimeter, Global Copy Lock & Desk Shield:** Open **`Security Sandbox → Simulate Home IP (403)`** (`403 BLOCKED_IP`) and **`Test Blocked Export (403)`** (`403 BLOCKED_EXPORT`). Press `Ctrl+A` / `Ctrl+C` anywhere outside an editable input (clipboard is overwritten with `[BLOCKED BY VAULTEDU ZERO-TRUST POLICY — INCIDENT LOGGED TO SHA-256 AUDIT LEDGER]` and logged to the SHA-256 ledger), and tap **`Lock Desk` (`Alt+L`)** to trigger the blurred shoulder-surfing shield.
2. **Zero-PII Proof:** Open any student and click **`Zero-Trust Proof`** — proves raw phone/email and ciphertext never enter the browser alongside the live 64-char SHA-256 ledger hash.
3. **Live Student Portal, Warm-Lead Priority & Real Inbox Delivery:** Open [`/portal`](https://vaultedu-crm.vercel.app/portal) (`→ /widget`) in Tab 2, click **`Quick-Fill Demo Student`** (optionally add your real Gmail), download a fee brochure, and click **`Enable Pop-Up Alerts`** → watch the student jump to **#1** in `/dashboard` as **`● LIVE ONLINE • WARM`** in ~3 seconds. Send a Web Chat reply, push a live Video room, or click **`Schedule Meeting / Call`** to receive a **real Gmail + `.ics` calendar invite** and OS desktop pop-up while your email stays masked to staff!
4. **Counsellor Day Planner & Speed UX:** Switch between **`Cockpit View`**, **`Kanban Pipeline`**, **`My Schedule`** (pre-seeded with 5 dynamic meetings + 1-click reminder pings), and **`Power-Dialer Mode`**, plus PII-tokenized `gemini-3.5-flash-lite` catch-up briefs and EN/Hinglish drafts (`<18` profiling disabled).
5. **Two-Key Staff Lifecycle & Governance:** On `/team`, test SLA Breach Auto-Reassign and **Encrypted CSV Import** (load the sample portal CSV while bulk export stays `403`-blocked). On `/governance`, test **`+ Onboard Staff Member`** (Key 1 identity → Key 2 workstation approval), **`Suspend & Revoke`** (8s kill-switch + `ACCOUNT_SUSPENDED` + auto-reassign open leads), **Verify SHA-256 Chain Integrity**, **Withdraw & Erase PII (Rule 8)**, and **72-Hour DPBI Breach Notice**.
6. **Interactive Unit Economics (`/economics`):** Stress-test 50 / 200 / 500-seat presets and custom messaging sliders matching `docs/COST_PER_USER.csv` to the exact paisa.

---

## 100-Point NOVA ’26 Judging Rubric Alignment

| Judging Criterion | Weight | How VaultEdu CRM v3.0 Delivers |
| :--- | :---: | :--- |
| **Data Security & Governance** | **30** | Office IP/CIDR lock (`403 BLOCKED_IP`), Two-Key Staff Provisioning & `HttpOnly` device binding (`403 BLOCKED_DEVICE`), instant offboarding (`ACCOUNT_SUSPENDED` + 8s kill-switch + auto-reassign), AES-256-GCM field encryption, blind HMAC-SHA256 phone/email dedup, Zero-PII DTO serializer, permanent `403` export block + 25-row cap, global `Ctrl+A/C/X/P` copy lock with clipboard overwrite, `Alt+L` Desk Shield, forensic watermark, SHA-256 hash-chained audit ledger, and DPDP Act 2027 Rules 3/6/7/8/10. |
| **One CRM for Every Channel** | **25** | All 7 admissions touchpoints (`CALL`, `WHATSAPP`, `SMS`, `EMAIL`, `WEB_CHAT`, `VIDEO`, `WALK_IN`) flow through one unified server gateway (`src/lib/gateway.ts`) into a single chronological timeline with cross-channel dedup, live warm-lead presence, inline PII redaction, Chat → Video handoff, and real masked Gmail SMTP + `.ics` calendar invites. |
| **User Interface (UI)** | **15** | Crisp B2B SaaS interface: 3-pane Counsellor Cockpit, Kanban Pipeline, **`My Schedule`** day planner, distraction-free Power-Dialer Focus Mode, real-time SLA Breach Radar, interactive Student Admissions Portal (`/portal`), and executive Governance Console — built on Next.js 15, React 19, and Tailwind CSS v4. |
| **Ease of Use & Adoption** | **15** | Built so staff stay inside the vault willingly: live `● LIVE ONLINE • WARM` queue pinning (~3s), 1-click meeting scheduling + reminder pings, guided `Demo Guide (0/7)` pill, specialization-weighted auto-routing, Postgres-cached EN/Hinglish reply drafts via `gemini-3.5-flash-lite` (`<18` profiling disabled), and instant Chat → Video escalation without personal links. |
| **Cost per User (Unit Economics)** | **15** | **₹0 per-seat SaaS license** & **₹0 CPaaS/BSP markup**. Fixed sovereign infra scales down to **₹58/seat/mo** platform-only and **₹222/seat/mo** all-in loaded at 200 seats — saving **₹61.86 Lakhs/year (92.1%)** vs. ₹2,800/seat legacy Indian EdTech stacks. |

---

## System Architecture

![VaultEdu CRM v3.0 System Architecture](docs/architecture.svg)

For full **Mermaid sequence diagrams** (Zero-PII Outbound Dispatch & Inbound PII Scrub + Chat→Video Handoff), the **7-layer security enforcement matrix**, **9-table PostgreSQL schema breakdown**, and **39-route API map**, see [`docs/architecture.md`](docs/architecture.md).

---

## Unit Economics Snapshot (Exact Parity with `/economics`)

Pre-GST Dec 2026 India rate cards — matching [`src/components/UnitEconomicsSimulator.tsx`](src/components/UnitEconomicsSimulator.tsx) and [`docs/COST_PER_USER.csv`](docs/COST_PER_USER.csv) to the exact rupee (default workload: 250 outbound voice mins, 180 WhatsApp msgs [83% Utility/Service with first 1,000/mo free + 17% Marketing], 50 DLT SMS, 200 emails, 150 AI micro-assists per seat/month):

| Metric | 50-Seat Private University Cell | 200-Seat EdTech Floor (Primary) | 500-Seat Multi-Campus Group |
| :--- | :---: | :---: | :---: |
| **Fixed Sovereign Infra / Mo** | ₹6,195 | ₹11,600 | ₹21,400 |
| **Platform Only / Seat / Mo** | **₹123.90** *(₹124 rounded)* | **₹58.00** *(₹58 rounded)* | **₹42.80** *(₹43 rounded)* |
| **Plivo India DID Rental** (`₹200 / 50 seats`) | ₹4.00 | ₹4.00 | ₹4.00 |
| **Outbound SIP Voice** (`250 min × ₹0.38`) | ₹95.00 | ₹95.00 | ₹95.00 |
| **Direct Meta WhatsApp** (`Oct-2026 INR, ₹0 BSP`) | ₹41.29 | ₹43.02 | ₹43.36 |
| **TRAI DLT SMS** (`50 × ₹0.17`) | ₹8.50 | ₹8.50 | ₹8.50 |
| **AWS SES Email (Mumbai)** | ₹1.80 | ₹1.80 | ₹1.80 |
| **Gemini 3.5 Flash-Lite AI** (`150 × ₹0.08`) | ₹12.00 | ₹12.00 | ₹12.00 |
| **Web Chat, Video & Walk-In** | ₹0.00 | ₹0.00 | ₹0.00 |
| **All-In Loaded / Seat / Mo** | **₹286.49** *(₹286 rounded)* | **₹222.32** *(₹222 rounded)* | **₹207.46** *(₹207 rounded)* |
| **Total Monthly Org Bill** | ₹14,325 | ₹44,463 | ₹1,03,731 |
| **Legacy Stack Benchmark (`₹2,800/seat`)** | ₹1,40,000/mo | ₹5,60,000/mo | ₹14,00,000/mo |
| **Annual Savings vs. Legacy** | **₹15.08 Lakhs/yr** *(89.8% less)* | **₹61.86 Lakhs/yr** *(92.1% less)* | **₹1.56 Cr/yr** *(92.6% less)* |

Explore custom headcount and messaging volumes live at [`/economics`](https://vaultedu-crm.vercel.app/economics).

---

## Zero-Budget Hackathon Build vs. Production India Stack

| Layer | Live Hackathon Build (₹0 Budget) | Production India Deployment (`ap-south-1` Mumbai) |
| :--- | :--- | :--- |
| **Compute & Ingress** | Vercel Hobby serverless runtime | AWS Lightsail Mumbai (`4 vCPU / 16 GB`) + WireGuard VPN & TLS |
| **Database** | Supabase PostgreSQL Free Tier (`ap-south-1`) | Managed PostgreSQL 16 (`ap-south-1`) + daily encrypted offsite backups |
| **Network & Device Lock** | App-layer IP/CIDR allowlist + Two-Key `HttpOnly` token + 8s heartbeat | Corporate WireGuard tunnel + static office CIDR + MDM/mTLS certs |
| **Voice Telephony** | Unified Gateway masked SIP adapter | Plivo India Direct SIP Trunk (`₹0.38/min` + `₹200/mo` DID / 50 seats) |
| **WhatsApp Business** | Unified Gateway Meta Cloud adapter (rate optimizer) | Meta WhatsApp Cloud API India direct (`₹0.115` utility / `₹0.8631` mktg) |
| **SMS** | Unified Gateway DLT adapter | Direct TRAI DLT SMS (`₹0.17/SMS`) |
| **Email & Calendar Invites** | **Gmail SMTP** (`nodemailer`, `allowLiveEmail` synthetic-seed guard, RFC-5545 `.ics` invites, ₹0) | **AWS SES Mumbai** (`ap-south-1`, `₹0.009/email`) + `.ics` calendar invites |
| **Live Video Counselling** | Ephemeral `meet.jit.si` rooms + live chat handoff card | Self-hosted Jitsi Meet + Coturn TURN server (`₹0/min`) |
| **AI Co-Pilot** | `gemini-3.5-flash-lite` + Postgres `AiCache` + deterministic fallback | Same model & cache over regional VPC egress / enterprise DPA |

---

## Local Development, Synthetic Seed & Verification Suite

### Setup

```bash
npm install
cp .env.example .env   # Fill DATABASE_URL, DIRECT_URL, ENCRYPTION_KEY (64-char hex), JWT_SECRET, optional GEMINI_API_KEY & Gmail SMTP credentials
npm run db:push
npm run db:seed
npm run dev
```

`prisma/seed.ts` populates **5 users**, **7 registered devices** (`5 APPROVED`, `1 PENDING`, `1 REVOKED`), **3 IP allowlist rules**, **36 Indian higher-ed leads** (including **7 `<18` minors**, **4 SLA-breached `NEW_LEAD`s**, and **1 pre-erased DPDP record**), **171 multi-channel interactions** spanning all 7 channels, **5 dynamic scheduled meetings** (`4 SCHEDULED`, `1 COMPLETED`), and **25 hash-chained audit logs** including `vikram@vaultedu.in`'s pre-seeded velocity anomaly.

### Automated End-to-End Verification Suite (8 Scripts)

| Command | Script | What It Proves |
| :--- | :--- | :--- |
| `npm run verify:sprint1` | `scripts/verify-sprint1.ts` | DB connectivity & counts, AES-256-GCM round-trip, Zero-PII DTO serializer, regex PII scrubber, DPDP seed state & SHA-256 chain integrity. |
| `npm run verify:sprint2` | `scripts/verify-sprint2.ts` | Unauthenticated `401`, login session cookie, unregistered device `403`, workstation enroll + Zero-PII proof, home IP `403 BLOCKED_IP`, bulk export `403` & 25-row cap, profile view audit chain. |
| `npm run verify:sprint3a` | `scripts/verify-sprint3a.ts` | DPDP Rule 10 minor gateway lock & guardian unlock, all 7 channels through 1 gateway, live inbound PII scrubbing, Walk-In Kiosk dedup, Web Chat bidirectional sync & non-spam polling. |
| `npm run verify:sprint4` | `scripts/verify-sprint4.ts` | Team SLA reassignment, device approval & instant revocation, Gemini AI Zero-PII proof & `AiCache`, minor AI safeguard, Rule 8 erasure with preserved funnel analytics & 72h DPBI breach report. |
| `npm run verify:upgrade-a` | `scripts/verify-upgrade-a.ts` | Copy/print exfiltration telemetry, 8s active kill-switch heartbeat, Zero-Trust Proof payload, live Chat → Video handoff card, encrypted CSV import guards & full SHA-256 chain verification. |
| `npm run verify:v3a` | `scripts/verify-v3a.ts` | Student account registration + warm online priority (`leads[0]`), authenticated return login, zero-audit-spam activity pings, meeting scheduler + `.ics`/multi-channel reminders + agenda & offline cleanup. |
| `npm run verify:v3c` | `scripts/verify-v3c.ts` | RBAC guard (`COUNSELLOR` blocked from provisioning), Key 1 staff onboarding without `passwordHash` leak, Key 2 unapproved workstation block, instant offboarding (`ACCOUNT_SUSPENDED` + 8s kill-switch), self-suspend guard & SHA-256 chain integrity. |
| `npm run verify:live` | `scripts/verify-live.ts` | 12-point live production smoke test against `https://vaultedu-crm.vercel.app` (pass URL arg or `VERIFY_BASE_URL`): health (incl. `hasLiveSmtp`), public pages, unauth `401`, login, sandbox enroll, Zero-PII check, blocked export, AI assist, `/economics`, 8s kill-switch heartbeat, `/portal` redirect + `/api/meetings`, and staff roster zero-leak + live warm-lead `#1` priority. |

---

## Tech Stack

- **Framework:** Next.js `15.3`, React `19.1`, TypeScript `5.8`, Tailwind CSS `4.1`
- **Database & ORM:** PostgreSQL (Supabase `ap-south-1`), Prisma `6.6` (**9 models**, **9 enums**)
- **Security & Auth:** Node `crypto` (`aes-256-gcm`, `hmac-sha256`, `scrypt`, `sha256`, `timingSafeEqual`), `jose` JWT (`HttpOnly` cookies), `zod` validation
- **Email & Scheduling:** `nodemailer` `11.4` (masked Gmail SMTP + RFC-5545 `.ics` calendar invites, `allowLiveEmail` synthetic-seed guard)
- **AI:** `@google/genai` (`gemini-3.5-flash-lite`) with local PII tokenization, Postgres `AiCache`, and deterministic fallback
- **Icons & Styling:** `lucide-react`, `clsx`, `tailwind-merge`
