# VaultEdu CRM v3.0 — Technical Architecture Specification

> **Core Design Thesis:** Zero-trust containment only succeeds when working inside the vault is faster than leaking leads to personal WhatsApp. VaultEdu CRM v3.0 enforces sovereign security, two-key staff lifecycle controls, and masked SMTP/`.ics` dispatch strictly at the server boundary while presenting a live-presence omnichannel cockpit and day planner to office-bound counsellors.

![VaultEdu CRM v3.0 System Architecture](./architecture.svg)

---

## 1. System Topology (GitHub-Native Mermaid Flowchart)

This flowchart mirrors the vector architecture diagram above for environments that render Mermaid directly.

```mermaid
flowchart LR
  subgraph CH["7 Student Touchpoints (1 Gateway)"]
    C1["Student Portal & Chat (/portal -> /widget)"]
    C2["Campus Walk-In Kiosk (/kiosk)"]
    C3["Ephemeral Video (Jitsi WebRTC)"]
    C4["Voice SIP Trunk (Plivo India)"]
    C5["WhatsApp Cloud (Meta Direct)"]
    C6["TRAI DLT SMS & Masked Email (SMTP -> SES)"]
    C7["CSV Import & .ics Mailer"]
  end

  subgraph SRV["Next.js 15 Server Boundary (Zero Raw PII Ever Leaves)"]
    direction TB
    GW["Unified Channel Gateway & DPDP Guard\n(src/lib/gateway.ts • mailer.ts • pii-scrubber.ts • allocation.ts)\nLive Warm-Lead Presence & Scheduler • Real SMTP + .ics Mailer\nRegex Inline Redaction • Rule 10 <18 Lock • 15m SLA"]
    PM["Zero-Trust Perimeter Middleware\n(src/lib/perimeter.ts • ip.ts • serializers.ts)\nTwo-Key Staff Lifecycle • IP/CIDR Lock • 8s Heartbeat\nGlobal Ctrl+A/C/X/P Lock • Alt+L Desk Shield • 403 Export Block"]
    GW <--> PM
  end

  subgraph RBAC["Registered Office Workstations"]
    R1["Counsellor Cockpit (/dashboard)\nCockpit • Kanban • My Schedule • Dialer\nWarm-Lead #1 Queue & Watermark"]
    R2["Team Lead Command (/team)\nSLA Breach Radar • Smart Reassign\nEncrypted Bulk CSV Import"]
    R3["Manager & DPDP Console (/governance)\nStaff Provision/Suspend • 8s Kill-Switch\nSHA-256 Verify • Rule 8 Erasure • 72h Notice"]
  end

  subgraph DATA["Sovereign Data & AI Layer"]
    DB[("Supabase PostgreSQL (ap-south-1 Mumbai)\nAES-256-GCM Encrypted Contacts\nHMAC-SHA256 Phone/Email Lookup\nAppend-Only SHA-256 Audit Ledger\n9 Normalized Tables (incl. ScheduledMeeting)")]
    AI["Surgical AI (gemini-3.5-flash-lite)\nLocal [STUDENT] / [GUARDIAN] Tokenization\nPostgres AiCache • Deterministic Fallback\n<18 Profiling Disabled (Rule 10)"]
  end

  CH <-->|"1 Normalized API Contract"| GW
  PM -->|"Safe Zero-PII DTO"| RBAC
  PM <-->|"Encrypted CRUD"| DB
  PM -->|"SHA-256 Chain"| DB
  GW -.->|"Tokenized Prompt Only"| AI
  DB <-->|"AiCache"| AI
```

---

## 2. Zero-PII Outbound & Inbound Sequence Diagrams

### 2A. Outbound Masked Dispatch & Scheduled `.ics` Email Delivery

Counsellor browsers **never** receive raw 10-digit phone numbers, email addresses, or encrypted database fields. The UI sends only `{ leadId, channel, body }` (or meeting schedule parameters).

```mermaid
sequenceDiagram
  autonumber
  actor C as Counsellor Browser (/dashboard)
  participant PM as Perimeter Middleware (perimeter.ts)
  participant GW as Gateway & Mailer (gateway.ts / mailer.ts)
  participant DB as PostgreSQL (ap-south-1)
  participant EXT as Carrier / Gmail SMTP -> AWS SES

  C->>PM: POST /api/gateway/send or /api/meetings { leadId, ... }
  PM->>DB: Verify JWT, user.isActive, OfficeIpAllowlist & APPROVED Device
  alt Suspended, non-office IP, or unapproved/revoked device
    PM->>DB: writeAuditLog(BLOCKED_IP / BLOCKED_DEVICE)
    PM-->>C: 403 Forbidden (ACCOUNT_SUSPENDED / PerimeterBlockedScreen)
  else Perimeter Authorized
    PM->>GW: Forward authorized actor + clientIp + deviceId
    GW->>DB: Fetch Lead (consentStatus, isMinor, guardianConsentVerified, allowLiveEmail)
    alt Consent WITHDRAWN/ERASED or Minor (<18) unverified
      GW-->>C: 403 CONSENT_BLOCKED / MINOR_GUARDIAN_CONSENT_REQUIRED
    else Eligible for Dispatch
      Note over GW: Decrypt phone/email strictly in server RAM<br/>(SMTP fires only if allowLiveEmail === true, zeroed in finally)
      GW->>GW: scrubInlinePII(body) -> [REDACTED-*] + build RFC-5545 .ics
      GW->>EXT: Dispatch masked call/WA/SMS or Gmail SMTP + .ics invite
      GW->>DB: Save Interaction (bodyRedacted) / ScheduledMeeting + SLA update
      GW->>DB: writeAuditLog(SEND_COMMUNICATION / SCHEDULE_MEETING, prevHash -> recordHash)
      GW-->>C: 200/201 OK { SafeLeadDTO (masked only), emailDeliveryMode }
    end
  end
```

### 2B. Student Portal Warm-Lead Presence, PII Scrub & Live Video Handoff

Students authenticate or register on `/portal` (`→ /widget`). Brochure downloads and live heartbeats pin the student to `#1` in `/dashboard` with zero audit-log spam, inline PII is scrubbed **before** DB persistence, and video/meeting escalations push interactive cards straight back to the student tab.

```mermaid
sequenceDiagram
  autonumber
  actor S as Student Browser (/portal -> /widget)
  participant API as Public Widget API (/api/public/widget/*)
  participant SCRUB as Inline Scrubber (pii-scrubber.ts)
  participant DB as PostgreSQL (ap-south-1)
  actor C as Counsellor Cockpit (/dashboard)

  S->>API: POST /start or /login (phone/email HMAC lookup + scrypt password)
  API->>DB: Set lastOnlineAt + lastActivity ("Downloaded Fee Brochure")
  S->>API: POST /ping (presence heartbeat — zero audit-log rows)
  C->>DB: 3s silent queue poll (GET /api/leads)
  DB-->>C: Pins student #1 as "LIVE ONLINE • WARM" (isOnlineNow <= 35s)

  S->>API: POST /message ("Call me on 9876543210")
  API->>SCRUB: scrubInlinePII(body)
  SCRUB-->>API: "Call me on [REDACTED-PHONE]" (redactionCount: 1)
  API->>DB: Persist Interaction.bodyRedacted (raw digits discarded)

  Note over C,S: One-Click Escalation to Ephemeral Video or Scheduled Session
  C->>DB: POST /api/gateway/send { channel: "VIDEO" } or POST /api/meetings
  DB-->>C: Ephemeral meet.jit.si room + VIDEO_HANDOFF / MEETING_SCHEDULED card
  S->>API: GET /messages
  API-->>S: Renders clickable Video card + triggers Desktop Pop-Up Alert
```

---

## 3. Zero-Trust Enforcement Stack (7 Layers)

| Layer | Security Control | Enforcement Mechanism | Primary Source File |
| :--- | :--- | :--- | :--- |
| **1. Network Perimeter** | Office IP / CIDR Allowlist | Normalizes IPv4-mapped IPv6, matches exact IPs and IPv4 CIDRs against active `OfficeIpAllowlist` rows. Blocks non-office requests with `403 BLOCKED_IP` and audit logs every attempt. | [`src/lib/ip.ts`](../src/lib/ip.ts) |
| **2. Two-Key Lifecycle & Kill-Switch** | Staff Provision/Suspend + `HttpOnly` Device Token + 8s Heartbeat | No open self-signup: Managers create Key 1 identity (`POST /api/governance/users`) with no auto-approved workstation; Key 2 blocks login data access until device is `APPROVED`. Suspending staff (`PATCH /api/governance/users/[id]`) sets `isActive=false`, revokes devices, reassigns open leads, and triggers `403 ACCOUNT_SUSPENDED` on `/api/security/heartbeat` within `8s`. | [`src/lib/perimeter.ts`](../src/lib/perimeter.ts) • [`src/app/api/governance/users/`](../src/app/api/governance/users/) |
| **3. Field Encryption, Blind Lookup & Mailer** | AES-256-GCM + HMAC-SHA256 + Guarded SMTP/`.ics` | Encrypts phone & email with 12-byte random IV + GCM auth tag. Blind dedup/login via `phoneLookupHash` & `emailLookupHash` (HMAC-SHA256) and `scrypt` passwords (`passwordHash`, `studentPasswordHash`). `mailer.ts` decrypts `emailEncrypted` in server RAM only when `allowLiveEmail === true` (zeroing memory in `finally`) to send branded HTML + RFC-5545 `.ics` invites while keeping staff UI masked. | [`src/lib/crypto.ts`](../src/lib/crypto.ts) • [`src/lib/mailer.ts`](../src/lib/mailer.ts) |
| **4. Inline Content Redaction** | Deterministic Regex PII Scrubber | Scrubs `+91` phones, 12-digit Aadhaar numbers, email addresses, and bare 10-digit Indian mobile numbers before persisting free-text interaction bodies, meeting notes, or sending prompts to AI. | [`src/lib/pii-scrubber.ts`](../src/lib/pii-scrubber.ts) |
| **5. Tamper-Evident Forensics** | SHA-256 Hash-Chained Audit Ledger | Monotonic `sequenceNumber` links each `AuditLog` entry to `prevHash` (genesis `0×64`). Detects rapid profile harvesting (`>= 15 VIEW_PROFILE` in `5 min`) and exposes full-chain verification via `POST /api/governance/audit/verify`. | [`src/lib/audit.ts`](../src/lib/audit.ts) |
| **6. Zero-PII Serialization & Anti-Scraping** | Explicit Allowlist DTOs + Export Block | `serializeLeadSafe` and `serializeUserSafe` physically strip `phoneEncrypted`, `emailEncrypted`, `phoneLookupHash`, `emailLookupHash`, `studentPasswordHash`, and `passwordHash`. `/api/leads/export` returns permanent `403 BLOCKED_EXPORT`; `/api/leads` caps pagination at `25` rows. | [`src/lib/serializers.ts`](../src/lib/serializers.ts) |
| **7. Global Anti-Exfiltration & Desk Shield** | Document-Level Copy Lock + Watermark + `Alt+L` Privacy Shield | `useAntiExfiltrationGuard` intercepts `Ctrl/Cmd+A/C/X`, `copy`, `cut`, and `contextmenu` on all non-editable elements (plus `Ctrl/Cmd+P` globally), overwrites clipboard text with `[BLOCKED BY VAULTEDU ZERO-TRUST POLICY...]`, and logs debounced `BLOCKED_COPY_PRINT` telemetry (anomaly at `>=3/10m`). `ForensicWatermark` stamps `Name • Device • IP • HH:MM`, and `AppShell` provides 1-click **`Lock Desk` (`Alt+L`)** blur shield. | [`src/components/ForensicWatermark.tsx`](../src/components/ForensicWatermark.tsx) • [`src/components/AppShell.tsx`](../src/components/AppShell.tsx) |

---

## 4. 9-Table PostgreSQL Data Model (`prisma/schema.prisma`)

Schema defines **9 normalized models** and **9 enums** (`UserRole`, `DeviceStatus`, `ChannelType`, `InteractionDirection`, `PipelineStage`, `ConsentStatus`, `AuditAction`, `MeetingStatus`, `InstitutionMode`).

| Model | Primary Purpose | Encryption / Masking Posture | Retention & Compliance |
| :--- | :--- | :--- | :--- |
| **`User`** | Counsellors, Team Leads & Managers with specialization, `maxActiveLeads`, and `isActive` offboarding flag. | `passwordHash` (`scrypt` salted hash); stripped by `serializeUserSafe()`. | Soft-disable (`isActive=false`) revokes devices & preserves audit trail. |
| **`RegisteredDevice`** | Workstation trust registry binding browser/device fingerprints and `HttpOnly` token hashes (`PENDING` → `APPROVED` → `REVOKED`). | Stores SHA-256 `fingerprintHash` & `tokenHash` only (no raw cookie tokens). | Retained for incident forensics; instant revocation. |
| **`OfficeIpAllowlist`** | Active office static IPs and IPv4 CIDR ranges (e.g., `103.21.44.0/24`). | Non-PII network configuration. | Managed exclusively by `MANAGER` role. |
| **`Lead`** | Prospective student record, ownership, SLA timers, pipeline stage, DPDP consent state, plus v3.0 student auth & live presence (`lastOnlineAt`, `lastActivity`, `allowLiveEmail`). | `phoneEncrypted` & `emailEncrypted` (AES-256-GCM); `phoneLookupHash` & `emailLookupHash` (HMAC-SHA256); `studentPasswordHash` (`scrypt`); client receives masked fields only. | Rule 8 erasure overwrites encrypted PII with `ERASED_DPDP_RULE_8` / `[ERASED]` while keeping anonymous funnel counts. |
| **`ScheduledMeeting`** *(`scheduled_meetings`)* | Counsellor day-planner & student portal appointments (`VIDEO`, `CALL`, `WALK_IN`) with `MeetingStatus` (`SCHEDULED`, `COMPLETED`, `CANCELLED`), Jitsi `joinUrl`, `location`, and `reminderSentAt`. | `notesRedacted` scrubbed by `scrubInlinePII()`; student email/phone resolved server-side for `.ics` invites & reminders. | Cascaded cleanly with parent lead/counsellor; logged via `SCHEDULE_MEETING`. |
| **`Interaction`** | Unified chronological timeline across all 7 `ChannelType`s (`CALL`, `WHATSAPP`, `SMS`, `EMAIL`, `WEB_CHAT`, `VIDEO`, `WALK_IN`), incl. `VIDEO_HANDOFF` & `MEETING_SCHEDULED` cards. | `bodyRedacted` scrubbed by `scrubInlinePII()` prior to insert; `piiRedactedCount` recorded for compliance visibility. | On DPDP erasure, transcripts are purged to erasure marker text. |
| **`AuditLog`** | Append-only forensic ledger covering 20 `AuditAction` types (incl. `BLOCKED_COPY_PRINT`, `CSV_IMPORT`, `SCHEDULE_MEETING`, `STAFF_PROVISION`, `STAFF_STATUS_CHANGE`). | Stores `ipAddress`, `deviceId`, `prevHash`, `recordHash`, and `anomalyFlag` (zero raw student phone/email). | 1-year tamper-evident DPDP retention with live hash-chain verification. |
| **`AiCache`** | Server-side cache of `gemini-3.5-flash-lite` catch-up briefs and EN/Hinglish drafts keyed by `leadId` + `lastInteractionId`. | Generated strictly from tokenized `[STUDENT]` / `[GUARDIAN]` prompts; zero raw PII stored. | Invalidated when a new interaction arrives (0 repeat tokens on unchanged state). |
| **`OrgSetting`** | Singleton org configuration (`institutionMode`, `enforceIpLock`, `enforceDeviceLock`, `slaMinutes`, anomaly thresholds). | Non-PII operational policy. | Single row (`id = "default"`), editable by `MANAGER`. |

---

## 5. API Surface Overview (39 Route Handlers)

All protected routes execute `enforcePerimeter(req)` before touching business data:

- **Health & Public Ingestion (8):** `GET /api/health`, `POST /api/public/kiosk/checkin`, `POST /api/public/widget/start`, `POST /api/public/widget/login`, `POST /api/public/widget/activity`, `POST /api/public/widget/ping`, `POST /api/public/widget/message`, `GET /api/public/widget/messages`
- **Auth & Session (3):** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Security Perimeter & Telemetry (4):** `GET /api/security/heartbeat`, `POST /api/security/report-violation`, `POST /api/security/sandbox-enroll`, `POST /api/security/simulate-perimeter`
- **Leads & Bulk Controls (6):** `GET /api/leads` (25-row cap, warm-lead online sort), `POST /api/leads/capture`, `GET/POST /api/leads/export` (permanent `403`), `POST /api/leads/import-csv`, `GET/PATCH /api/leads/[id]`, `GET /api/leads/[id]/interactions`
- **Unified 7-Channel Gateway (2):** `POST /api/gateway/send`, `POST /api/gateway/simulate-inbound`
- **Meetings & Scheduler (3):** `GET/POST /api/meetings`, `PATCH /api/meetings/[id]`, `POST /api/meetings/[id]/remind`
- **Surgical AI Assist (1):** `POST /api/ai/assist`
- **Team Lead Operations (2):** `GET /api/team/overview`, `POST /api/team/reassign`
- **Manager Governance & DPDP 2027 (10):** `GET /api/governance/overview`, `PATCH /api/governance/settings`, `POST /api/governance/ip-allowlist`, `DELETE /api/governance/ip-allowlist/[id]`, `PATCH /api/governance/devices/[id]`, `POST /api/governance/users`, `PATCH /api/governance/users/[id]`, `POST /api/governance/audit/verify`, `POST /api/governance/dpdp/erase/[leadId]`, `POST /api/governance/dpdp/breach-report`

---

## 6. Hackathon Implementation (₹0) vs. Production India Deployment

| Component | Hackathon Live Build (₹0 Budget) | Production India Deployment (Mumbai `ap-south-1`) |
| :--- | :--- | :--- |
| **App Hosting** | Vercel Hobby (Edge/Node serverless) | AWS Lightsail Mumbai (`ap-south-1`) behind WireGuard VPN & Nginx TLS |
| **Database** | Supabase PostgreSQL Free Tier (`ap-south-1`) | Managed PostgreSQL 16 (`ap-south-1`) + encrypted daily offsite snapshots |
| **Network Lock** | App-layer IP/CIDR allowlist + Judge Sandbox Enroll | WireGuard / Zero-Trust corporate tunnel + static office WAN CIDR |
| **Workstation Trust** | Two-Key Staff Lifecycle + `HttpOnly` token + 8s heartbeat | Same Two-Key registry + OS-level MDM / client mTLS certificates |
| **Voice Calls** | Server-side masked softphone adapter + call disposition | Plivo India Direct SIP Trunk (`₹0.38/min` + `₹200/mo` DID per 50 seats) |
| **WhatsApp** | Direct Meta Cloud gateway adapter + rate optimizer | Meta WhatsApp Cloud API India direct (`₹0.115` utility / `₹0.8631` mktg, `₹0` BSP) |
| **SMS** | Gateway adapter with inline PII scrubbing | TRAI DLT Direct SMS (`₹0.17/SMS`) |
| **Email & Calendar Invites** | **Gmail SMTP** (`nodemailer`, `allowLiveEmail` synthetic-seed guard, RFC-5545 `.ics`, ₹0) | **AWS SES Mumbai** (`₹0.009/email`) + `.ics` calendar invites |
| **Video Counselling** | Ephemeral `meet.jit.si` rooms + live chat handoff card | Self-hosted Jitsi Meet + Coturn TURN server (`₹0/min` variable cost) |
| **AI Co-Pilot** | Google `gemini-3.5-flash-lite` + `AiCache` + deterministic fallback | Same model & `AiCache` with regional VPC egress / enterprise DPA |
