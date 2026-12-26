# VaultEdu CRM v2.1 — Exact-Rupee Cost-per-User Sheet

*Pre-GST December 2026 India rate cards • Direct-to-provider APIs • Zero per-seat SaaS license • Zero CPaaS/BSP markup*  
*Exact mathematical parity with [`src/components/UnitEconomicsSimulator.tsx`](../src/components/UnitEconomicsSimulator.tsx) and live `/economics` simulator • Excel/Google Sheets workbook: [`docs/COST_PER_USER.csv`](COST_PER_USER.csv) • Single-A4 Landscape Print Sheet: [`docs/COST_PER_USER.html`](COST_PER_USER.html)*

---

## Executive Headline Summary

| Scale Profile | Fixed Infra / Mo | **Platform Only / Seat** | Variable / Seat | **All-In Loaded / Seat** | Total Org Bill / Mo | Legacy (`₹2,800/seat`) | **Annual Savings** | Reduction |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **50-Seat Private University Cell** | ₹6,195 | **₹123.90** *(₹124)* | ₹162.59 | **₹286.49** *(₹286)* | ₹14,324.59 *(₹14,325)* | ₹1,40,000/mo | **₹15.08 Lakhs/yr** | **89.8%** *(89.77%)* |
| **200-Seat EdTech Floor (Primary)** | ₹11,600 | **₹58.00** *(₹58)* | ₹164.32 | **₹222.32** *(₹222)* | ₹44,463.37 *(₹44,463)* | ₹5,60,000/mo | **₹61.86 Lakhs/yr** | **92.1%** *(92.06%)* |
| **500-Seat Multi-Campus Group** | ₹21,400 | **₹42.80** *(₹43)* | ₹164.66 | **₹207.46** *(₹207)* | ₹1,03,730.93 *(₹1,03,731)* | ₹14,00,000/mo | **₹1.56 Cr/yr** | **92.6%** *(92.59%)* |

---

## Full Line-Item Cost Breakdown (All 3 Scale Presets, Pre-GST INR)

Default monthly workload per counsellor seat: **250 outbound voice mins**, **180 WhatsApp messages** (`83%` Utility/Service with first `1,000/mo` org-wide free deducted; `17%` Marketing), **50 DLT SMS**, **200 AWS SES emails**, and **150 cached Gemini Flash-Lite AI micro-assists**.

| Section | Line Item | Verified India Rate / Basis (Dec 2026 ex-GST) | 50-Seat Org / Mo | 50-Seat / Seat | 200-Seat Org / Mo | 200-Seat / Seat | 500-Seat Org / Mo | 500-Seat / Seat |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **A — Fixed** | **Fixed Sovereign Infra Bundle** | Mumbai VPS + WireGuard VPN/TURN + backups + DLT + SSL (`ap-south-1`)* | ₹6,195.00 | ₹123.90 | ₹11,600.00 | ₹58.00 | ₹21,400.00 | ₹42.80 |
| **A — Fixed** | Per-Seat CRM SaaS License | Sovereign self-hosted — zero seat fee | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 |
| **A — Sub** | **PLATFORM COST / SEAT / MO** | Fixed infra ÷ counsellor seats | **₹6,195.00** | **₹123.90** | **₹11,600.00** | **₹58.00** | **₹21,400.00** | **₹42.80** |
| **B — Var** | Voice Calls (Plivo Direct SIP) | 250 min/seat × ₹0.38/min | ₹4,750.00 | ₹95.00 | ₹19,000.00 | ₹95.00 | ₹47,500.00 | ₹95.00 |
| **B — Var** | Domestic DID Rental (Plivo) | ₹200/mo per 50 seats (`1 / 4 / 10` DIDs) | ₹200.00 | ₹4.00 | ₹800.00 | ₹4.00 | ₹2,000.00 | ₹4.00 |
| **B — Var** | WhatsApp API (Meta India Oct-2026) | 83% Util/Svc @ ₹0.115 (1,000 free/mo) + 17% Mktg @ ₹0.8631; **₹0 BSP** | ₹2,064.59 | ₹41.29 | ₹8,603.37 | ₹43.02 | ₹21,680.93 | ₹43.36 |
| **B — Var** | DLT Transactional / Service SMS | 50 segments/seat × ₹0.17/SMS | ₹425.00 | ₹8.50 | ₹1,700.00 | ₹8.50 | ₹4,250.00 | ₹8.50 |
| **B — Var** | Transactional Email (AWS SES) | 200 emails/seat × ₹0.009/email (Mumbai) | ₹90.00 | ₹1.80 | ₹360.00 | ₹1.80 | ₹900.00 | ₹1.80 |
| **B — Var** | Web Chat, WebRTC Video & Kiosk | Self-hosted TURN/STUN bundled in Sec A | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 |
| **B — Var** | Gemini 3.5 Flash-Lite AI | 150 assists/seat × ₹0.08 (Postgres `AiCache`) | ₹600.00 | ₹12.00 | ₹2,400.00 | ₹12.00 | ₹6,000.00 | ₹12.00 |
| **B — Sub** | **VARIABLE CONSUMPTION / SEAT / MO** | Direct carrier, Meta, SES & AI APIs | **₹8,129.59** | **₹162.59** | **₹32,863.37** | **₹164.32** | **₹82,330.93** | **₹164.66** |
| **C — Total** | **All-In Loaded Cost / Mo** | **Section A + Section B** | **₹14,324.59** | **₹286.49** | **₹44,463.37** | **₹222.32** | **₹1,03,730.93** | **₹207.46** |
| **C — Bench** | Legacy CRM + CPaaS + BSP Stack | ₹2,800/seat/mo Indian EdTech benchmark | ₹1,40,000.00 | ₹2,800.00 | ₹5,60,000.00 | ₹2,800.00 | ₹14,00,000.00 | ₹2,800.00 |
| **C — Save** | **Monthly Savings vs. Legacy** | Benchmark minus VaultEdu All-In | **₹1,25,675.41** | **₹2,513.51** | **₹5,15,536.63** | **₹2,577.68** | **₹12,96,269.07** | **₹2,592.54** |
| **C — Save** | **Annual Savings vs. Legacy** | Monthly savings × 12 | **₹15,08,104.88** | **₹30,162.10** | **₹61,86,439.54** | **₹30,932.20** | **₹1,55,55,228.84** | **₹31,110.46** |

*\*Infra tier specs matching `UnitEconomicsSimulator.tsx`: **50-seat** (`≤60`): 4 vCPU / 8 GB Mumbai VPS + 2 GB VPN/TURN + backups + DLT + SSL (`₹6,195/mo`); **200-seat** (`≤250`): 4 vCPU / 16 GB Mumbai VPS + 4 GB VPN/TURN + backups + DLT + SSL (`₹11,600/mo`); **500-seat** (`>250`): 8 vCPU / 32 GB Mumbai VPS + dedicated TURN/VPN + backups + DLT + SSL (`₹21,400/mo`).*

---

## WhatsApp Direct INR Rate Math Verification (Exact Formula)

Per `UnitEconomicsSimulator.tsx`:
- `totalWaUtilityService = seats × 180 × 0.83` → **50:** `7,470` | **200:** `29,880` | **500:** `74,700`
- `billableWaUtilityService = max(0, totalWaUtilityService - 1000)` → **50:** `6,470` | **200:** `28,880` | **500:** `73,700`
- `totalWaMarketing = seats × 180 × 0.17` → **50:** `1,530` | **200:** `6,120` | **500:** `15,300`
- `totalWaMonthly = billableWaUtilityService × ₹0.115 + totalWaMarketing × ₹0.8631`:
  - **50 seats:** `(6,470 × 0.115) + (1,530 × 0.8631)` = `₹744.05 + ₹1,320.543` = **`₹2,064.59`** (`₹41.29/seat`)
  - **200 seats:** `(28,880 × 0.115) + (6,120 × 0.8631)` = `₹3,321.20 + ₹5,282.172` = **`₹8,603.37`** (`₹43.02/seat`)
  - **500 seats:** `(73,700 × 0.115) + (15,300 × 0.8631)` = `₹8,475.50 + ₹13,205.43` = **`₹21,680.93`** (`₹43.36/seat`)

---

## Why VaultEdu Beats Legacy Indian EdTech Stacks by 90–93%

1. **Zero Per-Seat SaaS Tax:** Legacy admissions CRMs bundle ₹1,200–₹1,800/seat/mo software rent plus telephony add-ons. VaultEdu runs on sovereign fixed compute that drops from ₹123.90/seat (50) to **₹58.00/seat (200)** and **₹42.80/seat (500)**.
2. **Direct Meta & Carrier Connections (₹0 BSP Markup):** Eliminates 15–40% WhatsApp BSP markups and inflated per-minute cloud telephony bundles via direct Meta Oct-2026 INR billing and Plivo India SIP trunks.
3. **Free Owned Channels:** Native Web Chat Widget, Campus Walk-In Kiosk, and ephemeral self-hosted WebRTC Video Counselling carry **₹0/min** incremental cost.
4. **Surgical Cached AI:** Tokenized PII-stripped briefs hit PostgreSQL `AiCache` on repeat views, keeping `gemini-3.5-flash-lite` spend at just **₹12.00/seat/month**.

> **Hackathon Build Note:** The live submission demo at `https://vaultedu-crm.vercel.app` runs at **₹0 out-of-pocket** (Vercel Hobby + Supabase Mumbai Free Tier + Gemini Free Tier + Jitsi Meet + unified gateway simulator), while the tables above audit exact Indian production rates ex-GST.
