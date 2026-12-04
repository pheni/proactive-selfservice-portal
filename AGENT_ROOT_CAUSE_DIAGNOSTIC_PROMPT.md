# Strictly Read-Only Root-Cause Diagnostic Prompt: Bot-to-Bot Now Assist AI Agent Identity & Skill Discovery

You are a ServiceNow & Now Assist Virtual Agent / AI Agent Orchestrator architect with ServiceNow MCP read access (`query_records`, `get_record`, `get_script_include`).

## STRICT EXECUTION RULES (NO EXCEPTIONS)
1. **STRICTLY READ-ONLY**: Do **NOT** create, update, or delete any ServiceNow records, do **NOT** run `execute_background_script` or any write tool, do **NOT** edit any workspace files, and do **NOT** run any test scripts, HTTP requests, or retry loops.
2. **USE ONLY READ TOOLS**: Use only `query_records`, `get_record`, `get_script_include`, and local file reads (e.g. `servicenow_bot_to_bot_chat_operation.js`).
3. **EVIDENCE-ONLY**: Cite only exact `sys_id`s, field values, script lines, and table records you directly observe in tool outputs.

---

## Context & Observed Symptom
We are integrating the Bottom-Left React chat (`ServiceNowBotToBotPremiumChat.tsx`) -> `POST /api/sn_itsm_gen_ai/b2c_telecom_selfcare/bot_to_bot_chat` (`servicenow_bot_to_bot_chat_operation.js`, `sys_ws_operation: 0b8565b32b389b10c4d0f7d54391bf43`) -> `B2B Telecom Sync Bot Channel` (`sys_cs_channel: 4e82a8272bb4db1016f8f0aef291bf31`) -> Now Assist in Virtual Agent (`nava`) + AI Agent Orchestrator (`B2B Telecom Self-Care Agentic Workflow`: `7d3ff53f2b70db10c4d0f7d54391bf14` / `sys_gen_ai_skill: 39ad86bf2b38db10c4d0f7d54391bf85`).

On the latest 5-turn verification run (`sys_cs_conversation: 839792bb2b7cdb10c4d0f7d54391bf84`, `interaction: 8b9792bb2b7cdb10c4d0f7d54391bfd6`, `model_type: llm`):
- `_skill_results.meta.additionalContext.user_attributes.data.profile.user_sys_id` resolved to **`5136503cc611227c0183e96598c4f706`** (`guest`, with `user_name: null`) instead of the caller (`Goutam Hazra`).
- `applicable_skills` contained only `["1557a41677c63110f9b9f8fb8c5a99a3"]` (`Now Assist Live Agent`), excluding `39ad86bf2b38db10c4d0f7d54391bf85` (`B2B Telecom Self-Care Agentic Workflow`) and `6dd052732bb8db10c4d0f7d54391bf26` (`B2B Telecom Self-Care AI Agent`).
- `sn_aia_execution_plan` had `0` records, and all 4 domain prompts hit `Now Assist - Fallback`.

Meanwhile, a working Bot-to-Bot LLM session already exists on the same instance:
- **`sys_cs_conversation: d1d054302b1cd71016f8f0aef291bf43`** (`IMS0058275`, user `Carlos Mendoza`: `4943760c2b664b1016f8f0aef291bfb7`, `AutoChatBotToBot`: `1ecd0503b7d822104671d94ece11a9bf`).

---

## Required Read-Only Investigation Steps

Perform a side-by-side comparison of our failed session (`839792bb2b7cdb10c4d0f7d54391bf84`) vs. the working session (`d1d054302b1cd71016f8f0aef291bf43` / `IMS0058275`) across these exact 3 areas:

### 1. `sys_cs_channel_user_profile` & `sys_cs_consumer` Identity Records
- Query `sys_cs_conversation` for both `839792bb2b7cdb10c4d0f7d54391bf84` and `d1d054302b1cd71016f8f0aef291bf43` (check `consumer`, `device_type`, and decompressed `context` if needed).
- Query `sys_cs_consumer` and `sys_cs_channel_user_profile` (and `sys_cs_channel_user_id_mapping`) linked to both conversations.
- Report the exact `channel_user_id`, `user_table`, `user_document`, `user_id`, `channel_user_profile`, and `consumer_account` values stored on Turn 1 for both sessions, and identify why `839792bb2b7cdb10c4d0f7d54391bf84` resolved to `guest` (`5136503cc611227c0183e96598c4f706`) while `d1d054302b1cd71016f8f0aef291bf43` resolved to `Carlos Mendoza` (`4943760c2b664b1016f8f0aef291bfb7`).

### 2. Inbound `b2bPayload` & `SilentHandshake` User Resolution Path
- Read `servicenow_bot_to_bot_chat_operation.js` (`sys_ws_operation: 0b8565b32b389b10c4d0f7d54391bf43`) and inspect the exact inbound `b2bPayload` it sends to the Bot-to-Bot endpoint.
- Inspect the working Bot-to-Bot inbound payload / subflow / script includes used by `IMS0058275` (`AutoChatBotToBot`: `1ecd0503b7d822104671d94ece11a9bf`, `VA Bot to Bot Provider`: `d6eadc7a53301010ad77ddeeff7b124a`) vs our provider (`B2B Telecom Sync Bot Provider`: `c282a8272bb4db1016f8f0aef291bf93`, `sys_cs_provider_application`: `0282a8272bb4db1016f8f0aef291bfd1`):
  - Specifically check `virtual_agent__bot_to_bot_auto_link_account`, `VABotToBotRestMessageHandler`, `CustomAdapterRequestProcessor`, and `sys_cs_provider` / `sys_cs_provider_application` / `sys_cs_custom_adapter_property` settings.
  - Determine exactly how `userId`, `emailId`, `clientVariables`, `contextVariables`, or provider/channel settings populate `user_attributes.data.profile.user_sys_id` during `SilentHandshake` (and whether `gs.getUserID()` / `LiveAgent_user_id` / `sys_cs_consumer.user_id` is what Now Assist `ROUTER_DECISION` actually reads).

### 3. Why `applicable_skills` Excluded `39ad86bf2b38db10c4d0f7d54391bf85`
- Inspect `sys_cs_context_profile` (`4a3ff53f2b70db10c4d0f7d54391bfb6`), `sys_cs_context_profile_skill`, `sys_gen_ai_skill` (`39ad86bf2b38db10c4d0f7d54391bf85`, `6dd052732bb8db10c4d0f7d54391bf26`), `sys_gen_ai_skill_applicability` (`8dbd4ebf2b38db10c4d0f7d54391bffc`), and `sn_nowassist_va.agentic_va_usecase_skill` (`49475ba2ff502210d84cffffffffff06`).
- Compare against how skills/workflows are wired and discovered in `d1d054302b1cd71016f8f0aef291bf43`.
- Determine whether `user_sys_id = guest` alone caused `applicable_skills` to exclude `39ad86bf2b38db10c4d0f7d54391bf85`, OR whether `sn_nowassist_va.agentic_va_usecase_skill` (`49475ba2ff502210d84cffffffffff06`), `nava` vs `nap` (`global_assistant_type` / `sys_now_assist_deployment`), or `sys_gen_ai_skill_applicability` (`8dbd4ebf2b38db10c4d0f7d54391bffc`) will ALSO block skill discovery even after `user_sys_id` is resolved.

---

## Required Deliverable Format
Return **only**:
1. **Exact Root Cause(s)** (with exact table names, `sys_id`s, field values, and script evidence from both sessions).
2. **Minimal 1-Step Fix** (the exact minimal change required to resolve identity + skill discovery, with strict verification that `servicenow_nlq_chat_operation.js` `/nlq-chat` and all OOB Bot-to-Bot records remain 100% untouched).
