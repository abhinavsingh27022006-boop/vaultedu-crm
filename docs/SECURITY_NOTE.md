# VaultEdu CRM v3.0 — One-Page Data Security & DPDP Act (2027) Architecture Note

*Live Demo: `https://vaultedu-crm.vercel.app` • Repo: `github.com/abhinavsingh27022006-boop/vaultedu-crm` • Target Regulation: India DPDP Act & Rules (Effective May 13, 2027 — Penalties up to ₹250 Cr)*

---

## 1. Threat Model & Containment Thesis

Admissions floors in Indian EdTech and higher education handle high-value, consent-sensitive student and minor (`<18`) contact records under high staff turnover. **VaultEdu CRM v3.0** neutralizes five primary failure modes: **(1) insider lead poaching / bulk export**, **(2) personal WhatsApp shadow IT**, **(3) off-campus / rogue-staff access**, **(4) clipboard & analog screen capture**, and **(5) DPDP Act 2027 statutory non-compliance**.

> **Core Design Invariant:** *Zero raw student PII (phone, email, Aadhaar, or ciphertext) ever crosses the server boundary to the browser, DevTools payloads, or third-party AI models.* Outbound calls, WhatsApp, and SMTP/`.ics` emails resolve encrypted contacts strictly inside server RAM via `lead_id`.

---

## 2. Layer 1 — Perimeter & Two-Key Staff Lifecycle (`src/lib/ip.ts`, `src/lib/perimeter.ts`, `/api/governance/users/*`)

- **Office IP / CIDR Allowlist:** `extractClientIp()` normalizes `x-forwarded-for` / `x-real-ip` (incl. `::ffff:` IPv4-mapped IPv6), and `isIpAllowed()` enforces exact and bitwise IPv4 CIDR matching against active `OfficeIpAllowlist` rows (`ap-south-1`). Non-matching requests fail closed with `403 BLOCKED_IP`.
- **Two-Key Zero-Trust Staff Provisioning:** No open self-signup exists. Managers create **Key 1** identity (`POST /api/governance/users`) with no auto-approved workstation; **Key 2** blocks lead access (`403 BLOCKED_DEVICE`) until the staff workstation cookie (`vaultedu_device`, 30-day TTL, SHA-256 `tokenHash` stored) is explicitly `APPROVED`.
- **Instant Offboarding & 8-Second Kill-Switch:** Suspending staff (`PATCH /api/governance/users/[id]`) sets `isActive=false`, revokes all devices, auto-reassigns open leads, and enforces `403 ACCOUNT_SUSPENDED` on login and the silent **8-second heartbeat** (`GET /api/security/heartbeat`). Self-suspension is blocked (`CANNOT_SUSPEND_SELF`).
- **Judge Sandbox Gate:** `POST /api/security/sandbox-enroll` runs only when `DEMO_MODE !== "false"`; production (`DEMO_MODE=false`) hard-fails with `403 DEMO_MODE_DISABLED` behind static office CIDRs / WireGuard VPN.

## 3. Layer 2 — Zero-PII Encryption, Live Masked Email & Redaction (`src/lib/crypto.ts`, `src/lib/mailer.ts`, `src/lib/serializers.ts`)

- **AES-256-GCM at Rest:** Phone numbers and emails are encrypted with Node `crypto` `aes-256-gcm` using a unique 12-byte random IV and GCM auth tag (`ivHex:authTagHex:cipherHex`). Passwords use `scrypt` (16-byte random salt, `timingSafeEqual`).
- **Blind HMAC Lookup & Student Auth:** `hashPhoneLookup()` and `hashEmailLookup()` compute keyed **HMAC-SHA256** digests (`phoneLookupHash`, `emailLookupHash`) for cross-channel dedup and authenticated student return logins (`POST /api/public/widget/login`, `scrypt` `studentPasswordHash`) with zero plaintext lookup.
- **Guarded Live SMTP / `.ics` Mailer:** `src/lib/mailer.ts` decrypts `emailEncrypted` strictly in server RAM **only when `allowLiveEmail === true`** (preventing accidental sends to synthetic seeds), wipes the local variable in `finally`, and sends branded HTML + RFC-5545 `.ics` invites while staff views stay masked (`ab***@gmail.com`).
- **Allowlist DTOs & Inline PII Scrubber:** `serializeLeadSafe()` / `serializeUserSafe()` strip all ciphertext, lookup hashes, and password hashes. `scrubInlinePII()` (`pii-scrubber.ts`) redacts `+91`/10-digit phones, emails, and 12-digit Aadhaar across all 7 channels and meeting notes before persistence or AI egress.

## 4. Layer 3 — Global Anti-Exfiltration & Analog Deterrence (`src/components/ForensicWatermark.tsx`, `AppShell.tsx`)

- **Asymmetric Data Flow & Row Cap:** **Encrypted CSV Import** (`POST /api/leads/import-csv`, `TEAM_LEAD`/`MANAGER`, `≤100` rows, consent required, HMAC-deduped) is permitted; **Bulk Export** (`GET/POST /api/leads/export`) returns permanent **`403 BLOCKED_EXPORT`** across all roles. `GET /api/leads` hard-caps responses at **`≤25` rows** and blocks `export=true`, `format=csv`, or `limit>25`.
- **Document-Level Copy Lock + Clipboard Overwrite:** `useAntiExfiltrationGuard` intercepts `Ctrl/Cmd+A`, `C`, `X`, `copy`, `cut`, and `contextmenu` everywhere outside editable inputs (and `Ctrl/Cmd+P` globally), actively overwriting the clipboard with `[BLOCKED BY VAULTEDU ZERO-TRUST POLICY — INCIDENT LOGGED TO SHA-256 AUDIT LEDGER]` and logging debounced `BLOCKED_COPY_PRINT` events (auto-escalating to an anomaly at **`≥3` attempts in 10 mins**).
- **1-Click Desk Shield & Watermark:** **`Lock Desk` (`Alt+L`)** activates a full-viewport blurred shoulder-surfing shield while preserving the encrypted session. A diagonal `<ForensicWatermark>` stamps `User • Device • IP • Live Time` across every protected view.

## 5. Layer 4 — Tamper-Evident Audit Ledger & Insider Detection (`src/lib/audit.ts`)

- **SHA-256 Hash-Chained Ledger:** Every view, dispatch, stage change, export block, copy/print violation, CSV import, meeting schedule, staff provision/status change, erasure, and breach report writes an append-only `AuditLog` inside a PostgreSQL transaction linking `sequenceNumber`, `prevHash`, and `recordHash = SHA256(JSON(...))`.
- **1-Click Verification & Retention:** Managers run `POST /api/governance/audit/verify` (`verifyAuditChain()`) to validate every link from genesis (`0×64`) to tip. Schema and append-only design target DPDP Rule 6 **1-year immutable log retention**.
- **Velocity Anomaly Detection:** Rapid profile harvesting (`≥15 VIEW_PROFILE` events by one actor inside a 5-minute rolling window) automatically sets `anomalyFlag = true` (`vikram@vaultedu.in` pre-seeded).

## 6. Layer 5 — DPDP Act 2027 Controls & Privacy-Safe AI (`src/lib/ai.ts`, `/api/governance/dpdp/*`)

| DPDP / Privacy Requirement | Technical Implementation | Verified Proof / Endpoint |
| :--- | :--- | :--- |
| **Rule 3 — Notice & Consent** | Itemized `consentStatus`, `consentTimestamp` & `consentNoticeVersion` (`DPDP-2027-v1.0`). CSV/kiosk rows missing consent are skipped. | `POST /api/leads/import-csv`; `verify:sprint1` |
| **Rule 6 — Security & Logs** | AES-256-GCM, Two-Key staff/device lock, 8s kill-switch, clipboard overwrite & SHA-256 chain (1-yr retention design). | `POST /api/governance/audit/verify`; `verify:v3c` |
| **Rule 7 — 72h Breach Notice** | 1-click DPBI preliminary report (`DPBI-72H-YYYYMMDD-XXXXXX`) with +72h deadline, flagged actors & chain status. | `POST /api/governance/dpdp/breach-report`; `verify:sprint4` |
| **Rule 8 — Right to Erasure** | Atomic wipe: `phoneEncrypted="ERASED_DPDP_RULE_8"`, `[ERASED]` masks, purged transcripts & `AiCache` delete; funnel kept. | `POST /api/governance/dpdp/erase/[leadId]`; `verify:sprint4` |
| **Rule 10 — `<18` Minors** | Remote outreach & remote `VIDEO`/`CALL` scheduling auto-locked until Guardian Consent; behavioral AI profiling disabled. | `gateway.ts` • `meetings` • `ai.ts`; `verify:sprint3a` |
| **Zero-PII AI Co-Pilot** | `gemini-3.5-flash-lite` (8s timeout, Postgres `AiCache`, deterministic fallback) receives only `[STUDENT]`/`[GUARDIAN]` text. | `piiStrippedProof`; `verify:sprint4` • `verify:live` |

---

*Verified end-to-end across **8 automated verification suites** (`verify:sprint1`, `verify:sprint2`, `verify:sprint3a`, `verify:sprint4`, `verify:upgrade-a`, `verify:v3a`, `verify:v3c`, `verify:live`). Print-ready single-A4 Portrait PDF layout: [`docs/SECURITY_NOTE.html`](SECURITY_NOTE.html).*
