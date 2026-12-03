# Telecom Self-Care Portal — Engineering & AI Chat TODO

## 1. Quick Bug Fixes in `servicenow_nlq_chat_operation.js` (Current POC)
- [ ] **Fix P1 Priority Regex (`isCritical`):** Replace `/p1|1|critical|.../i.test(prioArg + ' ' + issueSummaryArg)` (which matches `'1'` inside `CKT-PUN-001` or `"10 users"`) with exact priority matching (`^P1$` on `prioArg` only) and allow P1–P4 case creation instead of forcing P1/P2.
- [ ] **Stop Reporting Silent Failures as Success:**
  - `createCase`: Return an error (`created: false`) if `grNewCase.insert()` returns empty (`!newCaseSysId`).
  - `addCaseComment`, `resolveOrCloseCase`, `end_session`, `submit_csat`, `submit_feedback`: Return actual persistence status instead of swallowing errors in `try/catch` and returning `true` / `200 { success: true }`.
- [ ] **Fix LLM Failure Greeting Fallback:** If Step 1 `callNowAssist` returns `null` (`scratchpad.length === 0`), return an explicit service-unavailable / retry message instead of `"Hello ... I am your Now Assist Telecom Virtual Agent..."`.
- [ ] **Remove Data Mutation in `cleanText`:** Stop rewriting `"ServiceNow"` -> `"Assurance Platform"` and stripping `"undefined"` from real customer/KB data; fix prompt instructions instead.
- [ ] **Fix `lastRecords` Overwrite & Loop Dedup:** Key cards by tool rather than overwriting `lastRecords`; add `(tool + args)` fingerprint deduplication inside the `MAX_AGENT_STEPS = 4` loop; surface truncation when `loadLiveServices` (`50`) or `listCases` (`10`) hits its cap.
- [ ] **Scope `searchKnowledge`:** Restrict to customer-facing KBs, check `valid_to`, and guard against empty/stop-word-only queries returning 3 arbitrary articles.
- [ ] **Explicit Simulation Flag:** Gate the hardcoded `"Rajesh Sharma"` live-agent handoff behind an explicit `simulate` flag so it is never returned in production.

---

## 2. Pre-Production Security Hardening (Before Real Customers)
- [ ] **Authentication & Identity:** Enable `Requires Authentication: true` (OAuth / portal-minted JWT) and derive the caller's user/contact server-side—remove `body.email` and `body.user_name` identity overrides.
- [ ] **ACL Enforcement:** Replace plain `GlideRecord` with `GlideRecordSecure` (or strict contact/account ownership checks) across services, cases, and orders.
- [ ] **Interaction Ownership & State Validation:** Verify `interaction.account` matches the authenticated customer and reject closed interactions on `interaction_id` lookup.
- [ ] **Server-Side History & Policy Flags:** Persist conversation transcript server-side (stop trusting `body.history` for the deflection gate) and load `enable_*` feature flags from server-side config.
- [ ] **Write-Tool Confirmation & Guardrails:** Require a two-step server confirm token for destructive/write tools (`resolveOrCloseCase`, `updateCasePriority`).
- [ ] **XSS, CORS & Rate Limiting:** Configure ServiceNow Rate Limit Rules on `nlq-chat`, restrict CORS to the Amplify/portal origin, and sanitize markdown/HTML client-side with DOMPurify.

---

## 3. Strategic Migration: `sn_va_as_service` (Synchronous Mode) + AI Agent Studio
**Goal:** Replace the custom 1,388-line `nlq-chat` ReAct orchestrator with native ServiceNow Virtual Agent + AI Agent Studio while keeping a synchronous request/response UX for the React/Amplify frontend.

### Verified Already Active on Instance
- **REST API:** `VA Bot Integration` (`namespace: sn_va_as_service`, `service_id: bot`, `POST /api/sn_va_as_service/bot/integration`)
- **Provider Applications (`sys_cs_provider_application`):** `VA Bot to Bot Provider Application`, `sn_skill_builder.AutoChatNAVABotToBot`
- **AI Agent Studio:** `sn_aia_agent` (`23+` agents, `nap_and_va` channel) & `sn_aia_usecase` (`20+` agentic workflows)

### Implementation Checklist
- [ ] **Configure Synchronous Channel (`synchronous_chat`):**
  - Create/configure a dedicated `sys_cs_provider_application` record (under `VA Bot to Bot Provider` / custom message channel) with **synchronous chat (`synchronous_chat`) enabled** and proper message authentication/transformers.
  - Verify `POST /api/sn_va_as_service/bot/integration` returns Virtual Agent / AI Agent replies **synchronously in the HTTP response body** (eliminating the need to host an external callback webhook for bot turns).
- [ ] **Build Telecom Self-Care AI Agent & Use Case in AI Agent Studio:**
  - Create dedicated `sn_aia_agent` + `sn_aia_usecase` (`channel: nap_and_va`) wired to `sn_install_base_sold_product`, `sn_customerservice_case`, active outage checks, step-by-step diagnostics, and physical-fault escalation rules.
  - Reuse/configure native KB Q&A (with User Criteria) and `sys_cs_deflection` logging.
- [ ] **React / Amplify Chat Adapter:**
  - Map ServiceNow VA response controls (`text`, `card`, `picker`, `link`, `carousel`) to the existing portal UI cards (`service`, `case`, `order`, action pills).
- [ ] **Plan Live Agent Handoff Caveat:**
  - Synchronous mode solves **bot / AI Agent turns**. When a conversation escalates to a **human Live Agent** in Agent Workspace, human replies are inherently asynchronous—decide between:
    1. Short-polling / lightweight webhook for live-agent turns only, **or**
    2. Embedding ServiceNow Enhanced Chat in an iframe (with ServiceNow CSP & `SameSite` cookie headers configured for the Amplify domain).

---

## 4. Curated Takeaways from Reviewer 1 (`v2 - hardened`) & Reviewer 2 (`[FIX 1]`–`[FIX 9]`)
Note of what to **take**, what to **modify for our portal**, and what to **leave out**:

### Take (High Value, Safe for Our Portal)
- **From Reviewer 1:**
  - `parsePriority` (exact `^P?([1-4])$` matching + P1–P4 support instead of `/p1|1|.../i` matching `CKT-PUN-001`).
  - Real persistence checks on `createCase` (`!newId`), `addCaseComment`, `resolveOrCloseCase`, `end_session`, `submit_csat`, `submit_feedback` (stop returning `true` when DB write fails).
  - Explicit `llmFailed` degraded-mode message when Step 1 `callNowAssist` returns `null` (instead of greeting fallback).
  - `recordsBySource` + `records_source` so parallel tool calls never overwrite `lastRecords` and show the wrong UI cards.
  - `resolveAsset` (exact number -> exact name -> unique partial, returning ambiguity instead of guessing).
  - `GlideAggregate` for accurate `total_count` + `truncated` indicator when `loadLiveServices` / `listCases` hit caps.
  - Code-level `(tool + args)` fingerprint deduplication in the `MAX_AGENT_STEPS = 4` loop.
  - `searchKnowledge` `valid_to` check + non-empty/non-stop-word query guard + `kb_url_template`.
  - Dynamic `sys_choice` lookup for `Resolved` state + `resolution_notes` / `close_notes`.
  - `runDiagnostics` FlowAPI subflow hook + `handoff_mode` (`none | live | simulate`) property.
- **From Reviewer 2:**
  - `[FIX 2]` `OneExtendUtil.executeSecure` preference with fallback to `execute` (test signature on instance first).
  - `[FIX 7]/[FIX 9]` Inline `[1]`, `[2]` citations + structured `citations[]` array (`kb | case | service | order`).
  - `[FIX 1]` `STARTSWITH` on interaction `short_description` (until `u_nlq_chat_turn` is added).

### Modify for Our Needs
- **Auth & Identity (`gs.getSession().isLoggedIn()`):** Keep `user_name` lookup for the current cross-origin Amplify POC, then switch to OAuth/JWT (`gs.getUserID()`) when moving to production.
- **Confirm-Before-Write (`u_nlq_chat_turn` + `confirm_action`):** Adopt for production write safety (`createCase`, `addCaseComment`, `resolveOrCloseCase`, `requestEscalation`), but build the React Confirm/Cancel card + create `u_nlq_chat_turn` before enabling fail-closed mode.
- **`GlideRecordSecure` on CSM Writes:** Keep `GlideRecordSecure` for reads, but verify/adjust CSM ACLs before using `sgr('sn_customerservice_case')` for writes (`priority`, `impact`, `urgency`, `state`, `escalation`), otherwise portal contacts may get silent ACL rejections.
- **`cmdb_ci_service` lookup & error logging:** Keep `CONTAINS` (not exact `name`) when matching `cmdb_ci_service` by circuit number, and log `gc.getLastErrorMessage()` on failed inserts.
- **`searchKnowledge` `kb_base_ids`:** Ensure `nlq_chat.allow_any_kb = true` (or populate `nlq_chat.kb_base_ids`) on deployment so KB search isn't silently disabled.

### Leave Out
- **Reviewer 2 `[FIX 5]` (`tools_trace` as `object[]`):** Keep `tools_trace` as `string[]` (matching Reviewer 1 & current React UI) to avoid breaking frontend display.
- **Reviewer 2's remaining v1 code:** Do not use Reviewer 2 as the base script because it retains all P0 security gaps and key P1 bugs (`isCritical` regex, silent write failures, `lastRecords` overwrite).

