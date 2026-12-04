# Native Now Assist AI Agent (`sn_aia`) + Bot-to-Bot Implementation Plan (`AI_AGENT_BOT_TO_BOT_PLAN.md`)

> [!IMPORTANT]
> **Target Instance**: `https://tataamericaintlcorpdemo3.service-now.com`
> **Target Portal**: `proactive-selfcare-portal` (React 19 + Vite + Tailwind CSS on AWS Amplify)
> **Architectural Mandate**: Replace rigid scripted `sys_cs_topic` flows (`servicenow-scripts/setup_now_assist_va_and_telecom_topics.js` is **RETIRED**) with **ServiceNow's native Now Assist AI Agent Orchestrator (`sn_aia_usecase` + `sn_aia_team` + `sn_aia_agent` + `sn_aia_tool`)** exposed to our isolated synchronous Bot-to-Bot channel (`B2B Telecom Sync Bot Channel`, `4e82a8272bb4db1016f8f0aef291bf31`, `appInboundId: "b2b_telecom_sync_portal"`).
> **Zero-Impact Constraints**:
> 1. **DO NOT** touch [`servicenow_nlq_chat_operation.js`](file:///c:/Code/vscodeworkspace/proactive-selfservice-portal/servicenow_nlq_chat_operation.js) (`/nlq-chat`, Bottom-Right Personal Assistant) — zero diff required.
> 2. **DO NOT** modify any OOB read-only `sn_aia_*` templates, shared OOB `"Bot to Bot"` channel (`51cdaa4c53a710105893ddeeff7b129c`), shared `"VA Bot to Bot Provider"` (`d6eadc7a53301010ad77ddeeff7b124a`), or shared default `sys_cs_context_profile`.
> 3. **NEVER** run `git commit` unless explicitly instructed by the user.

---

## 1. Read-Only Live Instance Audit (`tataamericaintlcorpdemo3`) & Reuse/Clone Strategy

### 1.1 Audited OOB AI Agentic Workflows (`sn_aia_usecase`)

| Record Name | `sys_id` | Scope | Live State | Action in Plan |
| :--- | :--- | :--- | :--- | :--- |
| **Smart Actions for Telecom** | `4829f22393fc4b90500bfa4ea903d6b0` | `AI Agents for Telecommunications, Media and Technology` (`5352885a33b35210e30896382e5c7b6d`) | `record_type=template`, `execution_mode=copilot`, `applicability_script=return false`, Team `7769f2a393fc4b90500bfa4ea903d6cf` | **DO NOT MODIFY.** Use as architectural reference; create isolated custom `sn_aia_usecase` (`"B2B Telecom Self-Care Agentic Workflow"`, `record_type=custom`, `global` scope) with conversational `applicability_script`. |
| **Test and repair telecom service Issues** | `8f3a70ae835f12102a3cd8f8d22bc0d7` | TMT (`5352885a33b35210e30896382e5c7b6d`) | Backend task-triggered test/repair workflow | **DO NOT MODIFY.** Not customer-facing chat. |
| **Create a Case** | `20bbcded1b127ed0a8e3a937b04bcb27` | `Global` | `record_type=custom`, `execution_mode=copilot` | **DO NOT MODIFY.** Reference schema for custom Global `sn_aia_usecase`. |
| **Triage cases** | `858c283a2b63d210f980f0aef291bf0d` | CSM AI agent collection (`4c6db5bdff6b52106b89ffffffffff9f`) | Background email/case triage (`AI Agent Background` channel) | **DO NOT MODIFY.** |

### 1.2 Audited OOB AI Agents (`sn_aia_agent`)

| Record Name | `sys_id` | Scope | Live State | Action in Plan |
| :--- | :--- | :--- | :--- | :--- |
| **Telecom Smart Actions Agent** | `f79e577193b40b50500bfa4ea903d656` | TMT | `record_type=template`, attached to Team `7769f2a393fc4b90500bfa4ea903d6cf` with 8 `autopilot` tools | **DO NOT MODIFY.** Create custom `"B2B Telecom Self-Care AI Agent"` (`global` scope) reusing its `account_sys_id`-compatible tools + our 10 atomic self-care tools + full reasoning instructions ported from `servicenow_nlq_chat_operation.js`. |
| **Telecom customer support AI agent** | `58481977fb2ebe90c48ff80f6eefdcd3` | TMT | Voice phone broadband agent | **DO NOT MODIFY.** Voice-specific. |
| **Case Status / Create / Update Case Voice Agents** | `0ba92c6e2f7e7690fa1de71bcfa4e309`, `5d78a4ea2f7e7690fa1de71bcfa4e3db`, `78a728dc3b8143d0253260e0c5e45ae7` | CSM AI agent collection | Voice channel agents | **DO NOT MODIFY.** Voice-specific. |
| **On demand service tester / Service repair V2** | `93054fd72fdeb21046c09f4fafa4e32a`, `3c3ac7932f12f21046c09f4fafa4e36b` | TMT | Autonomous backend task agents | **DO NOT MODIFY.** |

### 1.3 Audited OOB Tools (`sn_aia_tool`) & Reuse Matrix

| OOB Tool Name | `sys_id` | Type | Input Schema | Decision |
| :--- | :--- | :--- | :--- | :--- |
| **CheckProductInventory** | `8dd0afb593b40b50500bfa4ea903d697` | Script | `account_sys_id`, `consumer_sys_id` | **REUSE** directly via `sn_aia_agent_tool_m2m` (`autopilot`) + pair with `b2b_get_installed_services` for outage/case status correlation. |
| **CheckDuplicateCases** | `c1d0afb593b40b50500bfa4ea903d6ab` | Script | `account_sys_id`, `consumer_sys_id` | **REUSE** directly via `sn_aia_agent_tool_m2m` (`autopilot`) for duplicate case check. |
| **CheckOpenIncidents** | `0dd0efb593b40b50500bfa4ea903d619` | Script | `account_sys_id`, `consumer_sys_id` | **REUSE** directly via `sn_aia_agent_tool_m2m` (`autopilot`) for network incident correlation. |
| **CheckOpenAlerts** | `cdd0efb593b40b50500bfa4ea903d60d` | Script | `account_sys_id`, `consumer_sys_id` | **REUSE** directly via `sn_aia_agent_tool_m2m` (`autopilot`) for AIOps/telemetry alert correlation. |
| **CheckOpenWorkOrders** | `49d0efb593b40b50500bfa4ea903d63e` | Script | `account_sys_id`, `consumer_sys_id` | **REUSE** directly via `sn_aia_agent_tool_m2m` (`autopilot`) for field dispatch visibility. |
| **CheckOutstandingBilling** | `51d0afb593b40b50500bfa4ea903d657` | Script | `account_sys_id`, `consumer_sys_id` | **REUSE** directly via `sn_aia_agent_tool_m2m` (`autopilot`). |
| **GetRecordContext** | `7cd0afb593b40b50500bfa4ea903d686` | Script | `record_sys_id` (mandatory), `record_table` (mandatory) | **SKIP (DO NOT REUSE).** Requires Workspace record trigger; replace with `b2b_resolve_portal_customer_context` reading Bot-to-Bot `contextVariables` (`email`, `user_name`, `account_id`). |

### 1.4 Legacy Script Retirement
- **RETIRE**: Delete [`servicenow-scripts/setup_now_assist_va_and_telecom_topics.js`](file:///c:/Code/vscodeworkspace/proactive-selfservice-portal/servicenow-scripts/setup_now_assist_va_and_telecom_topics.js). The provisioning script in Part A automatically deactivates any static `B2B Telecom: ...` `sys_cs_topic` records (`Service & Circuit Health`, `Active Cases & SLA`, `Guided Troubleshooting & Deflection`, `Provisioning Orders & Milestones`) so they NEVER intercept utterances away from the Now Assist AI Agent Orchestrator, while keeping ONLY native **Live Agent Support** (`vaSystem.connectToAgent()`) active for AWA transfer.

---

## 2. Exact File Inventory for Execution Model

| Action | File Path | Exact Purpose |
| :--- | :--- | :--- |
| **UNTOUCHED** | [`servicenow_nlq_chat_operation.js`](file:///c:/Code/vscodeworkspace/proactive-selfservice-portal/servicenow_nlq_chat_operation.js) | Bottom-Right Personal Assistant (`/nlq-chat`). **ZERO EDITS ALLOWED.** |
| **RETIRE** | `servicenow-scripts/setup_now_assist_va_and_telecom_topics.js` | Deleted — replaced with native `sn_aia` script below. |
| **CREATE** | `AI_AGENT_BOT_TO_BOT_PLAN.md` & `servicenow-scripts/setup_telecom_ai_agents.js` | Complete `Global` Background Script (Part A) provisioning `sn_aia_usecase`, `sn_aia_team`, `sn_aia_team_member`, `sn_aia_agent`, `sn_aia_agent_config`, 10 atomic `sn_aia_tool` records + 6 reused OOB TMT tools (`sn_aia_agent_tool_m2m`), isolated `sys_cs_context_profile`, and channel bindings. |
| **MODIFY** | [`servicenow_bot_to_bot_chat_operation.js`](file:///c:/Code/vscodeworkspace/proactive-selfservice-portal/servicenow_bot_to_bot_chat_operation.js) + live `sys_ws_operation` (`0b8565b32b389b10c4d0f7d54391bf43`) | Add `account_sys_id` & `contact_sys_id` to `contextVariables` (lines 189–196), raise `rm.setHttpTimeout(45000)` (line 214), and add `NavigationCard` / `cardFields` normalization (Part B.1). |
| **VERIFY** | [`src/components/ServiceNowBotToBotPremiumChat.tsx`](file:///c:/Code/vscodeworkspace/proactive-selfservice-portal/src/components/ServiceNowBotToBotPremiumChat.tsx) | Already includes Markdown tables, `Picker`, `OutputCard`, `GroupedParts`, `Table`, typing indicator, unread badge, CSAT, and seamless auto-handshake (Part B.2). |

---

## 3. Part A — ServiceNow AI Agent Studio Provisioning Script (`servicenow-scripts/setup_telecom_ai_agents.js`)

Create `servicenow-scripts/setup_telecom_ai_agents.js` as a `Global` Background Script that:
1. Deactivates any legacy static `B2B Telecom:*` `sys_cs_topic` records (keeping only native Live Agent Support / `vaSystem.connectToAgent()`).
2. Creates/updates 10 atomic tenant-scoped `sn_aia_tool` (`type = 'script'`) records (`b2b_resolve_portal_customer_context`, `b2b_get_installed_services`, `b2b_list_open_cases`, `b2b_get_case_details`, `b2b_search_telecom_kb`, `b2b_get_fulfillment_orders`, `b2b_create_support_case`, `b2b_add_case_comment`, `b2b_update_case_priority`, `b2b_resolve_case_or_log_deflection`).
3. Creates/updates custom `sn_aia_agent` (`"B2B Telecom Self-Care AI Agent"`, `record_type = 'custom'`) + `sn_aia_agent_config` (`active = true`, `public = true`) and attaches all 10 custom tools + 6 reusable OOB TMT tools (`sn_aia_agent_tool_m2m`, `execution_mode = 'autopilot'`).
4. Creates/updates `sn_aia_team` (`"B2B Telecom Self-Care Team"`), `sn_aia_team_member`, and `sn_aia_usecase` (`"B2B Telecom Self-Care Agentic Workflow"`, `record_type = 'custom'`, `execution_mode = 'copilot'`, `applicability_script = return true`).
5. Binds the workflow to our isolated assistant `"B2B Telecom Sync Bot Assistant"` (`sys_cs_context_profile`, `is_default = false`, `now_assist_enabled = true`, `llm_enabled = true`, `channels = '4e82a8272bb4db1016f8f0aef291bf31'`) and `sn_aia_trigger_configuration` scoped exclusively to `4e82a8272bb4db1016f8f0aef291bf31`.

---

## 4. Part B — Exact Proxy & React Diffs

1. **`servicenow_bot_to_bot_chat_operation.js` + Live `sys_ws_operation` (`0b8565b32b389b10c4d0f7d54391bf43`)**:
   - Add `account_sys_id: accountSysId` and `contact_sys_id: contactSysId || userSysId` inside `contextVariables`.
   - Raise `rm.setHttpTimeout(45000)` for multi-step AI Agent Orchestrator planning & tool execution.
   - Extend card normalization to handle `OutputCard`, `Card`, and `NavigationCard` (`item.cardFields || item.fields || []`).
2. **`src/components/ServiceNowBotToBotPremiumChat.tsx`**: Already supports Markdown tables, `Picker`, `OutputCard`, `GroupedParts`, `Table`, `OutputLink`, `Image`, seamless Turn-1 auto-handshake, typing indicator, unread badge, CSAT, and `.txt` transcript export.
3. **`servicenow_nlq_chat_operation.js`**: **ZERO modifications.**

---

## 5. Part C — Exact Verification Suite (`goutam.hazra@tataglobal.com`)

After executing `servicenow-scripts/setup_telecom_ai_agents.js` in ServiceNow **Scripts - Background** (`Global`) and confirming `"B2B Telecom Self-Care Agentic Workflow"` is enabled under **Now Assist Admin → Virtual Agent → Assistants → B2B Telecom Sync Bot Assistant**:

```bash
node -e "
const URL = 'https://tataamericaintlcorpdemo3.service-now.com/api/sn_itsm_gen_ai/b2c_telecom_selfcare/bot_to_bot_chat';
const USER = { email: 'goutam.hazra@tataglobal.com', user_name: 'goutam.hazra' };

async function ask(msg, session) {
  const res = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      action: session ? 'send_message' : 'start_conversation',
      message: msg,
      ...(session ? { client_session_id: session.client_session_id, now_session_id: session.now_session_id } : {}),
      ...USER
    })
  });
  const data = await res.json();
  return { status: res.status, result: data.result || data };
}

(async () => {
  const hs = await ask('Hi');
  console.log('HANDSHAKE:', hs.status, 'now_session_id=', hs.result.now_session_id);
  const sess = { client_session_id: hs.result.client_session_id, now_session_id: hs.result.now_session_id };

  for (const p of [
    'Show my active services and circuit health',
    'Summary of open cases',
    'Track my orders',
    'Troubleshoot my circuit'
  ]) {
    const r = await ask(p, sess);
    const text = (r.result.controls || []).map(c => c.text || c.label || c.title || c.uiType).join(' | ');
    console.log('\nPROMPT:', p, '\nHTTP:', r.status, '| DURATION:', r.result.duration_ms + 'ms');
    console.log('REPLY:', text.slice(0, 500));
  }
})();
"
```
