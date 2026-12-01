# Comprehensive End-to-End (E2E) Test Scenarios — B2B Telecom Selfcare Portal

> **Purpose:** Master QA & E2E verification suite covering every portal page, Now Assist agentic chat workflow, ServiceNow table persistence, live UI synchronization, preferences toggles, responsive viewports, and edge/negative cases.

---

## 1. Authentication & Session Lifecycle

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **AUTH-01** | Valid Login | Sign in via `AuthenticationModal` with valid ServiceNow user credentials. | User name, account (`Tata B2B Enterprise Services`), and avatar initials (`GH`) appear in `TopHeaderBar`; `sn_user_sys_id`, `sn_account_sys_id`, `sn_username` stored in session/local storage. |
| **AUTH-02** | Page Refresh Persistence | Refresh browser mid-session across any page (`/cases`, `/create-case`, active chat). | User remains authenticated; active cases, services, and chat transcript persist without losing state. |
| **AUTH-03** | Logout & Re-login | Sign out and sign back in. | Session cleared cleanly; no stale data from previous session leaks. |

---

## 2. Overview Dashboard (`OverviewDashboard.tsx`)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **DASH-01** | Dynamic Greeting & KPIs | Load Dashboard at different times of day. | Greeting matches local time (`Good morning/afternoon/evening`); KPI cards show live counts with uniform `min-h-[110px]` height and shimmer skeletons during load. |
| **DASH-02** | Context Intelligence Alerts | Inspect degraded circuit alert banner. | Shows clean location badge (no stray `"· "` prefix), active fault case number (`CSxxxxxxx`), and derived compliance percentage. |
| **DASH-03** | Quick Actions | Click quick links to Services Hub, Support Center, or Ask Now Assist. | Navigates cleanly to target view or opens Now Assist with contextual payload. |

---

## 3. Services Hub (`MyServicesPage.tsx`)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **SVC-01** | Full Installed Base Count | Load Services Hub and verify asset count. | All 25+ live assets from `sn_install_base_sold_product` load across Core WAN, Fiber DIA, Voice & SIP, and Mobile Fleet. |
| **SVC-02** | Domain Tabs & Search | Filter by domain tab and search by circuit ID (`CKT-BLR-SD-01`, `MOB-LINE-105`) or site. | List updates immediately; clearing search restores full domain list. |
| **SVC-03** | Table Overflow & Actions | Inspect WAN table at `1366×768`. | 7-column table fits container width with `0px` horizontal overflow; **Ask Now Assist** (`Sparkles`) and **Raise Case** buttons are fully visible. |
| **SVC-04** | Compact Viewport Auto-Switch | Resize viewport to `<1024px` (Tablet `768×1024` and Mobile `390×844`). | Automatically switches to card layout; view-mode toggle hidden `<lg`. |

---

## 4. Create Support Case (`CreateCasePage.tsx`)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **CRT-01** | Full-Width Consistent Layout | Open **Create Case** from Top Header or Support Center. | Matches portal full width (`lg:grid-cols-12`, no narrow `max-w-4xl` blank margins); Contact Info & NOC Assurance Dispatch card visible on right. |
| **CRT-02** | Searchable Asset Picker (All 25+) | Filter domain tabs and type in `Search ID, name, or site...`. | All 25+ assets + `General Enterprise Account / Billing Support` are accessible in the scrollable radio list (not truncated to 20 rows by native `<select>`). |
| **CRT-03** | No Customer Severity/Category | Inspect form fields. | No `P1–P4` severity cards, no Issue Category box, and no Proactive Autofill banner. Backend assigns category & priority automatically. |
| **CRT-04** | Case Creation + Attachment Upload | Select `MOB-LINE-105`, enter `Case Summary`, leave `Description` blank (or fill), attach a `.png`/`.txt`/`.pdf` file, click **Submit Support Case**. | Case created in `sn_customerservice_case` (`CSxxxxxxx`); file uploaded to `sys_attachment` for that case `sys_id`; confirmation screen shows Case Number & Incident Reference. |
| **CRT-05** | Cancel Button & Error State | Verify **Cancel** button visibility and test failed API submission. | **Cancel** button is clearly legible (`outline` on light card, no white-on-white box); failed POST shows inline red error banner. |

---

## 5. Support Center & Case Details (`ActiveCasesPage.tsx` & `ActiveCaseDetailPage.tsx`)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **CASE-01** | Active & Closed Tabs | Switch between Active Cases and Closed Cases; filter by status/priority. | All live cases render cleanly without `undefined`/`null` text or 32-char `sys_id` strings in Service ID column. |
| **CASE-02** | Attachments Visibility & Download | Open a case created with an attachment (from CRT-04). | **Attachments** card displays file name, KB size, MIME type, and working **Download** link from ServiceNow `sys_attachment`. |
| **CASE-03** | Deduplicated Conversation History | Open a newly created case where `Description` was left blank or filled. | `Conversation & Case History` shows **no** doubled `X\n\nX` text, **no** duplicate `initialized` / `reported` local+backend cards, and **no** noisy `Contact: ... Service: ...` customer comment. |
| **CASE-04** | Live `task_sla` Display | Open a case with an active `task_sla` record AND a case with 0 `task_sla` records. | With `task_sla`: displays real SLA name, stage, remaining/planned end time, elapsed %. Without `task_sla`: displays `"No active SLA attached"` (no hardcoded `2 Hours (Standard)` or `72%`). |
| **CASE-05** | Post Update / Add Comment | Type an update in `Post Update / Add Comment`, toggle `Mark as Urgent Update`, click **Post Update**. | Comment persists to ServiceNow `sys_journal_field` and appears immediately in `Conversation & Case History`. |
| **CASE-06** | Escalate to P1 & Confirm Closure | Click **Escalate to P1**, then later **Confirm & Close Case**. | Priority updates to `P1` in UI & ServiceNow; closure moves case to `Closed` state (`6`/`7`) and archives it to Closed Cases. |

---

## 6. Now Assist Agentic Chat (`ServiceNowAutonomousNLQChat.tsx`)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **CHAT-01** | Header & `interaction` ID | Open Now Assist chat and send first message. | Header shows `Session IMSxxxxxxx · Connected` **once** (no duplicate `IMS` pill); record created in ServiceNow `interaction` table. |
| **CHAT-02** | Dynamic Asset Disambiguation | Send: *"My internet is slow, please help"* without naming a circuit/SIM. | Backend returns `ui_mode: "asset_picker"` with clickable candidate assets from `sn_install_base_sold_product` before troubleshooting or creating a case. |
| **CHAT-03** | One-Step-at-a-Time Deflection | Select an asset and report symptoms. | Agent checks outages first, then guides **one diagnostic step at a time** (`ui_mode: "deflection_prompt"`). If resolved, logs `sys_cs_deflection` record. |
| **CHAT-04** | Case Continuation & Action Pills | Open Now Assist from a specific case (`CS0001290`) or ask about it. | Context banner shows `Ticket CS0001290`; `case_actions` pills render (`Add an update`, `Escalate`, `Resolve`). |
| **CHAT-05** | Priority Upgrade Sync (Chat ↔ Details) | While viewing `CS0001290` Details (`P3`), ask Now Assist: *"Can you upgrade the priority to P2?"*. | Agent invokes `updateCasePriority` tool, updates `sn_customerservice_case.priority = 2` in ServiceNow, replies confirming `P2`, **and** `ActiveCaseDetailPage` updates live from `Priority P3` → `Priority P2`. |
| **CHAT-06** | Add Update via Chat Sync | Ask Now Assist: *"Add an update to CS0001290 saying speed is still 1 Mbps"*. | Agent invokes `addCaseComment`, posts to `sys_journal_field`, and `Conversation & Case History` on `ActiveCaseDetailPage` updates live. |
| **CHAT-07** | No Generic Empty Fallback | Send follow-up: *"I am still facing the same issue, no improvement at all. Need immediate assistance"*. | Agent returns a meaningful contextual response (escalate/update/live agent options) — **never** `"Your request has been processed."`. |
| **CHAT-08** | Live Agent Handoff | Ask: *"Escalate to a live agent"*. | Triggers `handoffToLiveAgent` with GenAI summary card (`ui_mode: "live_handoff"`). |
| **CHAT-09** | End Chat & CSAT | Click **End Chat** and submit a 1–5 star CSAT rating. | Updates `interaction` record state to `closed_complete` with CSAT score. |
| **CHAT-10** | Feedback Thumbs Up/Down | Click thumbs up or thumbs down on an assistant message. | Persists to `sys_gen_ai_feedback` and shows active state (28×28px touch target). |
| **CHAT-11** | Extreme Inputs & Network Retry | Test 2000-char limit, XSS (`<script>alert(1)</script>`), and offline mode. | Counter warns at `>=1600/2000`, `maxLength=2000` enforced, XSS stripped safely, offline mode shows rose retry card with working **Retry** button. |

---

## 7. Now Assist AI Preferences (`ProfilePreferencesPage.tsx`)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **PREF-01** | Master Toggle OFF → ON | Turn **Now Assist AI Master Switch** OFF, refresh page, inspect FAB & Chat. | Toggle persists across refresh; FAB & chat header show Disabled state; chat input & send button are disabled; turning ON restores full functionality. |
| **PREF-02** | Granular Feature Toggles | Toggle `Self-Service Deflection`, `Dynamic Asset Disambiguation`, `Inline Cards`, `Interaction Tracking`, `Live Agent Handoff`. | Backend respects flags (`enable_deflection`, `enable_disambiguation`, `enable_inline_cards`, `enable_interaction_tracking`, `enable_live_agent`). |

---

## 8. Other Portal Pages (Orders, Billing, Account & Sites, Notifications)

| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| **ORD-01** | Orders Page | Open **Orders**, filter, and click **Request New Service**. | Button label clean (no leading `+`); live orders render cleanly. |
| **BILL-01** | Billing Currency (GBP) | Open **Billing & Invoices** and open Payment Method modal. | All amounts formatted in **GBP (`£`)**; bank transfer options show **CHAPS/BACS (GBP)** (no `USD`/`ACH`). |
| **ACCT-01** | Account & Sites | Open **Account & Sites**. | Displays contract tier, site list, and account team details cleanly across viewports. |
| **NOTIF-01** | Notifications | Open **Notifications** and filter/mark read. | Unread badge count in header updates accurately. |

---

## 9. Responsive & Accessibility Checklist

| ID | Check | Viewports | Pass Criteria |
| :--- | :--- | :--- | :--- |
| **A11Y-01** | Zero Horizontal Overflow | `1366×768`, `768×1024`, `390×844` | `document.documentElement.scrollWidth <= window.innerWidth` on all pages. |
| **A11Y-02** | Keyboard & Focus Rings | Desktop | All buttons, links, switches (`aria-checked`), and dialog (`role="dialog" aria-modal="true"`) show visible `:focus-visible` rings. |
| **A11Y-03** | Color & Contrast | All pages | Deep Navy `#092E4C` + Teal `#0D9488` for portal CTAs; Indigo `#4F52BD` reserved for Now Assist AI badges; `0` console errors. |

---

## 10. ServiceNow Database Verification Checklist

After running E2E scenarios, verify live records in ServiceNow:
- `sn_customerservice_case`: Case created, `priority` updated via chat, `state` updated on closure.
- `sys_attachment`: Uploaded file linked to `table_sys_id = case.sys_id`.
- `sys_journal_field`: Customer updates & priority audit notes persisted cleanly without duplicates.
- `task_sla`: Matches SLA card on Case Details (or empty when none attached).
- `interaction`: Active `IMSxxxxxxx` created on chat start, closed with CSAT on **End Chat**.
- `sys_gen_ai_feedback`: Thumbs up/down feedback persisted.
- `sys_cs_deflection`: Deflection record logged when troubleshooting resolves an issue.
