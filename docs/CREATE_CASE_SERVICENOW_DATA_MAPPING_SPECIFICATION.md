# Create Support Case — ServiceNow Data Architecture & Mapping Specification

**Document Control:**
- **Document Version:** 3.0.0 (Multi-User OOB TSM + Explicit Severity Selector)
- **Target Instance:** `https://tataamericaintlcorpdemo3.service-now.com`
- **Primary Endpoint:** `POST /api/taair/b2b_auth_api/create_case` ([`servicenow_create_case_tsm.js`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/servicenow_create_case_tsm.js))
- **Frontend Component:** [`src/components/Pages/CreateCasePage.tsx`](file:///C:/Code/vscodeworkspace/telecom-selfcare-portal-v2/src/components/Pages/CreateCasePage.tsx)

---

## 1. Transaction Flow & Multi-User Resolution

Any authenticated Tata B2B user (`goutam.hazra`, `anish.kutti`, or any future user under `customer_account`) can create support cases scoped cleanly to their enterprise account:
1. Backend resolves caller from **`sys_user` (`user_name`/`email` → `company`)** OR **`customer_contact` (`account`)** and **fails closed (`HTTP 403`)** if no account is linked.
2. When a user exists in `customer_contact`, `sn_customerservice_case.contact` is set; when a user exists natively in `sys_user` (such as `anish.kutti`), `sn_customerservice_case.opened_by` is set along with `account` and requester details in `work_notes`.
3. `sold_product` (`sn_install_base_sold_product.sys_id`) and `cmdb_ci` (`cmdb_ci_service`) are linked automatically.
4. Any attached files upload via `/api/now/attachment/file` into `sys_attachment` linked to `table_sys_id = case.sys_id`.

---

## 2. Form Field → OOB ServiceNow Column Matrix (`0` Custom Columns)

| UI Form Element | Payload Key | ServiceNow Table | OOB Column | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Select Telecom Asset** | `serviceId`, `soldProductSysId` | `sn_customerservice_case` | `sold_product`, `cmdb_ci` | Searchable list of all live `portalData.servicesList` assets + `GENERAL-ACCT` |
| **Case Summary / Symptom \*** | `subject` | `sn_customerservice_case` | `short_description` | Required summary |
| **Severity / Business Impact \*** | `priority` | `sn_customerservice_case` | `priority`, `impact`, `urgency` | `P1 - Critical` (`1`), `P2 - High` (`2`), `P3 - Moderate` (`3`), `P4 - Minor` (`4`) |
| **Description** | `description` | `sn_customerservice_case` | `description` | Defaults to `subject` if left concise |
| **Reporter Details** | `contactName`, `contactEmail`, `contactPhone`, `userName` | `sn_customerservice_case` | `contact` / `opened_by`, `account`, `work_notes` | Read cleanly from active `sessionStorage` / `portalData` (zero `'Goutam Hazra'` hardcodes) |
| **Issue Domain Category** | `category` | `sn_customerservice_case` | `category` | Derived cleanly (`Core WAN & Circuits`, `Fiber Broadband`, `Voice & SIP Trunks`, `Mobile Fleet & SIMs`) |
| **File Attachments** | Multipart `File` | `sys_attachment` | `table_name`, `table_sys_id`, `file_name` | Linked immediately after case `sys_id` is returned |
