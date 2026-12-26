# VaultEdu CRM v2.1 — One-Page Data Security & DPDP Act (2027) Architecture Note

*Live Demo: `https://vaultedu-crm.vercel.app` • Repo: `github.com/abhinavsingh27022006-boop/vaultedu-crm` • Target Regulation: India DPDP Act & Rules (Effective May 13, 2027 — Penalties up to ₹250 Cr)*

---

## 1. Threat Model & Containment Thesis

Admissions floors in Indian EdTech and higher education handle high-value, consent-sensitive student and minor (`<18`) contact records under high staff turnover. **VaultEdu CRM v2.1** neutralizes five primary failure modes: **(1) insider lead poaching / bulk export**, **(2) personal WhatsApp shadow IT**, **(3) off-campus / home logins**, **(4) analog screen capture & clipboard scraping**, and **(5) DPDP Act 2027 statutory non-compliance**.

> **Core Design Invariant:** *Zero raw student PII (phone, email, Aadhaar, or ciphertext) ever crosses the server boundary to the browser, DevTools payloads, or third-party AI models.* Outbound telephony/messaging resolves encrypted contacts strictly inside server RAM via `lead_id`.

---

## 2. Layer 1 — Network & Workstation Perimeter (`src/lib/ip.ts`, `src/lib/perimeter.ts`, `src/lib/auth.ts`)

- **Office IP / CIDR Allowlist:** `extractClientIp()` normalizes `x-forwarded-for` / `x-real-ip` (including IPv4-mapped IPv6 `::ffff:` addresses), and `isIpAllowed()` enforces exact match and bitwise IPv4 CIDR matching against active `OfficeIpAllowlist` rows in PostgreSQL (`ap-south-1`). Non-matching requests fail closed with HTTP `403 BLOCKED_IP`.
- **Hardware-Bound Workstation Token:** Staff sign in with HS256 JWT session cookies (`vaultedu_session`, 12h TTL) paired with a 32-byte random device token (`vaultedu_device`, 30-day TTL). Both cookies enforce `HttpOnly; SameSite=Lax; Secure` (in production). Only the **SHA-256 hash** (`tokenHash`) is persisted in `RegisteredDevice`; access requires `status === "APPROVED"`.
- **Approval Workflow & 8-Second Kill-Switch:** Managers approve or revoke workstations in 1 click. A lightweight active heartbeat (`GET /api/security/heartbeat`) polls every **8 seconds** — returning zero-audit-noise `200 active` when valid, or immediately returning `403 BLOCKED_DEVICE` / `BLOCKED_IP` to lock out revoked sessions without user clicks.
- **Judge Sandbox Gate:** `POST /api/security/sandbox-enroll` lets evaluators enroll their browser IP/workstation when `DEMO_MODE !== "false"`. In production (`DEMO_MODE=false`), the endpoint hard-fails with `403 DEMO_MODE_DISABLED` behind static office CIDRs / WireGuard VPN.

## 3. Layer 2 — Zero-PII Encryption, Masking & Inline Redaction (`src/lib/crypto.ts`, `src/lib/serializers.ts`, `src/lib/pii-scrubber.ts`)

- **AES-256-GCM at Rest:** Phone numbers and email addresses are encrypted with Node `crypto` `aes-256-gcm` using a unique 12-byte random IV and authentication tag per record (`ivHex:authTagHex:cipherHex`). Passwords use `scrypt` (16-byte random salt, `timingSafeEqual`).
- **Blind Deduplication:** `hashPhoneLookup()` computes a keyed **HMAC-SHA256** digest over the normalized 10-digit mobile number (`phoneLookupHash`) so cross-channel deduplication (Walk-In Kiosk, Web Chat, CSV Import) works with zero plaintext lookup.
- **Allowlist DTO Serialization:** `serializeLeadSafe()` strictly emits masked fields (`+91-XXXXXX####`, `ar***@gmail.com`) and omits `phoneEncrypted`, `emailEncrypted`, and `phoneLookupHash` — preventing raw PII from entering React state or Chrome DevTools JSON.
- **Deterministic Inline PII Scrubber:** `scrubInlinePII()` inspects inbound and outbound free-text chat across all 7 channels, redacting `+91`/10-digit mobile numbers (`[REDACTED-PHONE]`), emails (`[REDACTED-EMAIL]`), and 12-digit Aadhaar numbers (`[REDACTED-AADHAAR]`) before persistence or display.

## 4. Layer 3 — Anti-Exfiltration & Analog Deterrence (`src/components/ForensicWatermark.tsx`, `/api/leads/export`, `/api/leads/import-csv`)

- **Asymmetric Data Flow:** **Encrypted CSV Import is permitted** (`POST /api/leads/import-csv`, `TEAM_LEAD`/`MANAGER` only, `<=100` rows, requiring explicit `consentGranted`, server-encrypted & HMAC-deduped, logging a single PII-free `CSV_IMPORT` aggregate event). **Bulk Export is permanently blocked** (`GET`/`POST /api/leads/export` → `403 BLOCKED_EXPORT` across all roles).
- **Anti-Scraping Pagination Cap:** `GET /api/leads` hard-caps responses at **`<=25` rows** and blocks `export=true`, `format=csv`, or `limit>25` with `403 BLOCKED_EXPORT` and an immutable audit entry.
- **Client Guards & Forensic Watermark:** `useAntiExfiltrationGuard` blocks `copy`, `cut`, `contextmenu`, and `Ctrl/Cmd+P` on protected dossier/timeline views, firing debounced server telemetry to `POST /api/security/report-violation` (`BLOCKED_COPY_PRINT`, auto-escalating to an anomaly alert at **`>=3` attempts in 10 minutes**). A tiled diagonal `<ForensicWatermark>` stamps `User • Device • IP • Live Timestamp` across the workspace to deter smartphone photography.

## 5. Layer 4 — Tamper-Evident Audit Ledger & Insider Detection (`src/lib/audit.ts`)

- **SHA-256 Hash-Chained Ledger:** Every view, dispatch, stage change, export block, copy/print violation, perimeter rejection, CSV import, erasure, and breach report writes an append-only `AuditLog` inside a PostgreSQL transaction linking `sequenceNumber`, `prevHash`, and `recordHash = SHA256(JSON(seq, prevHash, actorId, leadId, action, ipAddress, deviceId, createdAtIso))`.
- **1-Click Verification & Retention:** Managers run `POST /api/governance/audit/verify` (`verifyAuditChain()`) to cryptographically validate every link from genesis (`0×64`) to tip. Schema and retention policies are architected for DPDP Rule 6 **1-year immutable log retention**.
- **Velocity Anomaly Detection:** Rapid profile harvesting (`>=15 VIEW_PROFILE` events by one actor inside a 5-minute rolling window) automatically sets `anomalyFlag = true` with reason `"Rapid profile harvesting detected (>15 views in 5 mins)"`.

## 6. Layer 5 — DPDP Act 2027 Controls & Privacy-Safe AI (`src/lib/ai.ts`, `/api/governance/dpdp/*`)

| DPDP / Privacy Requirement | Technical Implementation | Verified Proof / Endpoint |
| :--- | :--- | :--- |
| **Rule 3 — Notice & Consent** | Itemized `consentStatus`, `consentTimestamp`, and `consentNoticeVersion` (`DPDP-2027-v1.0`). CSV/kiosk rows missing consent are rejected. | `import-csv` skips unconsented rows (`skippedNoConsent`); `verify:sprint1` |
| **Rule 6 — Security & Logs** | AES-256-GCM + `HttpOnly` workstation lock + append-only SHA-256 chain (`1-year retention` target). | `POST /api/governance/audit/verify`; `verify:upgrade-a` |
| **Rule 7 — 72h Breach Notice** | 1-click statutory DPBI preliminary report (`DPBI-72H-YYYYMMDD-XXXXXX`) with +72h deadline, flagged actors & chain status. | `POST /api/governance/dpdp/breach-report`; `verify:sprint4` |
| **Rule 8 — Right to Erasure** | Atomic wipe: `phoneEncrypted="ERASED_DPDP_RULE_8"`, `phoneMasked="[ERASED]"`, purged chat bodies & `AiCache` delete; anonymized funnel preserved. | `POST /api/governance/dpdp/erase/[leadId]`; `verify:sprint4` |
| **Rule 10 — `<18` Minors** | Remote outreach auto-locked until verifiable Guardian Consent; behavioral AI profiling permanently disabled (`MINOR_PRIORITY_SIGNAL`). | Gateway lock & `src/lib/ai.ts`; `verify:sprint3a`, `verify:sprint4` |
| **Zero-PII AI Co-Pilot** | `gemini-3.5-flash-lite` (8s timeout, Postgres `AiCache`, deterministic fallback) receives only locally tokenized `[STUDENT]`/`[GUARDIAN]` text. | `piiStrippedProof` preview; `verify:sprint4` |

---

*Verified end-to-end across 6 automated test suites (`verify:sprint1`, `verify:sprint2`, `verify:sprint3a`, `verify:sprint4`, `verify:upgrade-a`, `verify:live`). Print-ready single-A4 PDF layout: [`docs/SECURITY_NOTE.html`](SECURITY_NOTE.html).*
