# VaultEdu CRM v2.1 — Technical Architecture Specification

> **Core Design Thesis:** Zero-trust containment only succeeds when working inside the vault is faster than leaking leads to personal WhatsApp. VaultEdu CRM enforces sovereign security strictly at the server boundary while presenting a sub-second, 3-pane omnichannel cockpit to office-bound counsellors.

![VaultEdu CRM v2.1 System Architecture](./architecture.svg)

---

## 1. System Topology (GitHub-Native Mermaid Flowchart)

This flowchart mirrors the vector architecture diagram above for environments that render Mermaid directly.

```mermaid
flowchart LR
  subgraph CH["7 Student Touchpoints (1 Gateway)"]
    C1["Live Web Chat (/widget)"]
    C2["Campus Walk-In Kiosk (/kiosk)"]
    C3["Ephemeral Video (Jitsi WebRTC)"]
    C4["Voice SIP Trunk (Plivo India)"]
    C5["WhatsApp Cloud (Meta Direct)"]
    C6["TRAI DLT SMS & AWS SES Email"]
    C7["Encrypted Bulk CSV Import"]
  end

  subgraph SRV["Next.js 15 Server Boundary (Zero Raw PII Ever Leaves)"]
    direction TB
    GW["Unified Channel Gateway & DPDP Guard\n(src/lib/gateway.ts • pii-scrubber.ts • allocation.ts)\nRegex Inline Redaction • Rule 10 <18 Lock • 15m SLA"]
    PM["Zero-Trust Perimeter Middleware\n(src/lib/perimeter.ts • ip.ts • serializers.ts)\nIP/CIDR Lock • HttpOnly Device Token • 8s Heartbeat\nStrict Safe DTO • 403 Export Block • 25-Row Cap"]
    GW <--> PM
  end

  subgraph RBAC["Registered Office Workstations"]
    R1["Counsellor Cockpit (/dashboard)\n3-Pane Timeline • Kanban • Power-Dialer\nForensic Watermark & Telemetry"]
    R2["Team Lead Command (/team)\nSLA Breach Radar • Smart Reassign\nEncrypted Bulk CSV Import"]
    R3["Manager & DPDP Console (/governance)\nDevice Revoke • SHA-256 Verify\nRule 8 Erasure • 72h Breach Notice"]
  end

  subgraph DATA["Sovereign Data & AI Layer"]
    DB[("Supabase PostgreSQL (ap-south-1 Mumbai)\nAES-256-GCM Encrypted Contacts\nHMAC-SHA256 Blind Dedup Hash\nAppend-Only SHA-256 Audit Ledger\n8 Normalized Tables")]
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

### 2A. Outbound Masked Call / WhatsApp Dispatch

Counsellor browsers **never** receive raw 10-digit phone numbers, email addresses, or encrypted database fields. The UI sends only `{ leadId, channel, body }`.

```mermaid
sequenceDiagram
  autonumber
  actor C as Counsellor Browser (/dashboard)
  participant PM as Perimeter Middleware (perimeter.ts)
  participant GW as Unified Gateway (gateway.ts)
  participant DB as PostgreSQL (ap-south-1)
  participant EXT as Carrier / Meta Cloud API

  C->>PM: POST /api/gateway/send { leadId, channel, body }
  PM->>DB: Verify JWT, OfficeIpAllowlist & RegisteredDevice (APPROVED)
  alt IP outside office allowlist or device revoked
    PM->>DB: writeAuditLog(BLOCKED_IP / BLOCKED_DEVICE)
    PM-->>C: 403 Forbidden (PerimeterBlockedScreen)
  else Perimeter Authorized
    PM->>GW: Forward authorized actor + clientIp + deviceId
    GW->>DB: Fetch Lead (consentStatus, isMinor, guardianConsentVerified)
    alt Consent WITHDRAWN/ERASED or Minor (<18) unverified
      GW-->>C: 403 CONSENT_BLOCKED / MINOR_GUARDIAN_CONSENT_REQUIRED
    else Eligible for Dispatch
      Note over GW: Decrypt phoneEncrypted strictly in RAM\n(never logged, never serialized)
      GW->>GW: scrubInlinePII(body) -> [REDACTED-*]
      GW->>EXT: Dispatch to masked target via direct India trunk / API
      GW->>DB: Save Interaction (bodyRedacted) + advance SLA/stage
      GW->>DB: writeAuditLog(SEND_COMMUNICATION, prevHash -> recordHash)
      GW-->>C: 200 OK { SafeLeadDTO (phoneMasked only), gatewayReceipt }
    end
  end
```

### 2B. Inbound Student PII Leak & Live Chat-to-Video Handoff

Even when a student voluntarily types sensitive contact numbers inside `/widget`, inline PII is scrubbed **before** database persistence. When a counsellor escalates to video, the gateway pushes an interactive `VIDEO_HANDOFF` card directly into the student's chat window.

```mermaid
sequenceDiagram
  autonumber
  actor S as Student Browser (/widget)
  participant GW as Unified Gateway (gateway.ts)
  participant SCRUB as Inline Scrubber (pii-scrubber.ts)
  participant DB as PostgreSQL (ap-south-1)
  actor C as Counsellor Cockpit (/dashboard)

  S->>GW: POST /api/public/widget/message ("Call me on 9876543210")
  GW->>SCRUB: scrubInlinePII(body)
  SCRUB-->>GW: "Call me on [REDACTED-PHONE]" (redactionCount: 1)
  GW->>DB: Persist Interaction.bodyRedacted (raw digits discarded)
  C->>GW: Poll /api/leads/[id]/interactions
  GW-->>C: Renders "[REDACTED-PHONE]" with redaction badge

  Note over C,S: One-Click Escalation to Ephemeral Video
  C->>GW: POST /api/gateway/send { leadId, channel: "VIDEO" }
  GW->>GW: Generate ephemeral room slug (vaultedu-<lead>-<hex>)
  GW->>DB: Create VIDEO Interaction + Web Chat VIDEO_HANDOFF card
  GW->>DB: writeAuditLog(SEND_COMMUNICATION)
  GW-->>C: 200 OK (joinUrl + webChatInviteSent: true)
  S->>GW: GET /api/public/widget/messages
  GW-->>S: Displays clickable "Join Secure Video Session" card
```

---

## 3. Zero-Trust Enforcement Stack (7 Layers)

| Layer | Security Control | Enforcement Mechanism | Primary Source File |
| :--- | :--- | :--- | :--- |
| **1. Network Perimeter** | Office IP / CIDR Allowlist | Normalizes IPv4-mapped IPv6, matches exact IPs and IPv4 CIDRs against active `OfficeIpAllowlist` rows. Blocks non-office requests with `403 BLOCKED_IP` and audit logs every attempt. | [`src/lib/ip.ts`](../src/lib/ip.ts) |
| **2. Workstation Binding & Kill-Switch** | Hardware-Bound `HttpOnly` Device Token + 8s Heartbeat | Validates SHA-256 hashed workstation cookie against `RegisteredDevice.status === APPROVED`. `AppShell.tsx` polls `/api/security/heartbeat` every `8s` (silent on `200 OK`, pauses when tab is hidden) for instant lockout on manager revocation. | [`src/lib/perimeter.ts`](../src/lib/perimeter.ts) |
| **3. Field-Level Encryption & Blind Dedup** | AES-256-GCM + HMAC-SHA256 | Encrypts phone & email with fresh 12-byte IV and GCM auth tag (`iv:authTag:cipher`). Deduplicates cross-channel inquiries via keyed HMAC-SHA256 of normalized 10-digit phone (`phoneLookupHash`). Passwords use `scrypt` with random 16-byte salt and `timingSafeEqual`. | [`src/lib/crypto.ts`](../src/lib/crypto.ts) |
| **4. Inline Content Redaction** | Deterministic Regex PII Scrubber | Scrubs `+91` phones, 12-digit Aadhaar numbers, email addresses, and bare 10-digit Indian mobile numbers before persisting free-text interaction bodies or sending prompts to AI. | [`src/lib/pii-scrubber.ts`](../src/lib/pii-scrubber.ts) |
| **5. Tamper-Evident Forensics** | SHA-256 Hash-Chained Audit Ledger | Monotonic `sequenceNumber` links each `AuditLog` entry to the previous `recordHash` (genesis `0×64`). Detects rapid profile harvesting (`>= 15 VIEW_PROFILE` in `5 min`) and exposes full-chain verification via `/api/governance/audit/verify`. | [`src/lib/audit.ts`](../src/lib/audit.ts) |
| **6. Zero-PII Serialization & Anti-Scraping** | Explicit Allowlist DTOs + Export Block | `serializeLeadSafe` and `serializeUserSafe` physically strip `phoneEncrypted`, `emailEncrypted`, `phoneLookupHash`, and `passwordHash`. `/api/leads/export` returns permanent `403 BLOCKED_EXPORT`; `/api/leads` caps pagination at `25` rows. | [`src/lib/serializers.ts`](../src/lib/serializers.ts) |
| **7. Client-Side Deterrence & Telemetry** | Forensic Watermark + Violation Reporting | Renders a dynamic tiled watermark (`Name • Device • IP • IST HH:MM`) and intercepts `copy`, `cut`, `Ctrl/Cmd+P`, and `contextmenu` on protected dossier/timeline views — reporting violations (debounced 1/2s) to `/api/security/report-violation` (`BLOCKED_COPY_PRINT`). | [`src/components/ForensicWatermark.tsx`](../src/components/ForensicWatermark.tsx) |

---

## 4. 8-Table PostgreSQL Data Model (`prisma/schema.prisma`)

Schema defines **8 normalized models** and **8 enums** (`UserRole`, `DeviceStatus`, `ChannelType`, `InteractionDirection`, `PipelineStage`, `ConsentStatus`, `AuditAction`, `InstitutionMode`).

| Model | Primary Purpose | Encryption / Masking Posture | Retention & Compliance |
| :--- | :--- | :--- | :--- |
| **`User`** | Counsellors, Team Leads & Managers with specialization (`MBA`, `BTech`, `NEET`, `ALL`) and `maxActiveLeads` capacity cap. | `passwordHash` (`scrypt` salted hash); stripped by `serializeUserSafe()`. | Active lifecycle; soft-disable via `isActive`. |
| **`RegisteredDevice`** | Workstation trust registry binding browser/device fingerprints and `HttpOnly` token hashes to a staff user (`PENDING` → `APPROVED` → `REVOKED`). | Stores SHA-256 `fingerprintHash` & `tokenHash` only (no raw cookie tokens). | Retained for incident forensics; instant revocation. |
| **`OfficeIpAllowlist`** | Active office static IPs and IPv4 CIDR ranges (e.g., `103.21.44.0/24`). | Non-PII network configuration. | Managed exclusively by `MANAGER` role. |
| **`Lead`** | Prospective student record, ownership, 15-min SLA timestamps, pipeline stage, and DPDP consent state (`GRANTED` / `WITHDRAWN` / `ERASED`). | `phoneEncrypted` & `emailEncrypted` (AES-256-GCM); `phoneLookupHash` (HMAC-SHA256); client receives only `phoneMasked` & `emailMasked`. | Rule 8 erasure overwrites encrypted PII with `[ERASED]` while preserving anonymous funnel counts. |
| **`Interaction`** | Unified chronological timeline across all 7 `ChannelType`s (`CALL`, `WHATSAPP`, `SMS`, `EMAIL`, `WEB_CHAT`, `VIDEO`, `WALK_IN`). | `bodyRedacted` scrubbed by `scrubInlinePII()` prior to insert; `piiRedactedCount` recorded for compliance visibility. | On DPDP erasure, transcripts are purged to erasure marker text. |
| **`AuditLog`** | Append-only forensic ledger tracking every login, profile view, message dispatch, export block, copy/print attempt, device action, and DPDP event. | Stores `ipAddress`, `deviceId`, `prevHash`, `recordHash`, and `anomalyFlag` (zero raw student phone/email). | 1-year tamper-evident DPDP retention with live hash-chain verification. |
| **`AiCache`** | Server-side cache of `gemini-3.5-flash-lite` catch-up briefs and EN/Hinglish drafts keyed by `leadId` + `lastInteractionId`. | Generated strictly from tokenized `[STUDENT]` / `[GUARDIAN]` prompts; zero raw PII stored. | Invalidated automatically when a new interaction arrives (0 repeat tokens on unchanged state). |
| **`OrgSetting`** | Singleton org configuration (`institutionMode`, `enforceIpLock`, `enforceDeviceLock`, `slaMinutes`, anomaly thresholds). | Non-PII operational policy. | Single row (`id = "default"`), editable by `MANAGER`. |

---

## 5. API Surface Overview (31 Route Handlers)

All protected routes execute `enforcePerimeter(req)` before touching business data:

- **Health & Public Ingestion (5):** `GET /api/health`, `POST /api/public/kiosk/checkin`, `POST /api/public/widget/start`, `POST /api/public/widget/message`, `GET /api/public/widget/messages`
- **Auth & Session (3):** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Security Perimeter & Telemetry (4):** `GET /api/security/heartbeat`, `POST /api/security/report-violation`, `POST /api/security/sandbox-enroll`, `POST /api/security/simulate-perimeter`
- **Leads & Bulk Controls (6):** `GET /api/leads` (25-row cap), `POST /api/leads/capture`, `GET /api/leads/export` (permanent `403`), `POST /api/leads/import-csv`, `GET/PATCH /api/leads/[id]`, `GET /api/leads/[id]/interactions`
- **Unified 7-Channel Gateway (2):** `POST /api/gateway/send`, `POST /api/gateway/simulate-inbound`
- **Surgical AI Assist (1):** `POST /api/ai/assist`
- **Team Lead Operations (2):** `GET /api/team/overview`, `POST /api/team/reassign`
- **Manager Governance & DPDP 2027 (8):** `GET /api/governance/overview`, `PATCH /api/governance/settings`, `GET/POST /api/governance/ip-allowlist`, `DELETE /api/governance/ip-allowlist/[id]`, `PATCH /api/governance/devices/[id]`, `GET /api/governance/audit/verify`, `POST /api/governance/dpdp/erase/[leadId]`, `GET /api/governance/dpdp/breach-report`

---

## 6. Hackathon Implementation (₹0) vs. Production India Deployment

| Component | Hackathon Live Build (₹0 Budget) | Production India Deployment (Mumbai `ap-south-1`) |
| :--- | :--- | :--- |
| **App Hosting** | Vercel Hobby (Edge/Node serverless) | AWS Lightsail Mumbai (`ap-south-1`) behind WireGuard VPN & Nginx TLS |
| **Database** | Supabase PostgreSQL Free Tier (`ap-south-1`) | Managed PostgreSQL 16 (`ap-south-1`) + encrypted daily offsite snapshots |
| **Network Lock** | App-layer IP/CIDR allowlist + Judge Sandbox Enroll | WireGuard / Zero-Trust corporate tunnel + static office WAN CIDR |
| **Workstation Trust** | Signed `HttpOnly` token + DB registry + 8s heartbeat | Same token registry + OS-level MDM / client mTLS certificates |
| **Voice Calls** | Server-side masked softphone adapter + call disposition | Plivo India Direct SIP Trunk (`₹0.38/min` + `₹200/mo` DID per 50 seats) |
| **WhatsApp** | Direct Meta Cloud gateway adapter + rate optimizer | Meta WhatsApp Cloud API India direct (`₹0.115` utility / `₹0.8631` mktg, `₹0` BSP) |
| **SMS & Email** | Gateway adapters with inline PII scrubbing | TRAI DLT Direct SMS (`₹0.17/SMS`) + AWS SES Mumbai (`₹0.009/email`) |
| **Video Counselling** | Ephemeral `meet.jit.si` rooms + live chat handoff card | Self-hosted Jitsi Meet + Coturn TURN server (`₹0/min` variable cost) |
| **AI Co-Pilot** | Google `gemini-3.5-flash-lite` + `AiCache` + deterministic fallback | Same model & `AiCache` with regional VPC egress / enterprise DPA |
