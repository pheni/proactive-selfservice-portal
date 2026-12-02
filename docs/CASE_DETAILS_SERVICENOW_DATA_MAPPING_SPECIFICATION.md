# Active Case Details — ServiceNow Data Architecture & Mapping Specification

**Document Control:**
- **Document Version:** 3.0.0 (Deterministic Comment REST + Multi-User Safe Timeline)
- **Target Instance:** `https://tataamericaintlcorpdemo3.service-now.com`
- **Primary Read Endpoint:** `GET /api/taair/b2b_auth_api/cases` ([`servicenow_cases_tsm_operation.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_cases_tsm_operation.js))
- **Deterministic Comment Endpoint:** `POST /api/taair/b2b_auth_api/create_case` (`action: 'add_comment'` in [`servicenow_create_case_tsm.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_create_case_tsm.js))
- **Closure Endpoint:** `POST /api/taair/b2b_auth_api/confirm_restoration`
- **Frontend Component:** [`src/components/Pages/ActiveCaseDetailPage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/ActiveCaseDetailPage.tsx)

---

## 1. Key Architectural Improvements

1. **Zero Write Side-Effects on `GET /cases`:** `servicenow_cases_tsm_operation.js` no longer mutates records (`gr.update()`) during `GET` reads, and resolves multi-user callers (`goutam.hazra`, `anish.kutti`, or any Tata B2B user) via `sys_user.company` or `customer_contact.account` (failing closed when unlinked).
2. **Customer-Safe Journal Filtering:** `sys_journal_field` is queried strictly with `element = 'comments'` so internal NOC `work_notes` never appear in the customer timeline.
3. **Deterministic Comment Posting (Zero LLM Latency):** `addCommentViaRest` in [`servicenowApi.ts`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/services/servicenowApi.ts) now posts `{ action: 'add_comment', case_number, comment, escalate_priority, user_name, email, contactName }` directly to `POST /api/taair/b2b_auth_api/create_case` rather than invoking `/nlq-chat`.
4. **Live Now Assist ↔ Case Detail Sync:** Any case creation, comment, priority update, or closure from [`ServiceNowAutonomousNLQChat.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/ServiceNowAutonomousNLQChat.tsx) refreshes active cases + services and emits `b2c_cases_updated` / `b2c_case_activities_updated` events.

---

## 2. UI Section → ServiceNow Table / Column Mapping

| UI Section / Element | ServiceNow Table | OOB Column / Query | Notes |
| :--- | :--- | :--- | :--- |
| **Header Badge & Summary** | `sn_customerservice_case` | `number`, `priority`, `state`, `category`, `short_description` | Scoped strictly by `account` |
| **Service & Site Metadata** | `sn_install_base_sold_product`, `cmn_location` | `sold_product` → `number`, `name`, `product_location` | Fallback matches circuit ID in text |
| **Attachments Card** | `sys_attachment` | `table_sys_id = case.sys_id` | Returns `file_name`, `size_bytes`, `content_type`, download link |
| **SLA Assurance Card** | `task_sla` | `task = case.sys_id` (`sla.name`, `stage`, `percentage`, `planned_end_time`, `business_time_left`) | Displays `"No active SLA attached"` cleanly if 0 `task_sla` rows exist |
| **Conversation & Case History** | `sys_journal_field` | `element_id = case.sys_id AND element = 'comments'` | Deduplicated chronologically; attributes logged-in user cleanly (no `'Goutam Hazra'` hardcode) |
| **Post Update / Urgent Escalate** | `sn_customerservice_case` | `comments`, optional `priority` | Handled deterministically by `POST /create_case` (`action: 'add_comment'`) |
| **Confirm Restoration & Close** | `sn_customerservice_case` | `state = '6'`, `comments`, `close_notes` | Handled by `POST /confirm_restoration` |
