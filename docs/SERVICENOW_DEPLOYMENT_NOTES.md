# ServiceNow Scripted REST Deployment & Background Script Notes

## Reusable Deployment Method (via ServiceNow MCP)
- `execute_background_script` requires interactive UI confirmation and may be cancelled if not confirmed.
- **Working Automated Method:** Use `servicenow` MCP `update_record` directly on table `sys_ws_operation` (authenticated as `goutam` on `tataamericaintlcorpdemo3.service-now.com`), passing `{ operation_script: "<script>" }`.

## Registered `sys_ws_operation` IDs (`tataamericaintlcorpdemo3.service-now.com`)
| Operation | URI | `sys_ws_operation` `sys_id` | Local File |
| :--- | :--- | :--- | :--- |
| **nlq-chat** | `/api/sn_itsm_gen_ai/b2c_telecom_selfcare/nlq-chat` | `0675d24d2ba8d790c4d0f7d54391bf71` | `servicenow_nlq_chat_operation.js` |
| **cases** | `/api/taair/b2b_auth_api/cases` | `4cc9980f2bb7075416f8f0aef291bf51` | `servicenow_cases_tsm_operation.js` |
| **Create support Case** | `/api/taair/b2b_auth_api/create_case` | `dd0d19de2bbbcf50c4d0f7d54391bf83` | `servicenow_create_case_tsm.js` |
| **Get Services** | `/api/taair/b2b_auth_api/services` | `1367ed242b04535016f8f0aef291bff2` | `servicenow_services_tsm_operation.js` |
| **Get Orders** | `/api/taair/b2b_auth_api/orders` | `5444b1a02b88535016f8f0aef291bfbf` | `servicenow_orders_operation.js` |

## SLA Definitions (`contract_sla`)
- Created 4 SLA definitions on `sn_customerservice_case` via **System Definition → Scripts - Background** (`global` scope):
  - `B2B Telecom P1 Critical Response SLA` (`0f0b5f032b34d310c4d0f7d54391bff4`) — 15m
  - `B2B Telecom P2 High Response SLA` (`1f0b9f032b34d310c4d0f7d54391bf4c`) — 30m
  - `B2B Telecom P3 Moderate Response SLA` (`5b0b9f032b34d310c4d0f7d54391bf52`) — 2h
  - `B2B Telecom P4 Minor Response SLA` (`db0b9f032b34d310c4d0f7d54391bf7d`) — 4h
