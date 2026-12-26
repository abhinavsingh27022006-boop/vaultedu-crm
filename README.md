# VaultEdu CRM (v2.1)

**Sovereign, Zero-Trust Omnichannel Admissions CRM for Indian EdTech & Higher Education**  
*Entry for the **NOVA ’26 AI Hackathon at IIM Bangalore** — **TAWG Creatology EduCRM Case***

> **"Zero-trust containment only works when working inside the vault is faster than personal WhatsApp."**  
> VaultEdu CRM locks raw student PII inside Mumbai (`ap-south-1`) with AES-256-GCM encryption, office-IP & workstation binding, permanent `403` export blocks, and a SHA-256 hash-chained audit ledger — while giving counsellors a blazing-fast 3-pane omnichannel cockpit covering all 7 channels at **₹222/seat/month all-in** (92.1% below legacy ₹2,800/seat EdTech CRMs).

---

## Quick-Access Live Links

| Surface | URL | Description |
| :--- | :--- | :--- |
| **Live Production App** | https://vaultedu-crm.vercel.app | Landing page & Judge Sandbox overview |
| **Staff Login (1-Click Role Cards)** | https://vaultedu-crm.vercel.app/login | Role-switched entry for Manager, Team Lead & Counsellor |
| **Live Student Web Chat Widget** | https://vaultedu-crm.vercel.app/widget | Public student chat with live PII redaction & Video Handoff |
| **Live Campus Walk-In Kiosk** | https://vaultedu-crm.vercel.app/kiosk | Reception check-in with HMAC dedup & smart routing |
| **Interactive ₹/Seat Cost Simulator** | https://vaultedu-crm.vercel.app/economics | Real-time Dec 2026 India unit economics model |
| **Health Check Endpoint** | https://vaultedu-crm.vercel.app/api/health | Live DB connectivity & perimeter readiness probe |

### Submission Deliverables Index

| Deliverable | Path | Status |
| :--- | :--- | :--- |
| **Vector System Architecture Diagram** | [`docs/architecture.svg`](docs/architecture.svg) | Ready |
| **Technical Architecture & Sequence Specs** | [`docs/architecture.md`](docs/architecture.md) | Ready |
| **Synthetic Indian Higher-Ed Seed Script** | [`prisma/seed.ts`](prisma/seed.ts) | Ready |
| **DPDP 2027 & Zero-Trust Security Note** | [`docs/SECURITY_NOTE.md`](docs/SECURITY_NOTE.md) • [`docs/SECURITY_NOTE.html`](docs/SECURITY_NOTE.html) *(1-page A4 PDF)* | Ready |
| **Unit Economics Line-Item Sheet & CSV** | [`docs/COST_PER_USER.csv`](docs/COST_PER_USER.csv) • [`docs/COST_PER_USER.md`](docs/COST_PER_USER.md) • [`docs/COST_PER_USER.html`](docs/COST_PER_USER.html) *(1-page A4 PDF)* | Ready |

---

## 2-Minute Judge Evaluation Guide (Try It Live Right Now)

### First-Visit Onboarding: Judge Sandbox Gate
When you open the staff dashboard from a non-office laptop, VaultEdu's **real** server-side perimeter middleware rejects the request with a genuine `403 Perimeter Blocked` screen.  
Click **"Enroll This Workstation & Whitelist My Office IP"** once to register your current IP and hardware-bound `HttpOnly` workstation token in PostgreSQL (`ap-south-1`), then enter the cockpit.

### Demo Credentials (Password for all accounts: `VaultEdu@2026`)

| Email | Role | Best For Testing |
| :--- | :--- | :--- |
| `ananya@vaultedu.in` | `MANAGER` | Governance Console, 1-Click Device Revoke, SHA-256 Chain Verify, DPDP Rule 8 Erasure & 72h DPBI Breach Notice |
| `rohan@vaultedu.in` | `TEAM_LEAD` | SLA Breach Radar, Smart Auto-Reassignment, Team Load Balance & Encrypted Bulk CSV Import |
| `priya@vaultedu.in` | `COUNSELLOR` | 3-Pane Cockpit (5 rich 7-channel leads), Kanban Pipeline, Power-Dialer Mode & Gemini 3.5 Flash-Lite Assist |
| `vikram@vaultedu.in` | `COUNSELLOR` | Pre-seeded insider anomaly (18 rapid `VIEW_PROFILE` events + blocked IP & export attempts in Audit Ledger) |

*(Note: `arjun@vaultedu.in` / `COUNSELLOR` is also seeded for B.Tech specialization round-robin routing.)*

### 6 High-Signal Things to Test in 2 Minutes

1. **Trigger Real Office-IP Lockout:** Inside the workspace, click **Simulate Home IP** → server enforces an immediate `403 BLOCKED_IP` screen and writes an immutable `BLOCKED_IP` entry to PostgreSQL.
2. **Verify Zero-PII Network Payload:** Inside `/dashboard`, click **Zero-Trust Proof** (or open Chrome DevTools → Network) → inspect the live API JSON confirming zero `phoneEncrypted`, zero `emailEncrypted`, zero `phoneLookupHash`, and zero raw 10-digit mobile numbers, paired with the live SHA-256 ledger hash.
3. **Live PII Redaction + Chat → Video Handoff:** Open [`/widget`](https://vaultedu-crm.vercel.app/widget) in a second tab, click **"Fill PII Redaction Test Message"** (`9876543210`), and send → watch `[REDACTED-PHONE]` appear live in `/dashboard`. Then click **Video → Start Session** to push a clickable Jitsi Video Counselling card straight back into the student's `/widget` tab.
4. **Cross-Channel Walk-In Dedup & Routing:** Open [`/kiosk`](https://vaultedu-crm.vercel.app/kiosk) and check in a walk-in aspirant (try repeating an existing phone number) to observe blind HMAC-SHA256 deduplication and specialization-weighted round-robin assignment with a 15-minute SLA timer.
5. **Fast Daily UX + Surgical AI Assist:** Toggle the Cockpit between **3-Pane Timeline**, **Kanban Pipeline**, and **Power-Dialer Focus Mode**, then click **"Catch Me Up & Draft Reply"** → inspect the tokenized `[STUDENT]` prompt preview proving zero raw PII ever reaches `gemini-3.5-flash-lite` (plus DPDP Rule 10 `<18` profiling disablement).
6. **Governance, CSV Import & DPDP 2027 Controls:** Open **Team Lead → Encrypted CSV Import** (load the sample 8-lead portal CSV) and **Governance → Verify SHA-256 Chain Integrity**, **Withdraw & Erase PII (Rule 8)**, and **Generate 72h DPBI Breach Notice**.

---

## 100-Point NOVA ’26 Judging Rubric Alignment

| Judging Criterion | Weight | How VaultEdu CRM v2.1 Delivers |
| :--- | :---: | :--- |
| **Data Security & Governance** | **30** | Office IP/CIDR lock (`403 BLOCKED_IP`), `HttpOnly` device binding (`403 BLOCKED_DEVICE`), 8s active kill-switch heartbeat, AES-256-GCM field encryption, blind HMAC-SHA256 dedup, Zero-PII DTO serializer, permanent `403` export block + 25-row cap, forensic watermark + copy/print telemetry, SHA-256 hash-chained audit ledger, and DPDP Act 2027 Rules 8/10 + 72h breach report. |
| **One CRM for Every Channel** | **25** | All 7 admissions touchpoints (`CALL`, `WHATSAPP`, `SMS`, `EMAIL`, `WEB_CHAT`, `VIDEO`, `WALK_IN`) flow through one unified server gateway (`src/lib/gateway.ts`) into a single chronological timeline with cross-channel deduplication, inline PII redaction, and live Chat → Video handoff. |
| **User Interface (UI)** | **15** | Crisp, low-clutter B2B SaaS interface: 3-pane Counsellor Cockpit, interactive Kanban Pipeline, distraction-free Power-Dialer Focus Mode, real-time SLA Breach Radar, and executive Governance Console — built on Next.js 15, React 19, and Tailwind CSS v4. |
| **Ease of Use & Adoption** | **15** | Built so staff stay inside the vault willingly: 1-click omnichannel switching, specialization-weighted auto-routing, Postgres-cached EN/Hinglish reply drafts via `gemini-3.5-flash-lite` (`<18` profiling disabled), and instant Chat → Video escalation without Zoom/personal links. |
| **Cost per User (Unit Economics)** | **15** | **₹0 per-seat SaaS license** & **₹0 CPaaS/BSP markup**. Fixed sovereign infra scales down to **₹58/seat/mo** platform-only and **₹222/seat/mo** all-in loaded at 200 seats — saving **₹61.86 Lakhs/year (92.1%)** vs. ₹2,800/seat legacy Indian EdTech stacks. |

---

## System Architecture

![VaultEdu CRM v2.1 System Architecture](docs/architecture.svg)

For full **Mermaid sequence diagrams** (Zero-PII Outbound Dispatch & Inbound PII Scrub + Chat→Video Handoff), the **7-layer security enforcement matrix**, **8-table PostgreSQL schema breakdown**, and **31-route API map**, see [`docs/architecture.md`](docs/architecture.md).

---

## Unit Economics Snapshot (Exact Parity with `/economics`)

Pre-GST Dec 2026 India rate cards — matching [`src/components/UnitEconomicsSimulator.tsx`](src/components/UnitEconomicsSimulator.tsx) to the exact rupee (default workload: 250 outbound voice mins, 180 WhatsApp msgs [83% Utility/Service with first 1,000/mo free + 17% Marketing], 50 DLT SMS, 150 AI micro-assists per seat/month):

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
| **Network & Device Lock** | App-layer IP/CIDR allowlist + `HttpOnly` token + 8s heartbeat | Corporate WireGuard tunnel + static office CIDR + MDM/mTLS certs |
| **Voice Telephony** | Unified Gateway masked SIP adapter | Plivo India Direct SIP Trunk (`₹0.38/min` + `₹200/mo` DID / 50 seats) |
| **WhatsApp Business** | Unified Gateway Meta Cloud adapter (rate optimizer) | Meta WhatsApp Cloud API India direct (`₹0.115` utility / `₹0.8631` mktg) |
| **SMS & Email** | Unified Gateway DLT & SES adapters | Direct TRAI DLT SMS (`₹0.17/SMS`) + AWS SES Mumbai (`₹0.009/email`) |
| **Live Video Counselling** | Ephemeral `meet.jit.si` rooms + live chat handoff card | Self-hosted Jitsi Meet + Coturn TURN server (`₹0/min`) |
| **AI Co-Pilot** | `gemini-3.5-flash-lite` + Postgres `AiCache` + deterministic fallback | Same model & cache over regional VPC egress / enterprise DPA |

---

## Local Development, Synthetic Seed & Verification Suite

### Setup

```bash
npm install
cp .env.example .env   # Fill DATABASE_URL, DIRECT_URL, ENCRYPTION_KEY (64-char hex), JWT_SECRET, optional GEMINI_API_KEY
npm run db:push
npm run db:seed
npm run dev
```

`prisma/seed.ts` populates **5 users**, **7 registered devices** (`5 APPROVED`, `1 PENDING`, `1 REVOKED`), **3 IP allowlist rules**, **36 Indian higher-ed leads** (including **7 `<18` minors**, **4 SLA-breached `NEW_LEAD`s**, and **1 pre-erased DPDP record**), **171 multi-channel interactions** spanning all 7 channels, and **25 hash-chained audit logs** including `vikram@vaultedu.in`'s pre-seeded velocity anomaly.

### Automated End-to-End Verification Suite (6 Scripts)

| Command | Script | What It Proves |
| :--- | :--- | :--- |
| `npm run verify:sprint1` | `scripts/verify-sprint1.ts` | DB connectivity & counts, AES-256-GCM round-trip, Zero-PII DTO serializer, regex PII scrubber, DPDP seed state & SHA-256 chain integrity. |
| `npm run verify:sprint2` | `scripts/verify-sprint2.ts` | Unauthenticated `401`, login session cookie, unregistered device `403`, workstation enroll + Zero-PII proof, home IP `403 BLOCKED_IP`, bulk export `403` & 25-row cap, profile view audit chain. |
| `npm run verify:sprint3a` | `scripts/verify-sprint3a.ts` | DPDP Rule 10 minor gateway lock & guardian unlock, all 7 channels through 1 gateway, live inbound PII scrubbing, Walk-In Kiosk dedup, Web Chat bidirectional sync & non-spam polling. |
| `npm run verify:sprint4` | `scripts/verify-sprint4.ts` | Team SLA reassignment, device approval & instant revocation, Gemini AI Zero-PII proof & `AiCache`, minor AI safeguard, Rule 8 erasure with preserved funnel analytics & 72h DPBI breach report. |
| `npm run verify:upgrade-a` | `scripts/verify-upgrade-a.ts` | Copy/print exfiltration telemetry, 8s active kill-switch heartbeat, Zero-Trust Proof payload, live Chat → Video handoff card, encrypted CSV import guards & full SHA-256 chain verification. |
| `npm run verify:live` | `scripts/verify-live.ts` | 10-point live production smoke test (pass `https://vaultedu-crm.vercel.app` as arg or `VERIFY_BASE_URL`). |

---

## Tech Stack

- **Framework:** Next.js `15.3`, React `19.1`, TypeScript `5.8`, Tailwind CSS `4.1`
- **Database & ORM:** PostgreSQL (Supabase `ap-south-1`), Prisma `6.6` (8 models, 8 enums)
- **Security & Auth:** Node `crypto` (`aes-256-gcm`, `hmac-sha256`, `scrypt`, `sha256`, `timingSafeEqual`), `jose` JWT (`HttpOnly` cookies), `zod` validation
- **AI:** `@google/genai` (`gemini-3.5-flash-lite`) with local PII tokenization, Postgres `AiCache`, and deterministic fallback
- **Icons & Styling:** `lucide-react`, `clsx`, `tailwind-merge`
