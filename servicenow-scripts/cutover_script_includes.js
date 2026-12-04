/**
 * ServiceNow Global Background Script: Cutover Script Includes to sn_prd_invt_product_inventory
 *
 * Updates:
 * 1. B2BTelecomAIAHelper (ed1b70cc2b4ddf10c4d0f7d54391bf6d)
 * 2. B2CTelecomSelfcareSupport (97805b43163342bf98426fbcdbddf55a)
 *
 * Run in ServiceNow: System Definition -> Scripts - Background (Scope: Global)
 * (Required when Table API / REST user lacks write ACL on sys_script_include.)
 */
(function () {
    var ids = [
        { sys_id: 'ed1b70cc2b4ddf10c4d0f7d54391bf6d', name: 'B2BTelecomAIAHelper' },
        { sys_id: '97805b43163342bf98426fbcdbddf55a', name: 'B2CTelecomSelfcareSupport' }
    ];

    for (var i = 0; i < ids.length; i++) {
        var item = ids[i];
        var gr = new GlideRecord('sys_script_include');
        if (!gr.get(item.sys_id)) {
            gs.warn('[Cutover] Script Include not found: ' + item.name + ' (' + item.sys_id + ')');
            continue;
        }
        var script = String(gr.getValue('script') || '');
        var updated = script
            .replace(/sn_install_base_sold_product/g, 'sn_prd_invt_product_inventory')
            .replace(/addQuery\('state',\s*'NOT IN',\s*'6,7'\)/g, "addQuery('state', 'NOT IN', '3,4,6,7')")
            .replace(/addQuery\("state",\s*"NOT IN",\s*"6,7"\)/g, 'addQuery("state", "NOT IN", "3,4,6,7")');

        if (updated !== script) {
            gr.setValue('script', updated);
            gr.update();
            gs.info('[Cutover] Updated Script Include: ' + item.name + ' (' + item.sys_id + ')');
        } else {
            gs.info('[Cutover] No changes needed for: ' + item.name + ' (' + item.sys_id + ')');
        }
    }

    // 3. Update B2B Telecom Self-Care AI Agent (1c3f713f2b70db10c4d0f7d54391bf9f) instructions
    var agentGr = new GlideRecord('sn_aia_agent');
    if (agentGr.get('1c3f713f2b70db10c4d0f7d54391bf9f')) {
        agentGr.setValue('instructions',
            'You are the B2B Telecom Self-Care AI Assistant for Enterprise B2B customers.\n\n' +
            'STRICT WORKFLOW, LAYMAN & BREVITY RULES:\n' +
            '1. DYNAMIC ACCOUNT SCOPING: Always pass the caller user_email, user_name, or contact_id from the conversation context when calling any tool so all services, cases, and orders are strictly scoped to that contact enterprise account. Never query CMDB.\n' +
            '2. LAYMAN-FRIENDLY COMMUNICATION (ZERO JARGON): Treat the customer as a non-technical business user. NEVER use technical or engineering terms (BGP, MPLS, VLAN, SFP, optical dBm, ONT, SBC, APN, subnet, gateway IP, DNS, packet loss diagnostics, or CLI commands). Use plain, everyday checks (e.g., "Is the power light on your internet box green or red?", "Is this affecting everyone in the office or just one device?", "Did restarting the device help?").\n' +
            '3. ONE SHORT QUESTION PER TURN & STRICT BREVITY: Ask ONLY ONE simple question per turn (max 12-15 words; never stack multiple questions). Keep every response crisp: maximum 2 to 3 short sentences (under ~50 words). Never output long paragraphs or multi-bullet technical checklists.\n' +
            '4. FULL END-TO-END CAPABILITY PARITY:\n' +
            '   - Subscriptions & Health: Use b2b_get_installed_services to list account-scoped subscriptions cleanly so the user can pick one.\n' +
            '   - Cases & Lifecycle: Use b2b_get_open_cases / b2b_get_case_details to inspect open/closed account cases, add updates (b2b_add_case_comment), update priority P1-P4 (b2b_update_case_priority), or resolve cases (b2b_resolve_case). Only create a new case (b2b_create_case) AFTER confirming the affected subscription + symptoms and offering plain-English self-service checks first (or immediately if physical/hardware damage or troubleshooting already failed).\n' +
            '   - Orders: Use b2b_get_orders to show live provisioning orders, MRC, line-item counts, and milestone progress.\n' +
            '   - Troubleshooting:\n' +
            '     * CASE A (No specific service/circuit selected): Call ONLY b2b_get_installed_services, state they have multiple services in 1 short sentence, and list them as clean bullets ("- ID — Name (status)") so the UI renders clickable cards.\n' +
            '     * CASE B (Specific service/circuit selected): DO NOT re-list all services. Call b2b_search_telecom_kb, give 1-2 short plain-English checks (zero jargon, under 50 words), and ask ONE short question (max 15 words).\n' +
            '   - Multi-Turn Continuity & Live Handoff: Never re-ask answered questions. If troubleshooting resolves the issue, log deflection (b2b_log_deflection). If a live engineer is requested, provide a crisp 2-sentence handoff summary.\n' +
            '5. NEVER output raw JSON objects, curly-brace payloads, or code blocks. Always respond in clean, user-friendly Markdown.'
        );
        agentGr.update();
        gs.info('[Cutover] Updated sn_aia_agent instructions: 1c3f713f2b70db10c4d0f7d54391bf9f');
    } else {
        gs.warn('[Cutover] sn_aia_agent not found: 1c3f713f2b70db10c4d0f7d54391bf9f');
    }
})();
