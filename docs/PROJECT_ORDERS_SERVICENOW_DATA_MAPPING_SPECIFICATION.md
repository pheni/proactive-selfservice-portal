# Customer Project Orders — ServiceNow Data Architecture & End-to-End Implementation Specification

**Document Control:**
- **Document Version:** 3.0.0 (Real Child Line Items + Fulfillment Tasks Architecture)
- **Target Instance:** `https://tataamericaintlcorpdemo3.service-now.com`
- **Backend Endpoint:** `GET /api/taair/b2b_auth_api/orders` ([`servicenow_orders_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_orders_operation.js))
- **Frontend Component:** [`src/components/Pages/OrdersPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/OrdersPage.tsx)
- **Fallback Config:** `ORDER_DEFAULT_MILESTONES` in [`src/config/telecomCatalog.config.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/config/telecomCatalog.config.ts)

---

## 1. Enterprise Telecom Order Lifecycle Architecture

The Orders endpoint (`Get Orders`) resolves caller identity across **`sys_user.company`** and **`customer_contact.account`** (supporting `goutam.hazra`, `anish.kutti`, and all account users), performs **zero GET-time DB writes**, and queries three OOB TSM tables:

```mermaid
flowchart TD
    A["Order Header\nsn_ind_tmt_orm_order\n(number, short_description, order_type, status, state, order_date, mrc)"] --> B["Order Line Items\nsn_ind_tmt_orm_order_line_item\n(order = ord.sys_id, short_description, quantity, action, mrc, location, committed_due_date)"]
    A --> C["Fulfillment Milestone Tasks\nsn_ind_tmt_orm_order_task\n(customer_order = ord.sys_id, short_description, state, closed_at)"]
    B & C -->|"Returned via GET /orders"| D["OrdersPage.tsx + Now Assist getOrders Tool"]
    E["telecomCatalog.config.ts\nORDER_DEFAULT_MILESTONES"] -.->|"Used cleanly only when 0 child order_task rows exist"| D
```

---

## 2. OOB Table-to-Field Mapping Matrix

### 2.1 Order Header (`sn_ind_tmt_orm_order`)

| Portal Field | Database Column | Notes |
| :--- | :--- | :--- |
| **Order Number** | `number` | e.g., `ORD-2026-9921` |
| **Project Title** | `short_description` | Order bundle / circuit title |
| **Order Type** | `order_type` | Direct OOB value or classified (`Macro Rollout`, `Bandwidth Upgrade`, `MACD Change`, `New Installation`) |
| **Status** | `status` / `state` | Normalized to `Completed`, `Pending Acceptance`, or `In Progress` |
| **Ordered Date** | `order_date` (fallback `sys_created_on`) | Formatted in UI |
| **Monthly Recurring Cost (`MRC`)** | `mrc` / `total_monthly_recurring_price` | Falls back to sum of `sn_ind_tmt_orm_order_line_item` MRC; displays `$X/mo` in `OrdersPage.tsx` when present |

### 2.2 Child Line Items (`sn_ind_tmt_orm_order_line_item`)

Queried via `liGr.addQuery('order', orderId)`:
- `short_description` / `offering.display_value` → Line item description
- `quantity`, `action` → Units & MACD/add action
- `mrc` / `monthly_recurring_price` / `unit_price` → Line MRC
- `location` (`cmn_location`) → Real delivery site name & `correlation_id`
- `committed_due_date` → Real Estimated Ready / target delivery date
- *Note:* If a brand-new order has 0 child line items in ServiceNow yet, `/orders` emits a clean single header item fallback so the card renders cleanly; running [`docs/scripts/seed_phase1_servicenow_data.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/docs/scripts/seed_phase1_servicenow_data.js) as `admin` populates real `sn_ind_tmt_orm_order_line_item` rows for all 10 existing Tata B2B orders.

### 2.3 Child Fulfillment Tasks (`sn_ind_tmt_orm_order_task`)

Queried via `otGr.addQuery('customer_order', orderId)`:
- `short_description` → Milestone label
- `state` → `'3'` / `'7'` (`complete`), `'2'` (`current`), `'1'` (`pending`)
- `closed_at` / `sys_updated_on` → Real completion date
- Backend computes real `progress_pct` and `stage` (`activeTaskName`) from child tasks. If 0 tasks exist yet, `servicenowApi.ts` maps `ORDER_DEFAULT_MILESTONES` from `telecomCatalog.config.ts`.
