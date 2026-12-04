# Bot-to-Bot Virtual Agent + Now Assist AI Agent Studio (`sn_aia`) — Technical Diagnostic & Handoff Plan

**Instance:** `https://tataamericaintlcorpdemo3.service-now.com`  
**Workspace:** `c:\Code\vscodeworkspace\proactive-selfservice-portal`  
**Target Portal Test User:** `goutam.hazra` / `goutam.hazra@tataglobal.com` (`sys_user`: `5e78acf62b6bc350c4d0f7d54391bf18`, `customer_account`: `66c0d2e02bc4935016f8f0aef291bf09` *Tata B2B Enterprise Services*)

---

## 1. Architecture Goal & Strict Guardrails

### Target Architecture
```text
Bottom-Left React 19 Chat (src/components/ServiceNowBotToBotPremiumChat.tsx)
  │  POST /api/sn_itsm_gen_ai/b2c_telecom_selfcare/bot_to_bot_chat
  ▼
Scripted REST Operation: bot_to_bot_chat (sys_ws_operation: 0b8565b32b389b10c4d0f7d54391bf43)
  │  POST /api/sn_va_as_service/bot/integration (appInboundId: "b2b_telecom_sync_portal")
  ▼
B2B Telecom Sync Provider App (0282a8272bb4db1016f8f0aef291bfd1)
  │  -> B2B Telecom Sync Bot Provider (c282a8272bb4db1016f8f0aef291bf93)
  │  -> B2B Telecom Sync Bot Channel (4e82a8272bb4db1016f8f0aef291bf31, synchronous=true)
  ▼
B2B Telecom Sync Bot Assistant (sys_cs_context_profile: 4a3ff53f2b70db10c4d0f7d54391bfb6, model_type=llm)
  │  -> Now Assist Deployment (sys_now_assist_deployment: 1026ce732b74db10c4d0f7d54391bfe6, type=nava)
  ▼
Now Assist AI Agent Orchestrator (ROUTER_DECISION)
  ├─ B2B Telecom Self-Care Agentic Workflow (sn_aia_usecase: 7d3ff53f2b70db10c4d0f7d54391bf14)
  ├─ B2B Telecom Self-Care Team (sn_aia_team: b93fb53f2b70db10c4d0f7d54391bfd4)
  └─ B2B Telecom Self-Care AI Agent (sn_aia_agent: 1c3f713f2b70db10c4d0f7d54391bf9f, 16 tools)
```

### Strict Guardrails
1. **Bottom-Right Personal Assistant (`servicenow_nlq_chat_operation.js` / `/nlq-chat`) MUST remain 100% untouched** (`git status --short` confirms zero diff on `servicenow_nlq_chat_operation.js`).
2. **Strict Isolation:** Never modify OOB `"Bot to Bot"` channel (`51cdaa4c53a710105893ddeeff7b129c`), shared `"VA Bot to Bot Provider"` (`d6eadc7a53301010ad77ddeeff7b124a`), OOB `sn_aia_*` templates, or `B2C Selfcare AI Assistant` (`8aa367c92b989310c4d0f7d54391bf2e`).
3. **Never run `git commit`.**

---

## 2. Exact Inventory of All Records & Scripts Created/Modified So Far

### A. Workspace Files (`git status --short`)
- `M server.ts` — dev proxy route for `/api/sn_va_as_service/*`
- `M src/App.tsx` — mounts Bottom-Left `ServiceNowBotToBotPremiumChat` independently alongside Bottom-Right `ServiceNowAutonomousNLQChat`
- `M src/components/ServiceNowAutonomousNLQChat.tsx` — refactored to non-blocking `440px x 620px` bottom-right popover
- `M src/config/servicenow.config.ts` — added `scriptedBotToBotPath`
- `?? src/components/ServiceNowBotToBotPremiumChat.tsx` — Bottom-Left Bot-to-Bot chat UI
- `?? servicenow_bot_to_bot_chat_operation.js` — Scripted REST proxy synced to `0b8565b32b389b10c4d0f7d54391bf43`
- `?? servicenow-scripts/setup_bot_to_bot_channel.js` — synchronous channel/provider setup
- `?? servicenow-scripts/setup_telecom_ai_agents.js` — AI Agent Studio provisioning script
- `?? AI_AGENT_BOT_TO_BOT_PLAN.md` — earlier architectural plan
- **`servicenow_nlq_chat_operation.js`:** **UNMODIFIED (not in `git status --short`)**

### B. ServiceNow Bot-to-Bot Channel, Provider & Proxy Records
| Table | `sys_id` | Name / Key Fields |
|---|---|---|
| `sys_ws_operation` | `0b8565b32b389b10c4d0f7d54391bf43` | `bot_to_bot_chat` (`POST /api/sn_itsm_gen_ai/b2c_telecom_selfcare/bot_to_bot_chat`, `Requires Authentication=false`, synced with `servicenow_bot_to_bot_chat_operation.js`) |
| `sys_cs_channel` | `4e82a8272bb4db1016f8f0aef291bf31` | `B2B Telecom Sync Bot Channel` (`synchronous=true`, `type=chat`, `whitelisted=true`) |
| `sys_cs_provider` | `c282a8272bb4db1016f8f0aef291bf93` | `B2B Telecom Sync Bot Provider` (`channel=4e82a8272bb4db1016f8f0aef291bf31`, `automatic_link_enabled=true`, `link_account_enabled=true`, `account_link_type=basic`, `sender_subflow=sn_va_as_service.virtual_agent__bot_to_bot_sender_subflow`) |
| `sys_cs_provider_application` | `0282a8272bb4db1016f8f0aef291bfd1` | `B2B Telecom Sync Provider App` (`inbound_id=b2b_telecom_sync_portal`, `provider=c282a8272bb4db1016f8f0aef291bf93`) |
| `sys_cs_custom_adapter_property` | `c09ca5b32bf89b10c4d0f7d54391bf73` | `document_record=0282a8272bb4db1016f8f0aef291bfd1`, `name=is_bot_to_bot_whitelisted_provider`, `value=true` |
| `sys_cs_custom_adapter_property` | 17 mirrored rows on `c282a8272bb4db1016f8f0aef291bf93` | Mirrored from `d6eadc7a53301010ad77ddeeff7b124a`, with `publish_checkpoint_messages=false` |
| `sys_cs_custom_adapter_config` | 19 mirrored rows on `c282a8272bb4db1016f8f0aef291bf93` | Request/response transformers |

### C. Now Assist Assistant, Deployment & Search Records
| Table | `sys_id` | Key Fields |
|---|---|---|
| `sys_cs_context_profile` | `4a3ff53f2b70db10c4d0f7d54391bfb6` | `B2B Telecom Sync Bot Assistant` (`active=1`, `model_type=llm`, `assistant_applicability_type=profile`, `condition_mode=simple`, `condition=u_liveagent_devicetype=B2B Telecom Sync Bot Channel^EQ`, `order=10`) |
| `sys_now_assist_deployment` | `1026ce732b74db10c4d0f7d54391bfe6` | `B2B Telecom Sync Bot Assistant` (`active=1`, `assistant_type=nava`) |
| `sys_now_assist_deployment_config` | `582642b32b74db10c4d0f7d54391bf4b` | `now_assist_deployment=1026ce732b74db10c4d0f7d54391bfe6`, `context_profile=4a3ff53f2b70db10c4d0f7d54391bfb6`, `branding=be6976c3a37131108cc8270be51e619e` |
| `sys_now_assist_deployment_config_attributes` | 72 attributes on `582642b32b74db10c4d0f7d54391bf4b` | `agentic_orchestration_enabled=true`, `ai_agent_skill_enabled=true`, `use_agents_in_planner=true`, `custom_skill_enabled=true`, `streaming_enabled=false`, `route_chat_via_ao_v2=false`, `default_search_profile_sys_id=bc27ae0377853110f9b9f8fb8c5a9931`, `saved_search_profile_sys_id=bc27ae0377853110f9b9f8fb8c5a9931` |
| `sys_now_assist_deployment_channel` | `572c82772b38db10c4d0f7d54391bf7f` | `now_assist_deployment=1026ce732b74db10c4d0f7d54391bfe6`, `document_table=sys_cs_provider_application`, `document_id=0282a8272bb4db1016f8f0aef291bfd1`, `config_type=Simple`, `active=true` |
| `sys_cs_context_profile_search` | `5f7f82bb2b78db10c4d0f7d54391bfe9` | `context_profile=4a3ff53f2b70db10c4d0f7d54391bfb6`, `search_context_config=2963a5fa530020103296ddeeff7b129f` (*Virtual Agent Default Search Application*) |
| `sys_cs_context_profile_topic` | 9 rows on `4a3ff53f2b70db10c4d0f7d54391bfb6` | Includes `Greeting – requestor` (`dfd50745c7203110b65579a988c260d8`), `Now Assist - Fallback` (`2d8307c1c7203110b65579a988c26001`), `Closing` (`88743df3c721311031d379a988c2600c`), `Now Assist - Capabilities` (`ad658f05c7203110b65579a988c26001`), `Now Assist - AI Search` (`b64aa75453d331105e05ddeeff7b1223`), `Now Assist Live Agent` (`b5a33314c779311031d379a988c2603f`), `Error - requestor` (`e7240fc1c7203110b65579a988c260e8`) |

### D. AI Agent Studio (`sn_aia_*`) & Skill Mapping Records
| Table | `sys_id` | Name / Details |
|---|---|---|
| `sn_aia_usecase` | `7d3ff53f2b70db10c4d0f7d54391bf14` | `B2B Telecom Self-Care Agentic Workflow` (`team=b93fb53f2b70db10c4d0f7d54391bfd4`, `execution_mode=copilot`, `record_type=custom`, `strategy=b264c470ff1022106c36ffffffffff67`) |
| `sn_aia_team` | `b93fb53f2b70db10c4d0f7d54391bfd4` | `B2B Telecom Self-Care Team` |
| `sn_aia_agent` | `1c3f713f2b70db10c4d0f7d54391bf9f` | `B2B Telecom Self-Care AI Agent` (`agent_type=internal`, bound to 16 tools) |
| `sn_aia_tool` (10 custom) | (created via `setup_telecom_ai_agents.js`) | `b2b_resolve_portal_customer_context`, `b2b_get_installed_services`, `b2b_list_open_cases`, `b2b_get_case_details`, `b2b_search_telecom_kb`, `b2b_get_fulfillment_orders`, `b2b_create_support_case`, `b2b_add_case_comment`, `b2b_update_case_priority`, `b2b_resolve_case_or_log_deflection` |
| `sn_aia_tool` (6 OOB read-only) | `8dd0afb593b40b50500bfa4ea903d697`, `c1d0afb593b40b50500bfa4ea903d6ab`, `0dd0efb593b40b50500bfa4ea903d619`, `cdd0efb593b40b50500bfa4ea903d60d`, `49d0efb593b40b50500bfa4ea903d63e`, `51d0afb593b40b50500bfa4ea903d657` | `CheckProductInventory`, `CheckDuplicateCases`, `CheckOpenIncidents`, `CheckOpenAlerts`, `CheckOpenWorkOrders`, `CheckOutstandingBilling` |
| `sn_aia_trigger_configuration` | `0e3f393f2b70db10c4d0f7d54391bf15` | `B2B Telecom Sync Bot Channel Trigger` (`channel=4e82a8272bb4db1016f8f0aef291bf31`, `usecase=7d3ff53f2b70db10c4d0f7d54391bf14`) |
| `sn_aia_skill_metadata` (UseCase) | `4631c23f2bb0db10c4d0f7d54391bfe0` | `document_table=sn_aia_usecase`, `document_id=7d3ff53f2b70db10c4d0f7d54391bf14` |
| `sys_gen_ai_skill` (UseCase) | `39ad86bf2b38db10c4d0f7d54391bf85` | `skill_table=sn_aia_skill_metadata`, `skill_document=4631c23f2bb0db10c4d0f7d54391bfe0` |
| `sys_gen_ai_skill_config` (UseCase) | `caadc6bf2b38db10c4d0f7d54391bf2a` | `skill_id=39ad86bf2b38db10c4d0f7d54391bf85`, `active=1`, `discoverable=1`, `visible=true` |
| `sys_cs_context_profile_skill` (UseCase) | `f0bd4ebf2b38db10c4d0f7d54391bf44` | `context_profile=4a3ff53f2b70db10c4d0f7d54391bfb6`, `skill_id=39ad86bf2b38db10c4d0f7d54391bf85` |
| `sys_cs_context_profile_visible_discoverable_skill` (UseCase) | `09bd4ebf2b38db10c4d0f7d54391bfd6` | `context_profile=4a3ff53f2b70db10c4d0f7d54391bfb6`, `skill_id=39ad86bf2b38db10c4d0f7d54391bf85`, `visible=true`, `discoverable=true` |
| `sn_aia_skill_metadata` (Agent) | `add012732bb8db10c4d0f7d54391bfb8` | `document_table=sn_aia_agent`, `document_id=1c3f713f2b70db10c4d0f7d54391bf9f` |
| `sys_gen_ai_skill` (Agent) | `6dd052732bb8db10c4d0f7d54391bf26` | `skill_table=sn_aia_skill_metadata`, `skill_document=add012732bb8db10c4d0f7d54391bfb8` |
| `sys_cs_context_profile_skill` (Agent) | `86e0da732bb8db10c4d0f7d54391bf96` | `context_profile=4a3ff53f2b70db10c4d0f7d54391bfb6`, `skill_id=6dd052732bb8db10c4d0f7d54391bf26` |

### E. Channel User Identity & Business Rules
| Table | `sys_id` | Details |
|---|---|---|
| `sys_cs_channel_user_profile` | `a3dca9f72bf0175016f8f0aef291bf5c` | `channel=4e82a8272bb4db1016f8f0aef291bf31`, `channel_user_id=goutam.hazra`, `user_table=sys_user`, `user_document=5e78acf62b6bc350c4d0f7d54391bf18` |
| `sys_cs_channel_user_id_mapping` | `39b392ff2bb8db10c4d0f7d54391bf3c`, `82b39e732bf8db10c4d0f7d54391bf0f` | `channel=4e82a8272bb4db1016f8f0aef291bf31`, `sys_user.user_name` (`order=10`) & `sys_user.email` (`order=20`) |
| `sys_script` | `fe68c2772bb4db10c4d0f7d54391bfcc` | `B2B Telecom Auto-Link Channel User Profile` (`filter_condition=channel=4e82a8272bb4db1016f8f0aef291bf31^user_documentISEMPTY`) |
| `sys_script` | `5ea4de772bf8db10c4d0f7d54391bf4d` | `B2B Telecom Sync Consumer Identity` (`interaction`, `before insert`, `filter_condition=subtype=B2B Telecom Sync Bot Channel^EQ`, sets `opened_by`, `opened_for`, `verified=true`, and updates `sys_cs_consumer.user_id`) |

### F. Exact `bot_to_bot_chat` (`0b8565b32b389b10c4d0f7d54391bf43`) Payload Snippet (`servicenow_bot_to_bot_chat_operation.js`)
```javascript
        var b2bPayload = {
            requestId: 'req-' + gs.generateGUID(),
            clientSessionId: clientSessionId,
            nowSessionId: nowSessionId || undefined,
            appInboundId: 'b2b_telecom_sync_portal',
            userId: resolvedUserName,
            emailId: resolvedEmail,
            action: botAction, // 'START_CONVERSATION' on turn 1, undefined on follow-up turns
            message: {
                text: typedValue || rawMessage || (botAction === 'START_CONVERSATION' ? 'Hi' : ''),
                typed: !typedValue
            },
            contextVariables: {
                email: resolvedEmail,
                user_name: resolvedUserName,
                account_id: accountSysId,
                account_sys_id: accountSysId,
                contact_id: contactSysId || userSysId,
                contact_sys_id: contactSysId || userSysId,
                portal_user_email: resolvedEmail,
                portal_user_name: resolvedUserName,
                portal_user_sys_id: userSysId,
                portal_contact_id: contactSysId || userSysId,
                portal_contact_name: contactName,
                portal_account_id: accountSysId,
                portal_account_name: accountName,
                portal_channel: 'B2B Telecom Sync Bot Channel',
                global_deployment_id: '1026ce732b74db10c4d0f7d54391bfe6',
                global_assistant_type: 'nava',
                deploymentdocumenttable: 'sys_cs_provider_application',
                deploymentdocumentid: '0282a8272bb4db1016f8f0aef291bfd1',
                generate_next_wave_token: 'true',
                generate_mosaic_token: 'true'
            },
            clientVariables: {
                appInboundId: 'b2b_telecom_sync_portal'
            }
        };
```
Full source is in `servicenow_bot_to_bot_chat_operation.js` (392 lines) and `servicenow-scripts/setup_telecom_ai_agents.js` (492 lines).

---

## 3. Exact Timeline: What Works vs. The Single Remaining Blocker

### Verified Working
1. End-to-end HTTP proxy: `POST /api/sn_itsm_gen_ai/b2c_telecom_selfcare/bot_to_bot_chat` -> `/api/sn_va_as_service/bot/integration` returns HTTP 200 across all 5 turns.
2. Profile matching & LLM mode: `sys_cs_conversation` (`48c49af72bb0575016f8f0aef291bff1`) runs in **`model_type = llm`** with `B2B Telecom Sync Bot Assistant` (`4a3ff53f2b70db10c4d0f7d54391bfb6`), `global_agentic_mode = ROUTER_DECISION`, `global_sff_skill_discovery = true`.
3. Turn 1 Greeting executes cleanly (`Greeting – requestor` `dfd50745c7203110b65579a988c260d8`): `"Hi. How can I help you today?..."`.
4. `interaction` (`IMS0061971` / `04c4daf72bb0575016f8f0aef291bf4d`) has `verified = true`, `opened_for = Goutam Hazra` (`5e78acf62b6bc350c4d0f7d54391bf18`), `channel_user_profile = Goutam Hazra` (`a3dca9f72bf0175016f8f0aef291bf5c`).
5. Admin check `sn_cs.VASystemObject.getAgentSkillsForAssistant('702196f32bb8db10c4d0f7d54391bf3a')` returns both `B2B Telecom Self-Care AI Agent` (`6dd052732bb8db10c4d0f7d54391bf26`) and `B2B Telecom Self-Care Agentic Workflow` (`39ad86bf2b38db10c4d0f7d54391bf85`).

### The Single Remaining Blocker (`48c49af72bb0575016f8f0aef291bff1` / `IMS0061971`)
During live Bot-to-Bot turns 2–5, `_skill_results` inside `sys_cs_conversation` (`48c49af72bb0575016f8f0aef291bff1`) still shows:
- `user_sys_id`: `"5136503cc611227c0183e96598c4f706"` (`Guest`)
- `applicable_skills`: `["1557a41677c63110f9b9f8fb8c5a99a3"]` (only `Now Assist Live Agent`)
- `_skill_results_count`: `0` -> falls back to `Now Assist - Fallback` (`"Hmm, I don't understand this request. Can you try rephrasing it?"`), with `0` `sn_aia_execution_plan` records created.

### Comparison Against Working Bot-to-Bot LLM Session (`IMS0058275`)
| Attribute | Working Session (`IMS0058275` / `d1d054302b1cd71016f8f0aef291bf43`) | Our Session (`IMS0061971` / `48c49af72bb0575016f8f0aef291bff1`) |
|---|---|---|
| `provider_application` | `1ecd0503b7d822104671d94ece11a9bf` (`sn_skill_builder.AutoChatBotToBot`) | `0282a8272bb4db1016f8f0aef291bfd1` (`B2B Telecom Sync Provider App`) |
| `sys_cs_consumer.user_id` | `4943760c2b664b1016f8f0aef291bfb7` (`Carlos Mendoza`) | `guest...` (ephemeral guest consumer created on Turn 1) |
| `interaction.opened_by` | `4943760c2b664b1016f8f0aef291bfb7` (`Carlos Mendoza`) | `5136503cc611227c0183e96598c4f706` (`Guest`) |
| `global_assistant_type` | `nap` (with `global_deployment_id = 7bd9820f14475650f87711349c1171be`, `liveagent_default_topic = d5986940ff702210e819fffffffffffe`) | `nava` (with `global_deployment_id = 1026ce732b74db10c4d0f7d54391bfe6`) |
| `sn_nowassist_va.agentic_va_usecase_skill` | `49475ba2ff502210d84cffffffffff06` (instance-level property) | `39ad86bf2b38db10c4d0f7d54391bf85` mapped on `4a3ff53f2b70db10c4d0f7d54391bfb6` |

---

## 4. Targeted Questions for the Reviewing Architect Model

1. **Why is `user_sys_id` in `_skill_results` still `5136503cc611227c0183e96598c4f706` (`Guest`)?**  
   In `sn_va_as_service` (`VABotToBotRestMessageHandler` -> `sn_cs.VASystemObject.processSynchronousCustomAdapterMessage`), what is the exact execution order between `sys_cs_consumer` creation, `virtual_agent__bot_to_bot_auto_link_account`, and `interaction` creation? Specifically, why did `B2B Telecom Sync Consumer Identity` (`interaction` `before insert`) set `verified=true` and `opened_for=Goutam Hazra` yet `opened_by` and `sys_cs_conversation.consumer` remained `Guest`? Should `sys_cs_consumer` be linked on `sys_cs_consumer` `before insert` / `sys_cs_conversation` `before insert`, or via a signed account-link/token in `b2bPayload`?
2. **Once `user_sys_id` resolves to `5e78acf62b6bc350c4d0f7d54391bf18` (`Goutam Hazra`), what else gates `applicable_skills` in `ROUTER_DECISION`?**  
   `Goutam Hazra` (`5e78acf62b6bc350c4d0f7d54391bf18`) has `snc_internal, sn_va_bot_ic.bot_interconnect_api, sn_nowassist_admin.user, sn_aia.viewer, sn_aia.worker_manager, agent_admin, now_assist_panel_user, skill_user, skill_manager, genai_admin` (whereas `Carlos Mendoza` also has `sn_aia.admin, sn_aia.integration, virtual_agent_admin`). Does `nava` `ROUTER_DECISION` / `sn_nowassist_va.agentic_va_usecase_skill` (`49475ba2ff502210d84cffffffffff06`) require `sys_gen_ai_skill_a16s` / `sn_aia.integration` / `nava` vs `nap` / AI Search re-indexing on `sn_aia_skill_metadata` so `39ad86bf2b38db10c4d0f7d54391bf85` appears in `applicable_skills`?
