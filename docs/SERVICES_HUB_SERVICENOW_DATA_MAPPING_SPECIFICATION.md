# B2B Enterprise Self-Service Portal — Services Hub Architecture & Data Mapping Specification

**Document Control:**
- **Document Version:** 3.0.0 (Current OOB + Central Catalog Architecture)
- **Target Instance:** `https://tataamericaintlcorpdemo3.service-now.com`
- **Backend Endpoint:** `GET /api/taair/b2b_auth_api/services` ([`servicenow_services_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_services_tsm_operation.js))
- **Frontend Component:** [`src/components/Pages/MyServicesPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/MyServicesPage.tsx)
- **Catalog Config:** [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts)

---

## 1. Architectural Overview (Zero Custom Columns + Multi-User Scope)

The Services Hub queries **100% live OOB ServiceNow TSM inventory** (`sn_install_base_sold_product`) scoped to the caller's resolved `customer_account` (`sys_user.company` OR `customer_contact.account`). When new sites (`cmn_location`) or sold products (`sn_install_base_sold_product`) are added in ServiceNow, they appear automatically in the UI without code edits.

```mermaid
flowchart TD
    SN1["sn_install_base_sold_product (number, name, state, product_location, monthly_recurring_price, annual_recurring_price, prd_offering, quantity)"]
    SN2["cmn_location (name, correlation_id, sn_tmt_core_external_id, city, country)"]
    SN3["sn_customerservice_case (active=true, priority, sold_product, number)"]
    API["GET /api/taair/b2b_auth_api/services -> returns result[] + dynamic sites[]"]
    CFG["src/config/telecomCatalog.config.ts (DOMAIN_CATALOG_CONFIG & resolveServiceCatalogAttributes)"]
    UI["MyServicesPage.tsx (4 Domain Tabs + Dynamic Site Filter)"]

    SN1 & SN2 & SN3 --> API --> UI
    CFG -.->|Supplies non-OOB defaults only if DB fields absent| UI
```

---

## 2. Dynamic Site Selector (`portalData.sites`)

- **No hardcoded `SITES_CONFIG`:** `sitesOptions` is built dynamically from `/services` `sites[]` (sourced from `sn_install_base_sold_product.product_location` → `cmn_location`).
- Any newly added `cmn_location` linked to an account's sold product immediately populates in the **All Sites** dropdown.
- Run [`docs/scripts/seed_phase1_servicenow_data.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/docs/scripts/seed_phase1_servicenow_data.js) as `admin` once in `sys.scripts.do` so `product_location` displays clean `cmn_location` names inside ServiceNow List View instead of `(empty)`.

---

## 3. Domain Partitioning & Column-by-Column Lineage

### Tab 1: Core WAN & Circuits (`wanCircuits`)

| Column Header | Source | Exact Origin / Precedence |
| :--- | :--- | :--- |
| **Circuit ID** | Live DB | `sn_install_base_sold_product.number` |
| **Service Name & Category** | Live DB | `sn_install_base_sold_product.name`; classification uses prefix (`CKT-` + non-DIA/non-voice/non-mobile) — note `MPLS Trunk` correctly stays `Core WAN & Circuits` (`SIP-`/`voice trunk` isolated to Tab 3) |
| **Location & Site Code** | Live DB | `cmn_location.name` & `cmn_location.correlation_id` via `product_location` |
| **Bandwidth** | DB + Config | Parsed from `sn_install_base_sold_product.name` or `DOMAIN_CATALOG_CONFIG['Core WAN & Circuits'].defaultBandwidth` |
| **SLA Availability & Telemetry** | Case-Conditioned + Config | Computed from `DOMAIN_CATALOG_CONFIG` baseline conditioned on linked active `sn_customerservice_case` priority (`Operational` vs `Degraded` vs `Critical`) |
| **Status & Active Case** | Live DB | Joined via `sn_customerservice_case.sold_product` (with circuit ID text match fallback) |

### Tab 2: Fiber Broadband (`fiberList`)

| UI Element / Column | Source | Exact Origin / Precedence |
| :--- | :--- | :--- |
| **Banner: Optical Availability** | Dynamic Calculation | Calculated from `fiberSitePool` operational ratio and `DOMAIN_CATALOG_CONFIG['Fiber Broadband'].slaAvailabilityPct` (`99.99%` when nominal) |
| **Circuit ID, Name, Premises Location** | Live DB | `sn_install_base_sold_product.number`, `.name`, `product_location` |
| **Throughput** | DB + Config | Extracted via `resolveServiceCatalogAttributes` (`500 Mbps`, `10 Gbps`, etc.) |
| **Demarcation ONT, Optical Margin, Static IP Pool** | Catalog Config | `DOMAIN_CATALOG_CONFIG['Fiber Broadband'].fiberDefaults` (DB overrides if populated) |

### Tab 3: Voice & SIP Trunks (`voiceTrunks`)

| UI Element / Column | Source | Exact Origin / Precedence |
| :--- | :--- | :--- |
| **Banner: Total Concurrent Channels** | Dynamic Sum | Sum of `voiceSitePool.reduce((sum, v) => sum + v.channels, 0)` (updates dynamically when filtering by site or adding trunks) |
| **Trunk ID, Trunk Name, Location** | Live DB | `sn_install_base_sold_product.number` (`SIP-*`), `.name`, `product_location` |
| **Channels** | DB Name + Config | Channel count extracted from `name` (e.g. `500`, `300`, `200`) or `DOMAIN_CATALOG_CONFIG['Voice & SIP Trunks'].voiceDefaults` |
| **Signaling / Codecs / SLA** | Catalog Config | `SIP over TLS / SRTP`, `G.711a / G.722 / Opus HD`, `99.99%` from `telecomCatalog.config.ts` |

### Tab 4: Mobile Fleet & SIMs (`liveMobileSubscriptions`)

| UI Element / Column | Source | Exact Origin / Precedence |
| :--- | :--- | :--- |
| **Banner: Active SIMs & Fleet Sites** | Dynamic Sum | Calculated live from `mobileSitePool` and `sitesOptions.length - 1` |
| **Banner: Monthly Fleet MRR (`$`)** | Dynamic Sum | Sums `m.monthlyCost` in USD (`sn_install_base_sold_product.monthly_recurring_price` when `> 0`, else `DOMAIN_CATALOG_CONFIG['Mobile Fleet & SIMs'].defaultMonthlyCostUsd`) |
| **Plan Tier, Device Profile, APN Features** | DB + Config | Plan from `sn_install_base_sold_product.name`; device/APN/cap defaults from `telecomCatalog.config.ts` |
| **Suspend / Reactivate / Modify Plan Actions** | Live MACD Case | Updates UI state optimistically AND logs a persistent `sn_customerservice_case` MACD request via `createSupportCase(...)` so all users (`Goutam`, `Anish`) see the audit trail in ServiceNow |
