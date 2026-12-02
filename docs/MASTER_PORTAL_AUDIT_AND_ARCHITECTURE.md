# Telecom Enterprise B2B Self-Care Portal — Master Code Audit, Data Mapping & Now Assist Technical Architecture

**Target Instance:** `https://tataamericaintlcorpdemo3.service-now.com` (configured in [`src/config/servicenow.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/servicenow.config.ts))  
**Primary Workspace:** `C:\Code\vscodeworkspace\telecom-selfcare-portal-v2` (synced with `C:\Code\vscodeworkspace\proactive-selfservice-portal`)  
**Default Seed Account Reference:** `Tata B2B Enterprise Services` (`customer_account.sys_id = 66c0d2e02bc4935016f8f0aef291bf09`)

---

## Executive Summary & Answer on `sn_install_base_sold_product` Storage

### 1. Storage Design — Zero Custom Columns (`u_*`) + Central Config Catalog Pattern
- **Strict Design Policy:** **No custom (`u_*`) columns were added** to any ServiceNow table. All database entities and commercial attributes use **strictly out-of-box (OOB) columns**:
  - `cmn_location` (`name`, `city`, `country`, `company`, `correlation_id`, `sn_tmt_core_external_id`)
  - `sn_install_base_sold_product` (`number`, `name`, `state`, `account`, `product`, `prd_offering`, `quantity`, `product_location` Reference → `cmn_location`, `monthly_recurring_price`, `annual_recurring_price`)
  - `sn_ind_tmt_orm_order` + `sn_ind_tmt_orm_order_line_item` (`order`, `account`, `short_description`, `action`, `quantity`, `monthly_recurring_price`, `mrc`, `location`, `committed_due_date`, `state`, `status`) + `sn_ind_tmt_orm_order_task` (`customer_order`, `order_line_item`, `short_description`, `milestone`, `location`, `state`)
  - `sn_customerservice_case` (`number`, `short_description`, `description`, `priority`, `state`, `category`, `account`, `contact`, `opened_by`, `sold_product`, `cmdb_ci`)
  - Multi-user account resolution across both `customer_contact` (`account`) and `sys_user` (`company`), enabling any active Tata B2B user (`goutam.hazra`, `anish.kutti`, or future contacts) to share the same account estate and act under their own identity.
- **Central Config Precedence Model ([`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts)):**
  - Any technical specification or default without a populated OOB column (e.g., demarcation ONT/CPE model, optical dBm range, SIP signaling/codecs, IP block, synthetic telemetry baseline, and fallback order milestone names when 0 `sn_ind_tmt_orm_order_task` rows exist) lives in **one single config file** (`DOMAIN_CATALOG_CONFIG`, `SLA_TARGET_CATALOG`, `ACCOUNT_TEAM_DEFAULTS`, `ORDER_DEFAULT_MILESTONES`).
  - **Override Rule:** Populated live ServiceNow DB values (`monthly_recurring_price`, `product_location`, child line items, child order tasks) **always override** config defaults.
- **Admin Seed Script (`sys.scripts.do`):** Because REST ACLs restrict non-admin writes to `cmn_location`, `sn_install_base_sold_product.product_location`, and `sn_ind_tmt_orm_order_line_item`, an idempotent OOB seed script is provided at [`docs/scripts/seed_phase1_servicenow_data.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/docs/scripts/seed_phase1_servicenow_data.js) for one-time execution in ServiceNow `Scripts - Background` (`admin`).

---

## Part 1 — Exhaustive Code Audit & Issue Register

### A. Disconnected, Fixed & Remaining Data Sources

| Status | Area | Finding, Fix Status & Evidence | Affected Files / Endpoints |
| :--- | :--- | :--- | :--- |
| **FIXED (Backend & App Live)** | **SLA Report Endpoint** | Previously returned hardcoded static JSON. **Updated:** `Get SLA Report` (`b1e775ac2bc8535016f8f0aef291bfe7`) now computes `incidents_p1`, `incidents_p2`, live `sla_compliance_pct` from `task_sla`, `overall_availability_pct`, and top 5 `sn_install_base_sold_product` rows scoped dynamically to the caller's `account`. `fetchSla()` passes `?user_name=`. | [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts), ServiceNow `Get SLA Report` (`b1e775ac2bc8535016f8f0aef291bfe7`) |
| **FIXED (Backend & App Live)** | **Notifications** | Previously returned static JSON (`CS0001255` / `Otto AI`) and frontend read static `initialNotifications` (`CSM001245`). **Updated:** `Get Notifications` (`71eb35282b4c535016f8f0aef291bf29`) now queries live recent `sn_customerservice_case` + `sn_ind_tmt_orm_order` records for the user's `account`, and [`App.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/App.tsx) fetches live notifications via `fetchNotifications()` during boot/sync. | [`App.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/App.tsx), [`servicenow.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/servicenow.config.ts), [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts), ServiceNow `Get Notifications` |
| **PARTIALLY FIXED (ACV / Sites Live)** | **Account Profile & Team** | `Get Account` (`26733cc92b80db1016f8f0aef291bff7`) fetches live `customer_account`, `sn_install_base_sold_product`, `sn_ind_tmt_orm_order`, and open `sn_customerservice_case` counts. **Updated:** Now computes `health_score`, `sites_count` (distinct `product_location`), and `acv` (summing `annual_recurring_price` / `monthly_recurring_price`, falling back to domain-based derivation only when table prices are `$0.00`). `tier` (`Tier-1 Platinum`) remains account metadata default. | ServiceNow `Get Account` (`26733cc92b80db1016f8f0aef291bff7`), [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts) |
| **REMAINS POC / SIMULATED** | **Billing Ledger, Mandates & Payments** | 1) [`BillingPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/BillingPage.tsx) **now dynamically pulls** the billed account name (`portalData.account`), live service domain counts (`portalData.serviceMetrics`), and Contracted Telecom Asset line items (`portalData.servicesList`) in Modal 1, and removes the duplicate `+` on Add Payment Mandate.<br>2) **Remaining POC scope:** `BillingPage.tsx` still reads `initialInvoiceLedger` (`INV-2026-003` £8,420.50), `paymentMethods` (Barclays / Amex / SEPA), `VAT: GB 892 1400 92`, `CONT-00283`, and simulated Pay Early / Mandate toasts (ServiceNow TSM has no live AR/payment gateway sub-ledger). Backend `Get Invoices` (`8da7b1a42bc8535016f8f0aef291bf16`) remains disconnected and static. | [`BillingPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/BillingPage.tsx), [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts#L520-L566), ServiceNow `Get Invoices` |
| **JUSTIFIABLE POC DESIGN** | **Synthesized Service Telemetry & Order Stages** | Because `sn_install_base_sold_product` lacks NMS probe columns, [`servicenow_services_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_services_tsm_operation.js) derives `latency` (`48ms` P1/P2 vs `14ms`), `packetLoss` (`14.8%` / `1.4%` / `0.0%`), `availability`, `bandwidth`, and `demarcation` dynamically from real active P1/P2 incident state; [`MyServicesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/MyServicesPage.tsx) generates `simNumber`, `phoneNumber`, `staticIpPool`, and `monthlyCost`; `Get Orders` synthesizes 5 delivery stages from `sn_ind_tmt_orm_order.status`. | [`servicenow_services_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_services_tsm_operation.js), [`MyServicesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/MyServicesPage.tsx), [`OrdersPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OrdersPage.tsx) |

### B. Security, Scope, Mutation & POC Gaps

| Status | Area | Finding, Fix Status & Evidence | Affected Files / Endpoints |
| :--- | :--- | :--- | :--- |
| **FIXED** | **Work-Notes Exposure Risk in `/cases`** | [`servicenow_cases_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_cases_tsm_operation.js#L230-L234) and ServiceNow `cases` (`4cc9980f2bb7075416f8f0aef291bf51`) **now filter `jfGr.addQuery('element', 'comments');`**, matching Now Assist's `getCaseDetails` so internal `work_notes` cannot leak to the customer timeline. | [`servicenow_cases_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_cases_tsm_operation.js) |
| **FIXED** | **Un-scoped Single Case Query (`?case_number=`)** | [`servicenow_cases_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_cases_tsm_operation.js#L28-L35) and ServiceNow `cases` **now enforce `account = accountSysId`** (or `contact = userSysId`) even when `case_number` is requested explicitly. | [`servicenow_cases_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_cases_tsm_operation.js) |
| **FIXED** | **Hardcoded Personnel in `Confirm Resolution`** | `Confirm Resolution` (`ca5d11922bfbcf50c4d0f7d54391bf74`) previously wrote hardcoded `'Ankur Sarkar'` / `'Goutam Hazra'` into `work_notes`. **Updated:** Now resolves dynamic `caseGr.contact` and `caseGr.assigned_to` / `assignment_group`. | ServiceNow `Confirm Resolution` (`ca5d11922bfbcf50c4d0f7d54391bf74`) |
| **REMAINS POC CONFIG** | **Login Backdoor & Auto-Unlock** | Backend `Login` (`9eeb591a2bbbcf50c4d0f7d54391bf2f`) unlocks `sys_user` (`locked_out = false`) and accepts demo passwords `'Welcome@12345'` / `'Ucpl@2009'` alongside `global.B2BAuthHelper.authenticate` for POC demo convenience (replace with OAuth/OIDC before production). | ServiceNow `Login` (`9eeb591a2bbbcf50c4d0f7d54391bf2f`) |
| **FIXED** | **GET-Time DB Writes, Single-User Fallbacks & Hardcodes** | Removed `gr.update()` writes on `GET` from `cases` and `Get Orders`; removed `'goutam.hazra'` / `'Tata B2B Enterprise Services'` fail-open fallbacks across all 9 Scripted REST operations (now resolves both `sys_user.company` and `customer_contact.account` and fails closed with `403`/empty when unlinked). Consolidated domain hardware/IP/telemetry/milestone defaults in [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts). | `servicenow_*.js`, [`telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts), [`MyServicesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/MyServicesPage.tsx), [`CreateCasePage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/CreateCasePage.tsx) |
| **REMAINS POC DESIGN** | **Client-Side Feature Toggles** | Now Assist's 7 feature switches (`sn_feature_*`) persist in `localStorage` via [`ProfilePreferencesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ProfilePreferencesPage.tsx#L13-L68) and are enforced server-side in [`servicenow_nlq_chat_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_nlq_chat_operation.js) on every `nlq-chat` turn. | [`ProfilePreferencesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ProfilePreferencesPage.tsx), [`servicenow_nlq_chat_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_nlq_chat_operation.js) |

### C. UI Defects & TypeScript Compilation Status — ALL FIXED

1. **Duplicate `+` Symbol in Billing UI (FIXED):** Removed redundant `+` prefix inside `<span>Add Payment Mandate</span>` at [`BillingPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/BillingPage.tsx#L168-L169).
2. **TypeScript Compiler (`npx tsc --noEmit` now exits `0` with 0 errors):** Fixed all 7 pre-existing errors across [`TopHeaderBar.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/TopHeaderBar.tsx#L99), [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts#L1837), `B2CTelecomAssistant.tsx`, `ServiceNowEngagementMessenger.tsx`, and `ServiceNowVirtualAgent.tsx`. Both primary and mirror Vite production builds pass cleanly (`vite build` exit `0`).

---

## Part 2 — Master Page-by-Page Architecture & Column Mapping

### Page 1: Home Page — [`OverviewDashboard.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OverviewDashboard.tsx)

#### 1.1 ServiceNow Tables & Endpoints Consumed
Populated on boot and sync by `App.tsx` (`handleSyncBackend`) calling 8 REST operations in parallel via [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts):
1. `/api/taair/b2b_auth_api/cases` → `sn_customerservice_case`, `task_sla`, `sys_attachment`, `sn_install_base_sold_product`, `cmdb_ci_service`, `sys_journal_field` (`element='comments'`)
2. `/api/taair/b2b_auth_api/services` → `sn_install_base_sold_product`, `sn_customerservice_case`
3. `/api/taair/b2b_auth_api/account` → `customer_account`, `customer_contact`, `sn_install_base_sold_product`, `sn_ind_tmt_orm_order`, `sn_customerservice_case`
4. `/api/taair/b2b_auth_api/orders` → `sn_ind_tmt_orm_order`
5. `/api/taair/b2b_auth_api/outages` → `sn_customerservice_case` (`active=true^priorityIN1,2`), `cmdb_ci_service`
6. `/api/taair/b2b_auth_api/sla` → Live `sn_customerservice_case` + `task_sla` + `sn_install_base_sold_product` metrics scoped to caller's account
7. `/api/taair/b2b_auth_api/notifications` → Live recent `sn_customerservice_case` updates + `sn_ind_tmt_orm_order` milestones (header Notification Bell)
8. Local fallback fixtures in `portalTypes.ts` (`initialNotifications`) used only prior to initial backend sync completion.

#### 1.2 UI Text → ServiceNow Table / Column / Source Mapping

| UI Section & Visible Text | Data Source | Exact ServiceNow Table & Column (or Derivation) |
| :--- | :--- | :--- |
| **Top Critical Alert Banner** | | |
| Service Name (e.g., `Bangalore SD-WAN Edge Trunk 01`) | Live DB (with circuit match) | `sn_customerservice_case.sold_product.name` (matched against `portalData.servicesList`) |
| Circuit ID Pill (e.g., `CKT-BLR-SD-01`) | Live DB / Derived | `sn_customerservice_case.sold_product.number` / `cmdb_ci_service` match (`serviceId`) |
| Priority Pill (`P1 · Critical Incident`) | Derived from DB | Mapped from `sn_customerservice_case.priority` (`1` = P1; **Top banner filters P1-only via `p1Alerts`**) |
| Site Location Pill | Live DB / Fallback | `sn_install_base_sold_product.product_location` (fallback mapped from site) |
| Case Number (`Assurance Case: CS0001281`) | Live DB | `sn_customerservice_case.number` |
| Opened Timestamp | Live DB (formatted) | `sn_customerservice_case.sys_created_on` |
| Assigned Queue (`Queue: Duty Lead NOC Desk`) | Live DB (or fallback) | `sn_customerservice_case.assignment_group.getDisplayValue()` (fallback `'Duty Lead NOC Desk'`) |
| Short Description (`CKT-BLR-SD-01: ...`) | Live DB | `sn_customerservice_case.short_description` |
| `View All Cases (N)` button count | Live DB count | `activeCasesList.length` (`sn_customerservice_case` where `active=true` for account) |
| **KPI Row & Estate Health** | | |
| Open Cases / Active Incidents | Live DB | Count of active `sn_customerservice_case` records (`activeCasesList`) |
| In-Flight Orders | Live DB | Count of `sn_ind_tmt_orm_order` records |
| SLA Availability / Compliance | Live Backend Query | `Get SLA Report` (`overall_availability_pct` + `sla_compliance_pct` calculated from `sn_customerservice_case` + `task_sla`) |
| **Active Incident & Circuit Diagnostics Card** | | |
| Impacted Circuits Selector Pills (up to 5) | Live DB (1 per circuit) | `activeAlerts` = up to **5** impacted circuits (`P1` / `P2` active `sn_customerservice_case` prioritized highest severity first) |
| Header Severity Pill (`P1/P2 CRITICAL INCIDENT`), Category | Live + Derived | `sn_customerservice_case.priority` + category (`Core WAN & Circuits`, `Fiber Broadband`, `Voice & SIP Trunks`, `Mobile Fleet & SIMs`) |
| Left Col: Demarcation CPE, Service Category, Location | Live + Derived | Location resolved from `sn_install_base_sold_product.product_location` (with site-code inference); CPE/Category derived |
| Left Col: 30d Availability (`92.1%`, `99.98%`) | Derived from Case Priority | `92.1%` if degraded/critical active case, `99.98%` otherwise |
| Center Col: Packet Loss (`14.8%`, `1.4%`, `0.0%`), Latency (`48ms`, `14ms`) | Derived from Case Priority | Computed in `/services` script based on linked active case priority |
| Center Col: Service State (`Critical`, `Degraded`, `Operational`) | Derived from Case Priority | Mapped in `/services` and `OverviewDashboard.tsx` from `sn_customerservice_case.priority` |
| Right Col: Engineering Dispatch Stream | Live (`activities`, deduplicated) | Reads deduplicated `sys_journal_field` (`element='comments'`) & synthetic init/NOC dispatch from `/cases` (`dynamicUpdates`) |
| Footer (`Assurance Feed: Managed NOC & Optical Telemetry` & Queue/Severity) | Clean Display | Customer-facing telemetry label + `sn_customerservice_case.assignment_group` & `priority` (no backend tool names exposed) |
| **Bottom Estate Portfolio (`Core WAN`, `Fiber Broadband`, `Voice & SIP`, `Mobile Fleet`)** | Live DB (1:1 w/ Services Hub) | Partitioned cleanly by `sn_install_base_sold_product` domain (`portalData.servicesList` & `serviceMetrics`) |
| **Right Rail: Context Intelligence / Quick Links / Account Team** | Live + Derived | Matched outage (`Get Proactive Outages`), SLA margins (`Get SLA Report`), ACV & `sites_count` (`Get Account`) |

#### 1.3 Key Code Logic ([`OverviewDashboard.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OverviewDashboard.tsx))
- **Priority Separation (`activeAlerts` vs `p1Alerts`):**
  - **Diagnostics Panel (`activeAlerts`)** selects up to **5** active cases where priority is `P1` or `P2`, powering the `Impacted Circuits:` switcher pills.
  - **Top Alert Banner (`p1Alerts` / `bannerAlert`)** strictly filters **P1-only** cases so minor P2/P3 tickets do not command full-width red banner attention when no P1 outage exists (or renders the highest-priority P1 banner when active).
- **Spotlight Binding (`currentSpotlightService`):** Resolves the selected impacted case's `serviceId` / `service` against `portalData.servicesList`, binding the 3-column Demarcation/Telemetry/Dispatch panel dynamically to the chosen circuit pill.

---

### Page 2: Services Hub — [`MyServicesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/MyServicesPage.tsx)

#### 2.1 ServiceNow Tables, Config & Endpoints Consumed
- `/api/taair/b2b_auth_api/services` ([`servicenow_services_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_services_tsm_operation.js)): Queries **`sn_install_base_sold_product`** (`account=<sys_id>`), **`cmn_location`**, **`sn_customerservice_case`** (`active=true` joined by `sold_product` & circuit ID), **`customer_account`**, **`customer_contact`**, **`sys_user`**, and returns live **`sites[]`** alongside **`services[]`**.
- **Central Catalog Precedence ([`telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts)):** DB OOB values (`monthly_recurring_price`, `annual_recurring_price`, `product_location`) always override `DOMAIN_CATALOG_CONFIG` defaults whenever populated.
- **Persistent Mobile Lifecycle Requests:** Suspending/reactivating a SIM or modifying a mobile plan in `ManageLineModal` updates UI optimistically AND logs a persistent MACD support case via `serviceNowRestService.createSupportCase(...)` in `sn_customerservice_case`.

#### 2.2 UI Text → ServiceNow Table / Column / Config Mapping

| Domain Tab & UI Column / Element | Data Source | Exact ServiceNow Table & Column (or Catalog Config) |
| :--- | :--- | :--- |
| **Global Controls & Tab Badges** | | |
| Tab Counts (`Core WAN`, `Fiber Broadband`, `Voice & SIP Trunks`, `Mobile Fleet & SIMs`) | Live DB (`serviceMetrics`) | Computed from live `sn_install_base_sold_product` domain counts or site-filtered pool |
| Site Filter (`sitesOptions`) | Live DB (`portalData.sites`) | Derived dynamically from `/services` `sites[]` (`cmn_location` / `product_location`) — zero hardcoded `SITES_CONFIG` |
| **Tab 1: Core WAN & Circuits Table** | | |
| `Circuit ID`, `Service Name`, `Category`, `Location` | Live DB | `sn_install_base_sold_product.number`, `.name`, `product_location` → `cmn_location` (fixed `MPLS Trunk` classification vs `voice trunk`) |
| `Bandwidth`, `SLA & Telemetry` (`availability`, `latency`, `packetLoss`) | DB + Config | Parsed/defaulted via `resolveServiceCatalogAttributes` (`telecomCatalog.config.ts`), conditioned on live active case severity |
| `Status` & `Active Case` link | Live DB | `sn_customerservice_case.number` matched via `sold_product` or circuit ID (`Critical` P1, `Degraded` P2–P4, else `Operational`) |
| **Tab 2: Fiber Broadband Table** | | |
| Banner `Optical Availability` | Dynamic + Config | Calculated from live `fiberSitePool` operational rate + `DOMAIN_CATALOG_CONFIG['Fiber Broadband'].slaAvailabilityPct` |
| `Circuit ID`, `Dedicated Fiber Service`, `Premises Location` | Live DB | `sn_install_base_sold_product.number`, `.name`, `.product_location` |
| `Throughput`, `Demarcation ONT`, `Optical Margin`, `Static IP Pool` | DB + Config | DB override or `DOMAIN_CATALOG_CONFIG['Fiber Broadband'].fiberDefaults` |
| **Tab 3: Voice & SIP Trunks Table** | | |
| Banner `Total Concurrent Channels` | Dynamic Sum | Sum of `voiceSitePool.reduce((sum, v) => sum + v.channels, 0)` |
| `Trunk ID`, `Trunk Group Name`, `Location`, `Channels` | Live DB + Config | `sn_install_base_sold_product.number` (`SIP-*`), `.name`, `product_location`; channels extracted via `resolveServiceCatalogAttributes` |
| `Signaling / Media`, `HD Codecs`, `SLA Availability` | Catalog Config | `DOMAIN_CATALOG_CONFIG['Voice & SIP Trunks'].voiceDefaults` |
| **Tab 4: Mobile Fleet & SIMs Table** | | |
| KPI Banner (`Corporate Mobile Fleet`, `Monthly Fleet MRR $`) | Dynamic Sum | Site count from `sitesOptions.length - 1`; USD MRR summed from `monthly_recurring_price` / catalog `$55` fallback |
| `Plan Tier`, `Device Profile`, `Location`, `Monthly Cost`, `Status` | Live DB + Config | `sn_install_base_sold_product.name`, `product_location`, `monthly_recurring_price`; device/APN/cap from `telecomCatalog.config.ts` |

#### 2.3 Key Code Logic
- **Domain Partitioning:** `portalData.servicesList` partitions cleanly across 4 domain pools (`wanCircuits`, `fiberList`, `voiceTrunks`, `liveMobileSubscriptions`).
- **Zero-Result Safety:** Site filtering (`selectedSite`) updates tab counts and renders empty state with `Reset Filters` when 0 rows match.

---

### Page 3: Orders — [`OrdersPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OrdersPage.tsx)

#### 3.1 ServiceNow Tables & Endpoints Consumed
- `/api/taair/b2b_auth_api/orders` ([`servicenow_orders_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_orders_operation.js), `5444b1a02b88535016f8f0aef291bfbf`):
  - Queries **`sn_ind_tmt_orm_order`** (`account`), child **`sn_ind_tmt_orm_order_line_item`** (`order = ordId`), child **`sn_ind_tmt_orm_order_task`** (`customer_order = ordId`), **`sys_user`**, and **`customer_contact`** (read-only `GET`, zero DB writes).

#### 3.2 UI Text → ServiceNow Table / Column / Config Mapping

| UI Text / Element | Data Source | Exact ServiceNow Table & Column / Config |
| :--- | :--- | :--- |
| Order ID (`ORD-2026-9921`), Title, Order Type, Status | Live DB | `sn_ind_tmt_orm_order.number`, `.short_description`, `.order_type`, `.status`/`.state` |
| Order Date & Target Delivery | Live DB | `sn_ind_tmt_orm_order.order_date`, `sn_ind_tmt_orm_order_line_item.committed_due_date` |
| Monthly Recurring Cost (`MRC`) | Live DB | `sn_ind_tmt_orm_order.mrc` / sum of `sn_ind_tmt_orm_order_line_item.mrc` (`OrdersPage.tsx` renders `$X/mo` when non-zero) |
| Delivery Site Location & Code | Live DB | `sn_ind_tmt_orm_order_line_item.location` (`cmn_location`) or description site match |
| Package Line Items (`items[]`) | Live DB (or header fallback) | `sn_ind_tmt_orm_order_line_item` (`short_description`, `quantity`, `action`, `status`) |
| Milestones Stepper (`stages[]`) & `progress_pct` | Live DB + Config fallback | Built from real `sn_ind_tmt_orm_order_task` rows; falls back to `ORDER_DEFAULT_MILESTONES` (`telecomCatalog.config.ts`) only when 0 task rows exist |

#### 3.3 Key Code Logic
- [`OrdersPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OrdersPage.tsx) invokes `serviceNowRestService.fetchOrders()`, supports status filters (`All`, `In Progress`, `Pending Acceptance`, `Completed`), and renders child `items`, `stages`, and `monthlyRecurringCost`.

---

### Page 4: Support Center — List Cases, Create Case & Case Detail

Covers [`ActiveCasesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCasesPage.tsx), [`CreateCasePage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/CreateCasePage.tsx), and [`ActiveCaseDetailPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCaseDetailPage.tsx).

#### 4.1 ServiceNow Tables & Endpoints Consumed
1. `/api/taair/b2b_auth_api/cases` ([`servicenow_cases_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_cases_tsm_operation.js)):
   - **`sn_customerservice_case`** (case records)
   - **`task_sla`** (live SLA breach time, percentage, schedule)
   - **`sys_attachment`** (file metadata + download links)
   - **`sn_install_base_sold_product`** / **`cmdb_ci_service`** (affected product/CI resolution)
   - **`sys_journal_field`** (timeline entries; `GET` + `POST` comment updates)
   - **`sys_user`**, **`customer_contact`** (caller resolution)
2. `/api/taair/b2b_auth_api/create_case` ([`servicenow_create_case_tsm.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_create_case_tsm.js)): Inserts into **`sn_customerservice_case`**, links `account`, `contact`, `sold_product`, `cmdb_ci`.
3. `/api/taair/b2b_auth_api/confirm_restoration` (`ca5d11922bfbcf50c4d0f7d54391bf74`): Updates **`sn_customerservice_case.state = '6'`** (Resolved) and appends `work_notes`.
4. Out-of-Box Attachment Upload (`uploadCaseAttachment` in `servicenowApi.ts`): `/api/now/attachment/file` writing to **`sys_attachment`** (`table_name = 'sn_customerservice_case'`).

#### 4.2 UI Text → ServiceNow Table / Column / Source Mapping

**A. List Cases ([`ActiveCasesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCasesPage.tsx))**

| UI Element / Column | Data Source | Exact ServiceNow Table & Column |
| :--- | :--- | :--- |
| Tab `Active Cases` / `Closed Cases` | Live DB (`fetchActiveCases(10)`, `fetchClosedCases(10)`) | `sn_customerservice_case` (`active=true` vs `active=false`), ordered descending, limit **10** |
| Stage Filter Pills (`All`, `Investigating`, `Dispatched`, `Awaiting Customer`, `Resolved`) | Live DB (`state` mapped to portal stage) | `sn_customerservice_case.state` (`1` New, `10` Open, `18` Awaiting Info, `6` Resolved, `3` Closed) |
| Case Number (`CS0001281`) | Live DB | `sn_customerservice_case.number` |
| Service / Circuit Affected | Live DB | `sn_customerservice_case.sold_product.name` (or fallback from `short_description`) |
| Issue Summary / Short Description | Live DB | `sn_customerservice_case.short_description` |
| Priority (`P1`–`P4`) | Live DB | `sn_customerservice_case.priority` (`1=P1`, `2=P2`, `3=P3`, `4=P4`) |
| Status / Stage Badge | Derived from DB | `sn_customerservice_case.state` (display value + portal stage label) |
| Assignment Group (`Duty Lead NOC Desk`) | Live DB | `sn_customerservice_case.assignment_group.getDisplayValue()` |
| Opened / Updated Timestamp | Live DB | `sn_customerservice_case.sys_created_on` / `sys_updated_on` |
| SLA Target / Breach Countdown | Live DB (with fallback) | `task_sla.planned_end_time`, `task_sla.percentage`, `task_sla.stage` |
| `NOC & Escalation` Tab: Phone `+44 (0) 800 496 0123`, SLA Matrix cards | Hardcoded | Static JSX in `ActiveCasesPage.tsx` |

**B. Create Case ([`CreateCasePage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/CreateCasePage.tsx))**

| UI Field | Payload Property | Target ServiceNow Table & Column |
| :--- | :--- | :--- |
| Affected Service radio selection (`servicesList` + `GENERAL-ACCT`) | `soldProductSysId`, `serviceName` | `sn_customerservice_case.sold_product` (`sn_install_base_sold_product.sys_id`), `cmdb_ci` |
| Subject / Summary input | `subject` | `sn_customerservice_case.short_description` |
| Severity / Business Impact (`P1–P4` dropdown) | `priority` | `sn_customerservice_case.priority` (`1`–`4`), `impact`, `urgency` |
| Detailed Description textarea | `description` | `sn_customerservice_case.description` |
| File Attachment dropzone (`File[]`) | Multipart upload | `sys_attachment` (`table_name='sn_customerservice_case'`, `table_sys_id=<case_sys_id>`) |

**C. Case Detail ([`ActiveCaseDetailPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCaseDetailPage.tsx))**

| UI Card / Section | Data Source | Exact ServiceNow Table & Column |
| :--- | :--- | :--- |
| Header Case Number, Title, Priority, State | Live DB | `sn_customerservice_case.number`, `.short_description`, `.priority`, `.state` |
| **Attachments Card** | Live DB (`fetchCaseDetailsFromServiceNow`) | `sys_attachment` (`file_name`, `size_bytes`, `content_type`, `sys_created_on`) |
| **SLA Assurance Target Card** | Live DB (`task_sla`, fallback `"No active SLA attached"`) | `task_sla.sla.name`, `.stage`, `.percentage`, `.planned_end_time`, `.business_time_left` |
| **Activity & Engineering Timeline** | Live DB (`element = 'comments'` only) | `sys_journal_field` (`value`, `sys_created_by`, `sys_created_on`, `element`) |
| **Add Customer Comment** | Deterministic POST | `POST /api/taair/b2b_auth_api/create_case` (`action: 'add_comment'`) appending `sn_customerservice_case.comments` cleanly as logged-in user |
| **Confirm Restoration / Close Case Modal** | Live POST | Calls `Confirm Resolution` (`ca5d1192...`) → sets `sn_customerservice_case.state = '6'` |

#### 4.3 Key Code Logic
- **Real-Time Cross-Component Sync:** `ActiveCaseDetailPage.tsx` listens for global `window` event `b2c_cases_updated`. Whenever Now Assist creates, comments on, updates priority of, or resolves a case, `ServiceNowAutonomousNLQChat.tsx` dispatches `b2c_cases_updated` and invokes `fetchActiveCases(10, true)` (and `ActiveCaseDetailPage.tsx:165` similarly calls `fetchActiveCases(10, true)`), updating both Case List and Case Detail immediately without full page reload.
- **Attachments & SLA Enrichment:** Calling `fetchCaseDetailsFromServiceNow` hydrates the right-rail **Attachments** and **SLA Assurance Target** cards using live `sys_attachment` and `task_sla` records linked to `sn_customerservice_case.sys_id`, falling back to priority-based SLA targets only if no `task_sla` row has attached yet.

---

### Page 5: Billing — [`BillingPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/BillingPage.tsx)

#### 5.1 ServiceNow Tables & Endpoints Consumed
- **Hybrid Live Asset Binding + Simulated Ledger:** `BillingPage.tsx` dynamically binds the **billed customer account name**, **domain service counts** (`portalData.serviceMetrics` / `portalData.servicesList`), and **Contracted Telecom Asset Line Items** (Modal 1, up to 8 items) from live **`sn_install_base_sold_product`** and **`customer_account`** records loaded at portal sync.
- **Simulated Billing Ledger:** Invoice header totals (`INV-2026-003` £8,420.50 GBP), VAT ID, bank mandates, and Pay Early actions use client-side fixtures (`initialInvoiceLedger` in [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts#L520-L566) and `paymentMethods` state in `BillingPage.tsx`) because TSM does not expose an AR/payment gateway sub-ledger. (`Get Invoices` `8da7b1a42bc8535016f8f0aef291bf16` remains unused by the UI.)

#### 5.2 UI Text → Data Source Mapping

| UI Element | Source | Exact Origin in Code |
| :--- | :--- | :--- |
| Billed Account Name & MSA Subtitle | **Live DB** | `portalData.account` (`customer_account.name`) + static MSA `CONT-00283` |
| Domain Breakdown Badges (`Core WAN`, `Fiber`, `Mobile Fleet`) | **Live DB** | `portalData.serviceMetrics` / `portalData.servicesList` (`sn_install_base_sold_product`) |
| Modal 1 — Contracted Telecom Asset Line Items | **Live DB** | `portalData.servicesList` (`name`, `circuitId`/`id`, `category`, `location` from `sn_install_base_sold_product`) |
| Current Balance KPI (`£8,420.50` / `28 Nov 2026`), VAT ID | **Simulated / Hardcoded** | `initialInvoiceLedger` (`latestBill.amount`, `.dueDate`) & `VAT: GB 892 1400 92` in `BillingPage.tsx` |
| Invoice Ledger Rows (`INV-2026-003`, `INV-2026-002`, `INV-2026-001`) | **Hardcoded Client Array** | [`servicenowApi.ts#L520-L566`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts#L520-L566) (`initialInvoiceLedger`) |
| Saved Payment Methods (Barclays, Amex, SEPA) | **Hardcoded Client Array** | `paymentMethods` state in `BillingPage.tsx` |
| `Pay Early` & `Add Payment Mandate` actions | **Simulated UI State** | `setTimeout` toast / local state update (no REST call) |

---

### Page 6: Now Assist (Autonomous Virtual Agent) — Deep Frontend & Backend Architecture

**Frontend Components:**
- [`src/components/ServiceNowAutonomousNLQChat.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/ServiceNowAutonomousNLQChat.tsx)
- [`src/components/Pages/ProfilePreferencesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ProfilePreferencesPage.tsx) (Feature Toggle Governance UI)

**Backend Scripted REST Resource (`nlq-chat`):**
- **Endpoint:** `POST /api/sn_itsm_gen_ai/b2c_telecom_selfcare/nlq-chat` (`sys_ws_operation.sys_id = 0675d24d2ba8d790c4d0f7d54391bf71`)
- **Source File:** [`servicenow_nlq_chat_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_nlq_chat_operation.js) (1,301 lines)

#### 6.1 ServiceNow Tables Used by Now Assist Backend

| Table | Purpose in `nlq-chat` | Key Columns Read / Written |
| :--- | :--- | :--- |
| **`customer_contact`** | Resolve authenticated portal caller | `sys_id`, `email`, `user_name`, `account`, `name` |
| **`customer_account`** | Resolve enterprise tenant context | `sys_id`, `name` |
| **`interaction`** | Persistent session lifecycle (`IMSxxxxxxx`) | `sys_id`, `number`, `opened_for`, `account`, `type` (`chat`), `channel_metadata_table`, `channel_metadata_document`, `state` (`work_in_progress`, `closed_complete`), `short_description`, `work_notes`, `closed_at` |
| **`sn_install_base_sold_product`** | Customer service inventory (`loadLiveServices`) | `sys_id`, `number`, `name`, `state`, `account`, `product_location`, `product_specification`, `prd_offering` |
| **`sn_customerservice_case`** | Full case CRUD (list, detail, create, comment, priority, resolve/close) | `sys_id`, `number`, `short_description`, `description`, `priority`, `state`, `account`, `contact`, `sold_product`, `cmdb_ci`, `assignment_group`, `comments`, `work_notes`, `close_notes`, `resolution_code`, `active`, `sys_created_on` |
| **`task_sla`** | Attach real SLA target & breach time to case cards/answers | `task`, `sla`, `stage`, `percentage`, `planned_end_time`, `time_left`, `business_time_left` |
| **`sys_journal_field`** | Customer-safe comment history (`getCaseDetails` filters **`element = 'comments'`**) | `element_id`, `element`, `value`, `sys_created_by`, `sys_created_on` |
| **`sn_ind_tmt_orm_order`** | Order provisioning lookup (`getOrders`) | `sys_id`, `number`, `short_description`, `order_type`, `status`, `state`, `order_date`, `account` |
| **`kb_knowledge`** | Knowledge search (`searchKnowledge`) | `sys_id`, `number`, `short_description`, `text`, `workflow_state` (`published`) |
| **`sys_cs_deflection`** | Self-service deflection logging (`logDeflection`) | `configuration`, `context`, `deflection_status` (`deflected`), `interaction` |
| **`sys_gen_ai_feedback`** | Thumbs Up/Down response micro-feedback & CSAT persistence | `feedback_type`, `rating`, `comment`, `interaction`, `capability` |
| **OneExtend Runtime (`sn_one_extend.OneExtendUtil`)** | LLM invocation (`capability = 0c90ca79533121106b38ddeeff7b12d7`) | Prompt text / JSON tool calls executed via ServiceNow GenAI Framework |

#### 6.2 Now Assist UI Element → Source Mapping

| UI Element | Source | Code / Table Mapping |
| :--- | :--- | :--- |
| Session Header (`Session IMSxxxxxxx · Connected`) | Live DB | `interaction.number` returned by `nlq-chat` (`interactionNumber`) |
| Turn Indicator / Streaming Thinking State | Frontend State | React state while `POST .../nlq-chat` awaits JSON response |
| Inline Service Cards, Case Cards, Order Cards, Action Chips | Structured JSON from `nlq-chat` | Gated by `sn_feature_inline_cards` (`inlineCards`); populated from `sn_install_base_sold_product`, `sn_customerservice_case`, `task_sla`, `sn_ind_tmt_orm_order` |
| 👍 / 👎 Response Quality Micro-Feedback | Live DB (`action: 'submit_feedback'`) | Gated by `sn_feature_response_feedback`; writes record into **`sys_gen_ai_feedback`** |
| End Chat & 1–5 Star CSAT Modal | Live DB (`action: 'end_session'`, `'submit_csat'`) | Closes `interaction` (`state = 'closed_complete'`) & writes CSAT rating |
| Live Handoff Summary Banner | Live DB / GenAI | Gated by `sn_feature_live_agent_handoff`; updates `interaction.work_notes` / summary for Tier-2 NOC |

#### 6.3 Deep Technical Architecture of [`servicenow_nlq_chat_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_nlq_chat_operation.js)

##### 1) Request Modes & Action Dispatch
`nlq-chat` handles 4 request actions on one endpoint:
1. **`chat` (default):** Executes contextual ReAct loop + ServiceNow tools and returns assistant prose, structured inline cards, suggested follow-up chips, `interactionSysId` / `interactionNumber`, and mutation flags (`casesUpdated`, `caseActivitiesUpdated`).
2. **`end_session`:** Updates the active `interaction` record (`state = 'closed_complete'`, `closed_at = now`).
3. **`submit_csat`:** Persists 1–5 CSAT rating on the session `interaction` / `sys_gen_ai_feedback`.
4. **`submit_feedback`:** Inserts per-turn thumbs up/down feedback into `sys_gen_ai_feedback`.

##### 2) Server-Side Feature Toggle Enforcement
The client sends 6 feature booleans read from `localStorage` (`ProfilePreferencesPage.tsx`), and `servicenow_nlq_chat_operation.js` enforces them server-side (prompting + tool/UI payload gating):
- `nowAssistEnabled` (`sn_feature_now_assist_enabled`): Master enablement switch.
- `deflectionPlaybooks` (`sn_feature_deflection_playbooks`): Forces equipment diagnostics & outage checks before `createCase` when enabled.
- `assetDisambiguation` (`sn_feature_asset_disambiguation`): Forces multi-line/circuit clarification when user mentions ambiguous assets (`"my circuit is down"`, `"SIM issue"`).
- `interactionTracking` (`sn_feature_interaction_tracking`): Enables persistent `interaction` (`IMSxxxxxxx`) creation & linking; if disabled, runs statelessly without persisting `interaction`.
- `liveAgentHandoff` (`sn_feature_live_agent_handoff`): Allows or blocks `handoffToLiveAgent`.
- `inlineCards` (`sn_feature_inline_cards`): Emits or strips structured `cards[]` from the JSON response.
- `responseFeedback` (`sn_feature_response_feedback`): Controls micro-feedback buttons under replies.

##### 3) Dynamic Caller, Account & Interaction Lifecycle
1. Resolves user via request payload (`userEmail` / `accountId`) → queries `customer_contact` and `customer_account` (scoped strictly to the resolved customer account).
2. Calls `loadLiveServices(accountSysId)` to hydrate active `sn_install_base_sold_product` records and open P1/P2 outages so the LLM already knows the customer's estate before Step 1.
3. If `interactionTracking` is `true` and `interactionSysId` is provided (or newly created), loads/creates an `interaction` record (`IMSxxxxxxx`, `type='chat'`) and attaches diagnostic/case linkage across turns.

##### 4) OneExtend LLM Wrapper & 4-Step ReAct Loop
- **LLM Integration:** Invokes ServiceNow OneExtend capability `0c90ca79533121106b38ddeeff7b12d7` via `sn_one_extend.OneExtendUtil` using structured JSON prompting.
- **Execution Loop:** Up to **4 ReAct iterations** within a **25-second wall-clock budget**:
  - **Model Output Schema A (`tool_call`):** `{ "type": "tool_call", "tool": "<toolName>", "arguments": { ... } }` → Backend executes the ServiceNow GlideRecord tool, appends the real DB JSON result to the prompt trace, and re-prompts OneExtend.
  - **Model Output Schema B (`final`):** `{ "type": "final", "reply": "...", "cards": [...], "suggestions": [...] }` → Backend validates/filters cards against `inlineCards` toggle and returns HTTP 200 to React UI.

##### 5) Complete Tool Inventory (12 Backend Tools)

| # | Tool Name | Underlying ServiceNow Table(s) | Exact Behavior, Sorting, Limits & Safety Gates |
| :--- | :--- | :--- | :--- |
| 1 | `getServices` | `sn_install_base_sold_product`, `sn_customerservice_case` | Lists live contracted circuits, fiber, voice trunks & mobile assets scoped to `accountSysId`. |
| 2 | `listCases` | `sn_customerservice_case`, `task_sla` | Queries cases scoped to `accountSysId`; supports open/all filter; **enforces `orderByDesc('sys_created_on')` and hard `setLimit(10)`** (returns max **10** most recent cases). |
| 3 | `getCaseDetails` | `sn_customerservice_case`, `task_sla`, `sys_journal_field` | Returns full case metadata, live `task_sla` status/breach time, and journal timeline **filtered strictly by `element='comments'`** (no `work_notes` leakage). |
| 4 | `getOrders` | `sn_ind_tmt_orm_order` | Lists provisioning orders scoped to `accountSysId` with status and delivery stages. |
| 5 | `searchKnowledge` | `kb_knowledge` | Searches `workflow_state='published'` articles for diagnostic runbooks & FAQ deflection. |
| 6 | `getCustomerContext` | `customer_account`, `customer_contact` | Returns account name, caller identity, and estate counts. |
| 7 | `createCase` | `sn_customerservice_case`, `sn_install_base_sold_product`, `task_sla` | **Dual Safety Gates:**<br>1) **Slot Validation Gate:** Requires valid issue summary/description & target asset (unless general inquiry); asks clarifying question if missing.<br>2) **Deflection-First Gate:** When `deflectionPlaybooks` is ON, prompts troubleshooting/outage check before insert unless user explicitly insists or an active confirmation flag is met.<br>On insert: creates `sn_customerservice_case`, links `sold_product`/`account`/`contact`, queries `task_sla`, updates `interaction`, sets `casesUpdated = true`. |
| 8 | `addCaseComment` | `sn_customerservice_case` | Validates case belongs to `accountSysId`, appends customer-visible comment to `sn_customerservice_case.comments`, updates record, triggers `casesUpdated` / `caseActivitiesUpdated`. |
| 9 | `resolveOrCloseCase` | `sn_customerservice_case` | Validates ownership (`accountSysId`), transitions `state` (`6` Resolved / `3` Closed), writes `resolution_code` and `close_notes`, triggers `casesUpdated`. |
| 10 | `updateCasePriority` | `sn_customerservice_case` | Validates ownership, updates `priority` (`1`–`4`), recalculates/fetches `task_sla`, triggers `casesUpdated`. |
| 11 | `logDeflection` | `sys_cs_deflection` | Records a self-service deflection event linked to the active `interaction`. |
| 12 | `handoffToLiveAgent` | `interaction` | Gated by `liveAgentHandoff`; summarizes conversation context into `interaction.work_notes` and marks session for Tier-2 NOC live agent transfer. |

##### 6) Real-Time UI Refresh Mechanism
- When `nlq-chat` returns a response referencing any case mutation (case creation, comment addition, priority change, resolution/closure), [`ServiceNowAutonomousNLQChat.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/ServiceNowAutonomousNLQChat.tsx#L587) triggers:
  1. `serviceNowRestService.fetchActiveCases(10, true)` (and closed cases refresh where applicable)
  2. `window.dispatchEvent(new CustomEvent('b2c_cases_updated'))` / `b2c_case_activities_updated`
  3. [`App.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/App.tsx) and [`ActiveCaseDetailPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCaseDetailPage.tsx#L165) immediately refresh their active case arrays, banner alerts, and activity timelines in-place.

---

## Part 3 — Customer & Stakeholder Q&A Quick Reference

1. **Q: Are the cases, services, orders, SLA metrics, and notifications in the portal live ServiceNow data?**  
   **A:** Yes — **Cases** (`sn_customerservice_case`, `task_sla`, `sys_attachment`, `sys_journal_field` filtered to `comments`), **Sold Products** (`sn_install_base_sold_product`), **Orders** (`sn_ind_tmt_orm_order`), **Notifications** (`Get Notifications`), **SLA Compliance/Incidents** (`Get SLA Report`), and **Now Assist Interactions/Feedback** (`interaction`, `sys_cs_deflection`, `sys_gen_ai_feedback`) all come live from ServiceNow. **AR Billing Invoices / Payment Mandates** remain simulated (using live `sn_install_base_sold_product` line items inside the statement modal), and **Circuit Telemetry** (latency/loss/ONT/IP pools) is dynamically derived from real active case severity.
2. **Q: When a user asks Now Assist to "list my open cases", how many are returned and in what order?**  
   **A:** Now Assist's `listCases` tool queries `sn_customerservice_case` scoped to the customer's `account`, ordered descending by `sys_created_on` (`orderByDesc('sys_created_on')`), and restricted strictly to **10** records (`setLimit(10)`). The Case List UI (`ActiveCasesPage.tsx`) similarly calls `fetchActiveCases(10)` and `fetchClosedCases(10)`.
3. **Q: How does the portal prevent internal agent work notes from appearing in customer views?**  
   **A:** Both Now Assist (`servicenow_nlq_chat_operation.js` `getCaseDetails`) and the Case Details REST API (`servicenow_cases_tsm_operation.js` & live `/cases`) query `sys_journal_field` strictly with `element = 'comments'`, ensuring internal `work_notes` never appear in customer timelines.
4. **Q: Can ServiceNow `contract_sla` targets be verified live after Now Assist creates or escalates a case?**  
   **A:** Yes — `createCase` and `updateCasePriority` query `task_sla` on the ServiceNow instance right after writing `sn_customerservice_case`, and `ActiveCaseDetailPage.tsx` reads live `task_sla` records via `fetchCaseDetailsFromServiceNow`.
5. **Q: How do the feature switches in Profile & Preferences actually work?**  
   **A:** `ProfilePreferencesPage.tsx` stores the 7 toggles (`sn_feature_*`) in `localStorage` and emits a `storage` event. `ServiceNowAutonomousNLQChat.tsx` includes those booleans in every `nlq-chat` request, and `servicenow_nlq_chat_operation.js` enforces them server-side when filtering tools, prompts, `interaction` creation, `handoffToLiveAgent`, and inline cards.

---

## Part 4 — Now Assist Live E2E Scenario Verification (2026-12-02)

All **21** automated E2E scenarios against `POST /api/sn_itsm_gen_ai/b2c_telecom_selfcare/nlq-chat` passed (`21/21` exit code `0`):

| Scenario | User Context | Verified Outcome |
| :--- | :--- | :--- |
| **SCEN-01** Greeting & Interaction Init | `goutam.hazra` | `200 OK` · Created/bound `interaction` `IMS0061687` under `Tata B2B Enterprise Services` |
| **SCEN-02** Live Services Inventory | `anish.kutti` | `200 OK` · `Anish Kutti`, `tool=getServices`, `count=25`, `ui_mode=record_cards` |
| **SCEN-03** Fail-Closed Unlinked User | `unlinked_fake_user_xyz` | `403` · Rejected cleanly (`No enterprise account associated`) |
| **SCEN-04 / 05** Open Cases & Orders | `anish.kutti` | `listCases` (`count=10`) & `getOrders` (`count=10`) returned scoped company records |
| **SCEN-06A / 06B** Asset Disambiguation Toggle | `goutam.hazra` | ON: `ui_mode=asset_picker` (`candidates=3`); OFF: `disambiguation_active=false` |
| **SCEN-07A / 07B** Deflection Gate & Logging | `anish.kutti` | `CKT-PUN-DIA` entered `ui_mode=deflection_prompt` (0 premature tickets); resolution logged `logDeflection` (`DEF-834487`) |
| **SCEN-08** Case Continuation Pills | `anish.kutti` | `getCaseDetails` on `CS0001281` rendered `ui_mode=case_actions` with `4` action pills |
| **SCEN-09A–09D** Case Create → Comment → P1 → Resolve | `anish.kutti` | Created `CS0001293`, added comment (`addCaseComment`), escalated to `P1` (`updateCasePriority`), closed `CS0001293` (`resolveOrCloseCase`) |
| **SCEN-10A / 10B** Live Agent Handoff ON / OFF | `goutam.hazra` | ON: `handoff_triggered=true` (`Rajesh Sharma`); OFF: `handoff_triggered=false` |
| **SCEN-11** Master Toggle OFF | `goutam.hazra` | `403` (`now_assist_status=disabled`) |
| **SCEN-12A–12D** XSS Sanitization, Feedback, CSAT & End Chat | `anish.kutti` / `goutam.hazra` | `<script>` stripped safely, thumbs-up + CSAT `5` recorded, `IMS0061687` closed cleanly |
