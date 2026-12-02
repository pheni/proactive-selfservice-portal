# ServiceNow Scripted REST Operations Backup (2026-12-02)

| Name | HTTP | URI | Active | Sys ID | Backup File |
| :--- | :--- | :--- | :--- | :--- | :--- |
| B2C Telecom Selfcare action | POST | /api/sn_itsm_gen_ai/b2c_telecom_selfcare/{action} | true | d4e0d8d44dcd4e00966524a51286d702 | B2C_Telecom_Selfcare_action_d4e0d8d44dcd4e00966524a51286d702.js |
| cases | GET | /api/taair/b2b_auth_api/cases | true | 4cc9980f2bb7075416f8f0aef291bf51 | cases_4cc9980f2bb7075416f8f0aef291bf51.js |
| Confirm Resolution | POST | /api/taair/b2b_auth_api/confirm_restoration | true | ca5d11922bfbcf50c4d0f7d54391bf74 | Confirm_Resolution_ca5d11922bfbcf50c4d0f7d54391bf74.js |
| Create support Case | POST | /api/taair/b2b_auth_api/create_case | true | dd0d19de2bbbcf50c4d0f7d54391bf83 | Create_support_Case_dd0d19de2bbbcf50c4d0f7d54391bf83.js |
| Get Account | GET | /api/taair/b2b_auth_api/account | true | 26733cc92b80db1016f8f0aef291bff7 | Get_Account_26733cc92b80db1016f8f0aef291bff7.js |
| Get Invoices | GET | /api/taair/b2b_auth_api/invoices | true | 8da7b1a42bc8535016f8f0aef291bf16 | Get_Invoices_8da7b1a42bc8535016f8f0aef291bf16.js |
| Get Notifications | GET | /api/taair/b2b_auth_api/notifications | true | 71eb35282b4c535016f8f0aef291bf29 | Get_Notifications_71eb35282b4c535016f8f0aef291bf29.js |
| Get Orders | GET | /api/taair/b2b_auth_api/orders | true | 5444b1a02b88535016f8f0aef291bfbf | Get_Orders_5444b1a02b88535016f8f0aef291bfbf.js |
| Get Proactive Outages | GET | /api/taair/b2b_auth_api/outages | true | db11b5ac2b08535016f8f0aef291bffa | Get_Proactive_Outages_db11b5ac2b08535016f8f0aef291bffa.js |
| Get Services | GET | /api/taair/b2b_auth_api/services | true | 1367ed242b04535016f8f0aef291bff2 | Get_Services_1367ed242b04535016f8f0aef291bff2.js |
| Get SLA Report | GET | /api/taair/b2b_auth_api/sla | true | b1e775ac2bc8535016f8f0aef291bfe7 | Get_SLA_Report_b1e775ac2bc8535016f8f0aef291bfe7.js |
| Login | POST | /api/taair/b2b_auth_api/login | true | 9eeb591a2bbbcf50c4d0f7d54391bf2f | Login_9eeb591a2bbbcf50c4d0f7d54391bf2f.js |
| native_va_chat | POST | /api/sn_itsm_gen_ai/b2c_telecom_selfcare/native_va_chat | true | 06c48c3f2b98df5416f8f0aef291bf39 | native_va_chat_06c48c3f2b98df5416f8f0aef291bf39.js |
| nlq-chat | POST | /api/sn_itsm_gen_ai/b2c_telecom_selfcare/nlq-chat | true | 0675d24d2ba8d790c4d0f7d54391bf71 | nlq-chat_0675d24d2ba8d790c4d0f7d54391bf71.js |
| ottoChat_new | POST | /api/taair/b2b_auth_api/otto/chat_new | true | 547b79242b4c535016f8f0aef291bf8e | ottoChat_new_547b79242b4c535016f8f0aef291bf8e.js |
| otto_chat | POST | /api/taair/b2b_auth_api/otto/chat | true | f0432dd22b3fcf50c4d0f7d54391bf51 | otto_chat_f0432dd22b3fcf50c4d0f7d54391bf51.js |

## Script Includes Backup

| Name | API Name | Access | Sys ID | Backup File |
| :--- | :--- | :--- | :--- | :--- |
| TelecomCustomer360Constants | sn_telco_gen_ai.TelecomCustomer360Constants | [object Object] | 0041862e33ee7e50b752ec382e5c7b24 | script_includes/TelecomCustomer360Constants_0041862e33ee7e50b752ec382e5c7b24.js |
| TelecomCustomerSupportAgenticUtilsOOB | sn_tmt_agentic_ai.TelecomCustomerSupportAgenticUtilsOOB | [object Object] | 18c2264c2bf232d06151fbd3d891bf05 | script_includes/TelecomCustomerSupportAgenticUtilsOOB_18c2264c2bf232d06151fbd3d891bf05.js |
| RATelecomNAPConfig | sn_telecom_ra.RATelecomNAPConfig | [object Object] | 44a151a1ffd04b109cb9ffffffffff78 | script_includes/RATelecomNAPConfig_44a151a1ffd04b109cb9ffffffffff78.js |
| TelecomBaseDAO | sn_ind_tmt_orm.TelecomBaseDAO | [object Object] | 45245ef3c34e3010bc0526083c40dd1e | script_includes/TelecomBaseDAO_45245ef3c34e3010bc0526083c40dd1e.js |
| TelecomBaseActionUtilOOB | sn_ind_tmt_orm.TelecomBaseActionUtilOOB | [object Object] | 47cc5e7bc34e3010bc0526083c40ddf6 | script_includes/TelecomBaseActionUtilOOB_47cc5e7bc34e3010bc0526083c40ddf6.js |

## Admin Seed Script

- seed_phase1_servicenow_data.js
