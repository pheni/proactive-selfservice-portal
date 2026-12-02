# Finalized Implementation Plan: Clean Config + 100% DB-Scoped Enterprise Portal

## Key Decisions Locked In

1. **No Custom Dictionary Tables Required — Central Product & Domain Config + Real DB Overrides:**
   - **Real Production Pattern:** Production Telecom ServiceNow TSM portals store commercial inventory (`sn_install_base_sold_product`), real customer sites (`cmn_location`), orders (`sn_ind_tmt_orm_order`), and cases (`sn_customerservice_case` + `task_sla`) in ServiceNow, while static hardware profiles (demarcation CPE/ONT/SBC), default codecs/protocols, default data caps, and fallback telemetry profiles come from a **Product Offering / Domain Catalog Config** (or external NMS/billing integration in full production) rather than bloating ServiceNow with custom tables.
   - **Precedence Rule for Every Attribute:**
     1. **Live ServiceNow DB Field** (always wins when populated — e.g., `monthly_recurring_price`, `annual_recurring_price`, `product_location`, `cmdb_ci`, active `sn_customerservice_case`).
     2. **Central Config Catalog** (`B2BTelecomCatalogConfig` — 1 structured config keyed by Product Domain / Prefix, replacing scattered magic numbers across `MyServicesPage.tsx`, `OverviewDashboard.tsx`, `OrdersPage.tsx`, and Scripted REST scripts).
     3. **Clean Domain Default** so any newly added ServiceNow record (Circuit, Fiber link, SIP trunk, SIM, or Order) renders cleanly immediately without touching application code.
2. **Site Locations (`cmn_location`):**
   - Create the 5 enterprise `cmn_location` records (`Pune Technical Center`, `Mumbai Global HQ & Trading Floor`, `Bangalore Cloud & AI R&D Campus`, `Chennai Automotive Smart Plant`, `Singapore APAC Regional Gateway`) and link `sn_install_base_sold_product.product_location` to real `cmn_location.sys_id` values so ServiceNow List View displays real locations instead of `(empty)`.
   - Site Filter dropdown options (`Sites`) come dynamically from the locations returned by `/services` (removing hardcoded `SITES_CONFIG`).
3. **Multi-User Enterprise Support (Verified `anish.kutti` Already Exists):**
   - Live instance check confirmed **`anish.kutti`** (`Anish Kutti`, `anish.kutti@tataglobal.com`, `sys_user.sys_id = b6c0d2e02bc4935016f8f0aef291bfd7`) already exists in `sys_user` under `company = Tata B2B Enterprise Services` (`66c0d2e02bc4935016f8f0aef291bf09`), though not in `customer_contact`.
   - Every REST endpoint and frontend page must resolve identity consistently from **`customer_contact` OR `sys_user`** (`user_name` or `email` → `account` or `company`), scope queries by `account`, and **remove all `'goutam.hazra'` / `'Goutam Hazra'` / `'Tata B2B Enterprise Services'` fallbacks**.
4. **Orders Model (`sn_ind_tmt_orm_order` Header + Optional Line Items):**
   - Live instance check confirmed `sn_ind_tmt_orm_order_line_item` currently has **`0` records** for `Tata B2B Enterprise Services`.
   - **Realistic & Practical Approach:** Query `sn_ind_tmt_orm_order` scoped by `account`, read `sn_ind_tmt_orm_order_line_item` when child rows exist, and otherwise build the single-item card and 5-step delivery stepper cleanly from live header columns (`status`, `state`, `order_type`, `short_description`, `order_date`, `mrc`) + Config defaults (removing hardcoded `'2026-11-28'` ETA when header dates are absent).

---

## Implementation Roadmap (Ready to Execute Once Approved)

### Phase 1 — ServiceNow Data & Multi-User Foundation
1. **Create Global Script Include `B2BAccountResolver`:**
   - Shared helper resolving caller via active session or `user_name`/`email` across both `customer_contact` (`account`) and `sys_user` (`company`).
   - Fail-closed behavior (returns empty arrays `[]` / `403` when no account is linked — never falls back to `'Tata B2B Enterprise Services'`).
2. **Create 5 `cmn_location` Records & Link `sn_install_base_sold_product.product_location`:**
   - Replace raw text strings with real `cmn_location.sys_id` links so `product_location` renders properly in ServiceNow List View and `getDisplayValue('product_location')`.
3. **Seed Real Order Line Items (`sn_ind_tmt_orm_order_line_item`) & Order Tasks (`sn_ind_tmt_orm_order_task`):**
   - Populate real child rows for the 10 `Tata B2B Enterprise Services` orders (`ORD-2026-*`), with real `mrc`/`monthly_recurring_price`, `committed_due_date`, `cmn_location`, and milestone tasks (`ORDTASK*`) matching each order's progress (`in_progress` vs `completed`).
   - `anish.kutti` works seamlessly across all endpoints alongside `goutam.hazra`.

### Phase 2 — Clean Backend Scripted REST Endpoints (Zero Duplicated User Logic)
1. **Refactor `/services` (`1367ed24...`), `/orders` (`5444b1a0...`), `/cases` (`4cc9980f...`), `/create_case` (`dd0d19de...`), `/account` (`26733cc9...`), `/sla` (`b1e775ac...`), `/outages` (`db11b5ac...`), `/notifications` (`71eb3528...`):**
   - Call `B2BAccountResolver` across all of them (`anish.kutti`, `goutam.hazra`, and any future Tata B2B user see identical company data).
   - Remove side-effect DB writes (`gr.update()`) from `GET` endpoints (`/cases`, `/orders`).
   - In `/services`: read real `product_location.getDisplayValue()`, `monthly_recurring_price`, `annual_recurring_price`, and return dynamic `sites[]` list alongside `services[]` so any newly added ServiceNow asset/site flows straight into Services Hub.
   - Add a deterministic **`POST /api/taair/b2b_auth_api/case_comment`** (or handle `POST /cases`) so Case Detail comments write directly to `sn_customerservice_case.comments` as the logged-in user instead of going through `nlq-chat` LLM.
   - Add **`GET /api/taair/b2b_auth_api/case_metadata`** returning live `sn_customerservice_case` choices (`priority`, `category`) from `sys_choice`.

### Phase 3 — Central Frontend Config & Component Cleanup (`MyServicesPage`, `OverviewDashboard`, `OrdersPage`, `Cases`)
1. **Create Central Config [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts):**
   - Consolidate all domain/product defaults (default demarcation equipment per domain, default Fiber optical signal/IP block labels, default Voice signaling/codecs, default Mobile plan cap/device profile, order milestone labels) into **one documented config file** used only when ServiceNow fields are blank.
2. **Redesign Services Hub (`MyServicesPage.tsx`):**
   - Remove hardcoded `SITES_CONFIG` → build Site Filter dynamically from `/services` `sites[]`.
   - Compute Voice Total Channels dynamically (`voiceTrunks.reduce(...)` instead of `'1,800 Ch'`), Fiber average availability dynamically (`instead of '99.99%'`), and Mobile MRR from real DB `monthly_recurring_price` when non-zero (falling back to catalog config defaults cleanly).
   - Route SIM Suspend / Modify Plan actions in `ManageLineModal` to create real ServiceNow MACD service requests (`createSupportCase` / request) in addition to instant UI update, so another user (`Anish`) sees the action recorded in ServiceNow!
3. **Clean Up `servicenowApi.ts`, `OverviewDashboard.tsx`, `OrdersPage.tsx`, `CreateCasePage.tsx`, `ActiveCaseDetailPage.tsx`:**
   - Remove `'goutam.hazra'`, `'Goutam Hazra'`, `'goutam.hazra@tataglobal.com'`, `'Dedicated Internet Access'`, `'DIA-100-LON'`, and `Sarah Jenkins` fallbacks.
   - Wire `addCommentViaRest` to the new deterministic REST comment endpoint (`POST /cases`) instead of `nlq-chat`.
   - Expose Priority selector & dynamic choices in `CreateCasePage.tsx` so any Tata B2B user can log P1–P4 cases cleanly without everything defaulting to P3.
4. **Update Master Audit & Architecture Doc** to reflect the finalized architecture.

---

## Phase 4B — Now Assist Impact Analysis & Seamless Integration Plan

Removing single-user fallbacks, adding `cmn_location` references, and populating `sn_ind_tmt_orm_order_line_item` + `sn_ind_tmt_orm_order_task` directly affect **Now Assist** in **7 concrete ways**:

| # | Impact on Now Assist | Exact Observed Defect / Behavior | Required Change | Relevant File(s) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **`anish.kutti` Multi-User Caller Fails** | `servicenow_nlq_chat_operation.js` (`L113-L170`) queries **only `customer_contact`** (not `sys_user`). Because `anish.kutti` is in `sys_user`, `grContact` fails and falls back to the **first active `customer_account` globally** (`accLookupGr.setLimit(1)`), leaving `contactSysId = ''`. | Replace `L106-170` with shared **`global.B2BAccountResolver.resolveContext(request)`** (`customer_contact` OR `sys_user.company`). Fail closed (`403`) if unlinked. | `servicenow_nlq_chat_operation.js` + live `nlq-chat` (`0675d24d...`) |
| 2 | **Chat History / `IMS` Session Bleeds Across Users** | Static key `CHAT_STORAGE_KEY = 'sn_now_assist_chat_session_v1'` (`ServiceNowAutonomousNLQChat.tsx#L308`) is not cleared in `logout()` (`servicenowAuth.ts#L284-L301`). Switching from Goutam → Anish leaks Goutam's chat & `interactionSysId`. | Scope `CHAT_STORAGE_KEY` by active `sn_username`, reset state on user change, and purge `sn_now_assist_chat_session_*` in `logout()`. | `src/components/ServiceNowAutonomousNLQChat.tsx`, `src/services/servicenowAuth.ts` |
| 3 | **`getOrders` Tool Missing Line Items & Milestones** | `getOrders` (`servicenow_nlq_chat_operation.js#L597-L630`) reads only header `sn_ind_tmt_orm_order` (`order_type`, `state`), ignoring `sn_ind_tmt_orm_order_line_item` and `sn_ind_tmt_orm_order_task`. | Extend `getOrders` to summarize `items[]`, live `mrc`, and active/next `sn_ind_tmt_orm_order_task` milestone so chat answers match `OrdersPage.tsx` 1:1. | `servicenow_nlq_chat_operation.js` |
| 4 | **`loadLiveServices` & `createCase` Link Drift** | 1) `loadLiveServices` (`L400-L460`) classifies `'Fiber Broadband & DIA'` instead of `'Fiber Broadband'`.<br>2) Case correlation only uses regex on `short_description`, ignoring `activeCaseGr.sold_product`.<br>3) **`createCase` (`L739-L759`) omits `sold_product` & `cmdb_ci` on `sn_customerservice_case` insert!** | 1) Align categories & read `product_location` (`cmn_location`) + `sold_product` active-case lookup.<br>2) Set `grNewCase.setValue('sold_product', matchedService.sys_id)` + `cmdb_ci` when creating a case.<br>3) Expose `sys_id` in `loadLiveServices`. | `servicenow_nlq_chat_operation.js` |
| 5 | **Case Detail Comments Coupled to LLM (`/nlq-chat`)** | `servicenowApi.ts#L1825-L1840` (`addCommentViaRest`) posts comments through `/nlq-chat` with `'goutam.hazra'` fallback, adding 4–8s LLM latency. | Switch UI comments to deterministic `POST /api/taair/b2b_auth_api/case_comment` while keeping Now Assist's `addCaseComment` tool for conversational chat updates. | `src/services/servicenowApi.ts`, `src/config/servicenow.config.ts`, new `POST /case_comment` operation |
| 6 | **SLA Fallback Wording Leak** | `servicenow_nlq_chat_operation.js#L800` returns `'Assigned via ServiceNow SLA'` when `task_sla` has not attached yet. | Change to `'Assigned per Enterprise SLA'`. | `servicenow_nlq_chat_operation.js` |
| 7 | **UI Event Sync After Case / Service Mutations** | Now Assist triggers `fetchActiveCases(10, true)` after `createCase`/`resolveOrCloseCase` (`ServiceNowAutonomousNLQChat.tsx#L544-L600`), but not `fetchServices()` or live journal refresh after `addCaseComment`. | Trigger `fetchServices()` + `fetchActiveCases(10, true)` on case creation/resolution/priority change, and trigger live activity refresh on `addCaseComment`. | `src/components/ServiceNowAutonomousNLQChat.tsx` |

---

## Complete File Inventory for Full Redesign

### A. ServiceNow Records & Scripted REST Operations
- **New Script Include:** `B2BAccountResolver` (shared multi-user resolver for `customer_contact` + `sys_user`)
- **New Table Data:**
  - `cmn_location` (5 enterprise sites) + update `sn_install_base_sold_product.product_location` (`25` rows)
  - `sn_ind_tmt_orm_order_line_item` (line items for `10` Tata B2B orders)
  - `sn_ind_tmt_orm_order_task` (milestone tasks for `10` Tata B2B orders)
- **Updated Scripted REST Operations (`sys_ws_operation`):**
  - `Get Services` (`1367ed242b04535016f8f0aef291bff2`) → local `servicenow_services_tsm_operation.js`
  - `Get Orders` (`5444b1a02b88535016f8f0aef291bfbf`)
  - `cases` (`4cc9980f2bb7075416f8f0aef291bf51`) → local `servicenow_cases_tsm_operation.js`
  - `Create support Case` (`dd0d19de2bbbcf50c4d0f7d54391bf83`) → local `servicenow_create_case_tsm.js`
  - `Get Account` (`26733cc92b80db1016f8f0aef291bff7`), `Get SLA Report` (`b1e775ac2bc8535016f8f0aef291bfe7`), `Get Proactive Outages` (`db11b5ac2b08535016f8f0aef291bffa`), `Get Notifications` (`71eb35282b4c535016f8f0aef291bf29`), `Confirm Resolution` (`ca5d11922bfbcf50c4d0f7d54391bf74`)
  - `nlq-chat` (`0675d24d2ba8d790c4d0f7d54391bf71`) → local `servicenow_nlq_chat_operation.js`
- **New Scripted REST Operations (`b2b_auth_api`):**
  - `POST /api/taair/b2b_auth_api/case_comment` (deterministic comment append)
  - `GET /api/taair/b2b_auth_api/case_metadata` (dynamic `sn_customerservice_case` choices from `sys_choice`)
  - `POST /api/taair/b2b_auth_api/service_request` (persists SIM/plan change MACD request)

### B. Frontend React Files (`telecom-selfcare-portal-v2` + mirrored to `proactive-selfservice-portal`)
- **New Config File:** `src/config/telecomCatalog.config.ts` (central product/domain defaults)
- **Modified Core Service & Auth Files:**
  - `src/config/servicenow.config.ts`
  - `src/services/servicenowAuth.ts`
  - `src/services/servicenowApi.ts`
  - `src/types/portalTypes.ts`
  - `src/App.tsx`
- **Modified UI Pages & Now Assist Component:**
  - `src/components/Pages/MyServicesPage.tsx`
  - `src/components/Pages/OverviewDashboard.tsx`
  - `src/components/Pages/OrdersPage.tsx`
  - `src/components/Pages/ActiveCasesPage.tsx`
  - `src/components/Pages/CreateCasePage.tsx`
  - `src/components/Pages/ActiveCaseDetailPage.tsx`
  - `src/components/ServiceNowAutonomousNLQChat.tsx`
- **Documentation (keep updated after execution):**
  - `docs/MASTER_PORTAL_AUDIT_AND_ARCHITECTURE.md`
  - `docs/REDESIGN_100PCT_DB_DRIVEN_PLAN.md`

---

## Implementation Status (Completed in Codebase & Scripted REST APIs)

> **Constraint Honored:** **Zero new custom (`u_*`) columns were added** to any existing ServiceNow table. All database persistence and queries use **100% OOB columns**; domain defaults for non-OOB display attributes live in a single central config file: [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts). Live ServiceNow DB values always override catalog defaults whenever present.

### Completed Work
1. **ServiceNow Scripted REST APIs Deployed Live (`sys_ws_operation` on `tataamericaintlcorpdemo3.service-now.com`):**
   - `Get Services` (`1367ed242b04535016f8f0aef291bff2` / `servicenow_services_tsm_operation.js`), `cases` (`4cc9980f2bb7075416f8f0aef291bf51` / `servicenow_cases_tsm_operation.js`), `Create support Case` (`dd0d19de2bbbcf50c4d0f7d54391bf83` / `servicenow_create_case_tsm.js`), `Get Orders` (`5444b1a02b88535016f8f0aef291bfbf` / `servicenow_orders_operation.js`), `Get Account` (`26733cc92b80db1016f8f0aef291bff7`), `Get SLA Report` (`b1e775ac2bc8535016f8f0aef291bfe7`), `Get Proactive Outages` (`db11b5ac2b08535016f8f0aef291bffa`), `Get Notifications` (`71eb35282b4c535016f8f0aef291bf29`), and `nlq-chat` (`0675d24d2ba8d790c4d0f7d54391bf71` / `servicenow_nlq_chat_operation.js`).
   - All endpoints resolve caller identity consistently across **`sys_user` (`company`)** AND **`customer_contact` (`account`)** (supporting both `goutam.hazra`, `anish.kutti`, and any future Tata B2B user) and **fail closed** when unlinked.
   - Removed GET-time `gr.update()` writes from `/cases` and `/orders`; `/orders` now queries real child `sn_ind_tmt_orm_order_line_item` and `sn_ind_tmt_orm_order_task` records first.
   - Added deterministic `action: 'add_comment'` handler to `POST /create_case` so UI Case Detail comments bypass LLM latency.
2. **Central Catalog Config & Clean Frontend Redesign:**
   - Created [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts) (`DOMAIN_CATALOG_CONFIG`, `SLA_TARGET_CATALOG`, `ACCOUNT_TEAM_DEFAULTS`, `ORDER_DEFAULT_MILESTONES`, `resolveServiceCatalogAttributes`).
   - Updated [`MyServicesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/MyServicesPage.tsx) to populate Sites dynamically from `/services` `sites[]`, compute Fiber availability, Voice concurrent channels, and Mobile MRR (`$`) dynamically from DB/config, and log MACD requests for mobile lifecycle actions.
   - Updated [`CreateCasePage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/CreateCasePage.tsx) (added P1–P4 Severity selector, removed `'Goutam Hazra'` default), [`ActiveCaseDetailPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCaseDetailPage.tsx), [`OverviewDashboard.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OverviewDashboard.tsx), [`OrdersPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OrdersPage.tsx) (displays real MRC), [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts), [`servicenowAuth.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowAuth.ts), and [`ServiceNowAutonomousNLQChat.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/ServiceNowAutonomousNLQChat.tsx) (per-user chat session isolation + full inventory refresh).
3. **Admin Data Seed Script Ready (OOB Columns Only):**
   - [`docs/scripts/seed_phase1_servicenow_data.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/docs/scripts/seed_phase1_servicenow_data.js) creates the 5 `cmn_location` records, relinks `sn_install_base_sold_product.product_location` (fixing `(empty)` in SN List View), seeds `monthly_recurring_price`/`annual_recurring_price`, and populates `sn_ind_tmt_orm_order_line_item` + `sn_ind_tmt_orm_order_task`. Run once as `admin` in ServiceNow `System Definition -> Scripts - Background`.

## Multi-User Acceptance Verification Plan
- Log in as **`goutam.hazra`** and verify all Home, Services Hub, Orders, and Case views.
- Add a new test sold product in `sn_install_base_sold_product` linked to a `cmn_location`.
- Log in as **`anish.kutti`** (without touching code) and verify:
  - Header & Profile show **Anish Kutti** (`Tata B2B Enterprise Services`).
  - The newly added ServiceNow product + site appear automatically in Services Hub & Home Portfolio.
  - Anish sees all Tata B2B active cases & orders, can create a case, and can post a comment under Anish Kutti's identity cleanly.
