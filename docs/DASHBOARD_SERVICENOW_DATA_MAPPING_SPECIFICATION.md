# B2B Enterprise Self-Service Portal — Overview Dashboard Architecture & Data Mapping Specification

**Document Control:**
- **Document Version:** 3.0.0 (Current Production Architecture — Zero Custom ServiceNow Columns)
- **Target Instance:** `https://tataamericaintlcorpdemo3.service-now.com`
- **API Namespace:** `/api/taair/b2b_auth_api/*`
- **Primary Component:** [`src/components/Pages/OverviewDashboard.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OverviewDashboard.tsx)
- **Central Catalog Config:** [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts)

---

## 1. Architecture Summary

All metrics, banners, circuit spotlight cards, and portfolio counts on the Overview Dashboard are hydrated via parallel Scripted REST calls scoped dynamically to the authenticated user's enterprise `customer_account` (resolved across **`sys_user.company`** OR **`customer_contact.account`**, supporting both `goutam.hazra`, `anish.kutti`, and any active Tata B2B user). **Zero custom `u_*` ServiceNow columns** are required or created.

```mermaid
flowchart TD
    subgraph SN ["ServiceNow Enterprise Instance (100% OOB Tables)"]
        T1["sn_customerservice_case + task_sla + sys_journal_field"]
        T2["sn_install_base_sold_product + cmn_location"]
        T3["sn_ind_tmt_orm_order + line_item + order_task"]
        T4["customer_account + customer_contact + sys_user"]
    end

    subgraph API ["Scripted REST API Gateway (/api/taair/b2b_auth_api/*)"]
        E1["GET /cases"]
        E2["GET /services"]
        E3["GET /orders"]
        E4["GET /account"]
        E5["GET /outages"]
        E6["GET /sla"]
        E7["GET /notifications"]
    end

    subgraph CFG ["Central Config (Non-OOB Baselines Only)"]
        C1["telecomCatalog.config.ts (SLA_TARGET_CATALOG, DOMAIN_CATALOG_CONFIG, ACCOUNT_TEAM_DEFAULTS)"]
    end

    subgraph Portal ["OverviewDashboard.tsx"]
        S1["Executive Account & Multi-User Profile Strip"]
        S2["P1 Critical Outage Banner (p1Alerts)"]
        S3["Active Incident & Circuit Diagnostics Console (activeAlerts)"]
        S4["Estate Portfolio Grid (1:1 w/ Services Hub)"]
        S5["Context Intelligence & SLA Compliance Rail"]
    end

    T1 --> E1 & E5 & E6 & E7
    T2 --> E2 & E4
    T3 --> E3 & E4 & E7
    T4 --> E1 & E2 & E3 & E4
    E1 & E2 & E3 & E4 & E5 & E6 & E7 --> Portal
    C1 -.->|Defaults when DB OOB field blank| Portal
```

---

## 2. Dashboard UI Element → ServiceNow Table / Column / Config Mapping

### 2.1 Global Header & Sidebar Badges (`NavigationSidebar.tsx`, `TopHeaderBar.tsx`)

| UI Element | Source | Exact ServiceNow Table & Column / Derivation |
| :--- | :--- | :--- |
| Authenticated Contact & Company | Live DB | Resolved from `sys_user` / `customer_contact` (`name`, `email`, `company`/`account`) + `customer_account.name` |
| Services Hub Count Badge | Live DB | `COUNT(*)` of `sn_install_base_sold_product` for `account` (`25` currently for Tata B2B) |
| Active Orders Badge | Live DB | `COUNT(*)` of `sn_ind_tmt_orm_order` for `account` (`10` currently for Tata B2B) |
| Active Cases Badge | Live DB | `COUNT(*)` of active `sn_customerservice_case` for `account` |
| Notification Bell Feed | Live DB | `GET /notifications` reading recent `sn_customerservice_case` & `sn_ind_tmt_orm_order` updates |

### 2.2 Top KPI Strip & P1 Alert Banner (`OverviewDashboard.tsx`)

| UI Element | Source | Exact ServiceNow Table & Column / Config |
| :--- | :--- | :--- |
| Customer Account Name & ACV | Live DB | `customer_account.name`; `acv` summed from `sn_install_base_sold_product.annual_recurring_price` / `monthly_recurring_price` via `/account` |
| Sites Count (`sites_count`) | Live DB | Distinct linked `sn_install_base_sold_product.product_location` (or `cmn_location` where `company = account`) |
| P1 Outage Banner (`p1Alerts`) | Live DB | Strictly filters active P1 (`priority = '1'`) cases from `sn_customerservice_case` via `/cases` + `/outages` |
| Circuit ID & Site Pill | Live DB | `sn_install_base_sold_product.number` (`sold_product` ref or text match) and `product_location` display name |
| Queue & Case Link | Live DB | `sn_customerservice_case.assignment_group.getDisplayValue()` & `sn_customerservice_case.number` |

### 2.3 Active Incident & Circuit Diagnostics Console

| UI Element | Source | Origin |
| :--- | :--- | :--- |
| Impacted Circuit Switcher (up to 5) | Live DB | Active `P1`/`P2` cases (`sn_customerservice_case`), joined to `portalData.servicesList` (`sold_product`) |
| Service Category & Location | Live DB | `sn_install_base_sold_product` domain classification + `cmn_location` display name |
| Availability / Latency / Packet Loss | DB + Config | Conditioned cleanly on active case severity using `DOMAIN_CATALOG_CONFIG` in `telecomCatalog.config.ts` |
| Demarcation Hardware Profile | Catalog Config | `DOMAIN_CATALOG_CONFIG[category]` from [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts) |
| Engineering Dispatch Feed | Live DB | `sys_journal_field` filtered strictly by `element = 'comments'` (no internal `work_notes` leakage) |

### 2.4 Right Rail — Context Intelligence & Account Team

| UI Element | Source | Exact ServiceNow Table / Column / Config |
| :--- | :--- | :--- |
| Proactive Incident Summary | Live DB | `GET /outages` (`sn_customerservice_case` P1/P2 + `sold_product` + `cmdb_ci`) |
| SLA Availability & Compliance % | Live DB + Config | `GET /sla` (`overall_availability_pct`, `sla_compliance_pct`, `incidents_p1`); fallback baselines from `SLA_TARGET_CATALOG` (`99.94%` / `96.4%` / `2.1h`) |
| Account Team Contacts | Live + Config | `/account` `account_team` or fallback `ACCOUNT_TEAM_DEFAULTS` in `telecomCatalog.config.ts` |
