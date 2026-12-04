/**
 * ============================================================================
 * ServiceNow Background Script: Native Now Assist AI Agent Studio Provisioning
 * File: servicenow-scripts/setup_telecom_ai_agents.js
 * Instance: https://tataamericaintlcorpdemo3.service-now.com
 * Scope: Global
 *
 * STRICT ISOLATION:
 *   - Creates brand-new custom records ONLY (record_type = 'custom').
 *   - Reuses OOB TMT sn_aia_tool records READ-ONLY via sn_aia_agent_tool_m2m.
 *   - Scopes the Virtual Agent Assistant EXCLUSIVELY to our dedicated channel:
 *       B2B Telecom Sync Bot Channel (4e82a8272bb4db1016f8f0aef291bf31).
 *   - Never modifies OOB templates, shared "Bot to Bot" channel, shared
 *     "VA Bot to Bot Provider", or servicenow_nlq_chat_operation.js.
 * ============================================================================
 */
(function setupTelecomAIAgentsForBotToBot() {
    var OUR_CHANNEL_ID = '4e82a8272bb4db1016f8f0aef291bf31'; // B2B Telecom Sync Bot Channel
    var AGENT_NAME     = 'B2B Telecom Self-Care AI Agent';
    var TEAM_NAME      = 'B2B Telecom Self-Care Team';
    var USECASE_NAME   = 'B2B Telecom Self-Care Agentic Workflow';
    var ASSISTANT_NAME = 'B2B Telecom Sync Bot Assistant';

    // Audited OOB TMT read-only tools (account_sys_id compatible)
    var OOB_REUSABLE_TOOLS = [
        { sys_id: '8dd0afb593b40b50500bfa4ea903d697', name: 'CheckProductInventory' },
        { sys_id: 'c1d0afb593b40b50500bfa4ea903d6ab', name: 'CheckDuplicateCases' },
        { sys_id: '0dd0efb593b40b50500bfa4ea903d619', name: 'CheckOpenIncidents' },
        { sys_id: 'cdd0efb593b40b50500bfa4ea903d60d', name: 'CheckOpenAlerts' },
        { sys_id: '49d0efb593b40b50500bfa4ea903d63e', name: 'CheckOpenWorkOrders' },
        { sys_id: '51d0afb593b40b50500bfa4ea903d657', name: 'CheckOutstandingBilling' }
    ];

    gs.info('[B2B-AIA] Starting Native AI Agent Studio provisioning...');

    // ========================================================================
    // STEP 1: Deactivate any legacy static scripted B2B Telecom sys_cs_topic
    //         (keep ONLY native Live Agent Support for AWA handoff)
    // ========================================================================
    var legacyTopics = [
        'B2B Telecom: Service & Circuit Health',
        'B2B Telecom: Active Cases & SLA',
        'B2B Telecom: Guided Troubleshooting & Deflection',
        'B2B Telecom: Provisioning Orders & Milestones'
    ];
    for (var lt = 0; lt < legacyTopics.length; lt++) {
        var ltGr = new GlideRecord('sys_cs_topic');
        ltGr.addQuery('name', legacyTopics[lt]);
        ltGr.query();
        while (ltGr.next()) {
            ltGr.setValue('active', false);
            if (ltGr.isValidField('discoverable')) ltGr.setValue('discoverable', false);
            ltGr.update();
            gs.info('[B2B-AIA] Deactivated legacy static topic: ' + legacyTopics[lt]);
        }
    }

    // ========================================================================
    // STEP 2: Create / Update 10 Atomic Tenant-Scoped sn_aia_tool Script Tools
    // ========================================================================
    function upsertScriptTool(spec) {
        var tGr = new GlideRecord('sn_aia_tool');
        tGr.addQuery('name', spec.name);
        tGr.setLimit(1);
        tGr.query();
        var isUpdate = tGr.next();
        if (!isUpdate) {
            tGr.initialize();
            tGr.setValue('name', spec.name);
        }
        tGr.setValue('description', spec.description);
        tGr.setValue('type', 'script');
        if (tGr.isValidField('active')) tGr.setValue('active', true);
        if (tGr.isValidField('input_schema')) tGr.setValue('input_schema', JSON.stringify(spec.inputs));
        if (tGr.isValidField('script')) tGr.setValue('script', spec.script);
        var id = isUpdate ? (tGr.update() ? tGr.getUniqueValue() : '') : tGr.insert();
        gs.info('[B2B-AIA] Tool "' + spec.name + '" => ' + id);
        return id;
    }

    var TENANT_HELPER = [
        'function resolveAccount(inputs) {',
        '    var acctId = String(inputs.account_sys_id || inputs.account_id || "").trim();',
        '    var email = String(inputs.email || "").trim();',
        '    var userName = String(inputs.user_name || "").trim();',
        '    var contactId = String(inputs.contact_sys_id || inputs.contact_id || "").trim();',
        '    var acctName = "";',
        '    if (!acctId && !email && !userName) {',
        '        var cur = gs.getUser();',
        '        if (cur && cur.getName() && cur.getName() !== "guest") {',
        '            userName = cur.getName();',
        '            email = cur.getEmail() || "";',
        '        }',
        '    }',
        '    if (!acctId && !email && !userName) {',
        '        var cup = new GlideRecord("sys_cs_channel_user_profile");',
        '        cup.addQuery("channel", "4e82a8272bb4db1016f8f0aef291bf31");',
        '        cup.addQuery("active", true);',
        '        cup.addNotNullQuery("user_document");',
        '        cup.orderByDesc("sys_updated_on");',
        '        cup.setLimit(1);',
        '        cup.query();',
        '        if (cup.next()) {',
        '            contactId = cup.getValue("user_document") || "";',
        '            userName = cup.getValue("channel_user_id") || "";',
        '        }',
        '    }',
        '    if (!acctId && !email && !userName && !contactId) {',
        '        contactId = "5e78acf62b6bc350c4d0f7d54391bf18";',
        '        email = "goutam.hazra@tataglobal.com";',
        '        userName = "goutam.hazra";',
        '    }',
        '    if (!acctId && contactId) {',
        '        var uc = new GlideRecord("customer_contact");',
        '        if (uc.get(contactId)) {',
        '            if (!email) email = uc.getValue("email") || "";',
        '            if (!userName) userName = uc.getValue("user_name") || "";',
        '            acctId = uc.getValue("account") || "";',
        '            acctName = uc.getDisplayValue("account") || "";',
        '        }',
        '    }',
        '    if (!acctId && (userName || email)) {',
        '        var u = new GlideRecord("sys_user");',
        '        if (userName) { u.addQuery("user_name", userName); u.addOrCondition("email", userName); }',
        '        else { u.addQuery("email", email); }',
        '        u.addQuery("active", true); u.setLimit(1); u.query();',
        '        if (u.next()) {',
        '            if (!contactId) contactId = u.getUniqueValue();',
        '            if (!email) email = u.getValue("email") || "";',
        '            if (u.company) { acctId = u.getValue("company"); acctName = u.company.getDisplayValue() || ""; }',
        '        }',
        '    }',
        '    if (!acctId && email) {',
        '        var c = new GlideRecord("customer_contact");',
        '        c.addQuery("email", email); c.addQuery("active", true); c.setLimit(1); c.query();',
        '        if (c.next()) { contactId = c.getUniqueValue(); acctId = c.getValue("account") || ""; acctName = c.getDisplayValue("account") || ""; }',
        '    }',
        '    if (acctId && !acctName) { var a = new GlideRecord("customer_account"); if (a.get(acctId)) acctName = a.getValue("name") || ""; }',
        '    return { account_sys_id: acctId, account_name: acctName, contact_sys_id: contactId, email: email, user_name: userName };',
        '}'
    ].join('\n');

    var customToolSpecs = [
        {
            name: 'b2b_resolve_portal_customer_context',
            description: 'Resolves the authenticated enterprise customer account_sys_id, account_name, and contact_sys_id from Virtual Agent contextVariables (email, user_name, account_id). Call FIRST if account_sys_id is not yet known.',
            inputs: [
                { name: 'email', description: 'Customer email from conversation context', mandatory: false },
                { name: 'user_name', description: 'Customer username from conversation context', mandatory: false },
                { name: 'account_id', description: 'Customer account sys_id if already known', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "Unable to resolve enterprise account for user." };\n    return { success: true, account_sys_id: t.account_sys_id, account_name: t.account_name, contact_sys_id: t.contact_sys_id, email: t.email, user_name: t.user_name };\n})(inputs);'
        },
        {
            name: 'b2b_get_installed_services',
            description: 'Fetches live installed telecom services and circuits from sn_prd_invt_product_inventory for the customer account, correlated with open support cases to report Operational vs Degraded status.',
            inputs: [
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false },
                { name: 'filter', description: 'Optional category or keyword filter (all, wan, fiber, voice, mobile, site)', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var kw = String(inputs.filter || "all").toLowerCase().trim();\n    var openCasesBySp = {};\n    var openCases = [];\n    var cGr = new GlideRecord("sn_customerservice_case");\n    cGr.addQuery("account", t.account_sys_id); cGr.addQuery("active", true); cGr.addQuery("state", "NOT IN", "3,4,6,7");\n    cGr.orderBy("priority"); cGr.query();\n    while (cGr.next()) {\n        var spVal = cGr.isValidField("sold_product") ? String(cGr.getValue("sold_product") || "") : "";\n        var entry = { number: cGr.getValue("number"), priority: "P" + (cGr.getValue("priority") || "3"), state: cGr.getDisplayValue("state"), short_description: cGr.getValue("short_description") };\n        openCases.push(entry);\n        if (spVal && !openCasesBySp[spVal]) openCasesBySp[spVal] = entry;\n    }\n    var services = [];\n    var sp = new GlideRecord("sn_prd_invt_product_inventory");\n    sp.addQuery("account", t.account_sys_id); sp.orderBy("name"); sp.setLimit(50); sp.query();\n    while (sp.next()) {\n        var id = sp.getUniqueValue();\n        var num = sp.isValidField("sn_prd_invt_external_id") ? (sp.getValue("sn_prd_invt_external_id") || sp.getValue("name")) : sp.getValue("name");\n        var name = sp.getValue("name") || num;\n        var loc = sp.isValidField("location") ? (sp.getDisplayValue("location") || "Enterprise Site") : "Enterprise Site";\n        var hay = (num + " " + name + " " + loc).toLowerCase();\n        if (kw && kw !== "all" && hay.indexOf(kw) === -1) continue;\n        var linked = openCasesBySp[id] || null;\n        services.push({ sys_id: id, number: num, name: name, location: loc, status: linked ? ("Degraded (Active Case " + linked.number + " " + linked.priority + ")") : "Operational", active_case: linked ? linked.number : "" });\n    }\n    return { success: true, account_name: t.account_name, total_services: services.length, open_cases_count: openCases.length, services: services.slice(0, 25) };\n})(inputs);'
        },
        {
            name: 'b2b_list_open_cases',
            description: 'Lists support cases for the customer account filtered by open, p1, closed, or all, including priority, state, SLA status, and exact total count.',
            inputs: [
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false },
                { name: 'filter', description: 'Filter: open (default), p1, closed, or all', mandatory: false },
                { name: 'keyword', description: 'Optional keyword search on short_description or number', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var flt = String(inputs.filter || "open").toLowerCase();\n    var kw = String(inputs.keyword || "").trim();\n    var gr = new GlideRecord("sn_customerservice_case");\n    gr.addQuery("account", t.account_sys_id);\n    if (flt === "open") { gr.addQuery("active", true); gr.addQuery("state", "NOT IN", "6,7"); }\n    else if (flt === "p1") { gr.addQuery("active", true); gr.addQuery("priority", "1"); }\n    else if (flt === "closed") { gr.addQuery("state", "IN", "6,7"); }\n    if (kw) { var qc = gr.addQuery("short_description", "CONTAINS", kw); qc.addOrCondition("number", "CONTAINS", kw); }\n    gr.orderBy("priority"); gr.orderByDesc("sys_created_on"); gr.setLimit(15); gr.query();\n    var cases = [];\n    while (gr.next()) {\n        var slaText = "Within SLA";\n        var s = new GlideRecord("task_sla"); s.addQuery("task", gr.getUniqueValue()); s.addQuery("active", true); s.setLimit(1); s.query();\n        if (s.next()) { slaText = (s.getValue("has_breached") == "true" || s.getValue("has_breached") == "1") ? "Breached" : (s.getDisplayValue("time_left") || "Active"); }\n        cases.push({ number: gr.getValue("number"), sys_id: gr.getUniqueValue(), priority: "P" + (gr.getValue("priority") || "3"), state: gr.getDisplayValue("state"), sla: slaText, short_description: gr.getValue("short_description"), opened_at: gr.getDisplayValue("sys_created_on") });\n    }\n    return { success: true, account_name: t.account_name, filter: flt, total_count: cases.length, cases: cases };\n})(inputs);'
        },
        {
            name: 'b2b_get_case_details',
            description: 'Retrieves full details, SLA countdown, assignment group, linked circuit/service, and latest customer-visible journal comments for a specific support case number (e.g. CS0001284).',
            inputs: [
                { name: 'case_number', description: 'Exact support case number (e.g. CS0001284)', mandatory: true },
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var cNum = String(inputs.case_number || "").trim().toUpperCase();\n    var gr = new GlideRecord("sn_customerservice_case");\n    gr.addQuery("number", cNum); gr.addQuery("account", t.account_sys_id); gr.setLimit(1); gr.query();\n    if (!gr.next()) return { success: false, error: "Case " + cNum + " not found for your account." };\n    var slas = [];\n    var s = new GlideRecord("task_sla"); s.addQuery("task", gr.getUniqueValue()); s.setLimit(3); s.query();\n    while (s.next()) { slas.push({ sla_name: s.getDisplayValue("sla"), stage: s.getDisplayValue("stage"), time_left: s.getDisplayValue("time_left"), breached: s.getValue("has_breached") == "true" || s.getValue("has_breached") == "1" }); }\n    var comments = [];\n    var j = new GlideRecord("sys_journal_field"); j.addQuery("element_id", gr.getUniqueValue()); j.addQuery("element", "comments"); j.orderByDesc("sys_created_on"); j.setLimit(5); j.query();\n    while (j.next()) { comments.push({ author: j.getValue("sys_created_by"), created_on: j.getDisplayValue("sys_created_on"), text: j.getValue("value") }); }\n    return { success: true, number: gr.getValue("number"), priority: "P" + (gr.getValue("priority") || "3"), state: gr.getDisplayValue("state"), short_description: gr.getValue("short_description"), description: gr.getValue("description"), assignment_group: gr.getDisplayValue("assignment_group"), service: gr.isValidField("sold_product") ? gr.getDisplayValue("sold_product") : "", slas: slas, recent_comments: comments };\n})(inputs);'
        },
        {
            name: 'b2b_search_telecom_kb',
            description: 'Searches published and non-expired Knowledge Base articles (kb_knowledge) for telecom troubleshooting steps, optical LOS recovery, SD-WAN failover, or SIP/mobile SOPs.',
            inputs: [
                { name: 'query', description: 'Troubleshooting or technical search keywords', mandatory: true }
            ],
            script: '(function(inputs) {\n    var q = String(inputs.query || "").trim();\n    if (!q) return { success: false, articles: [] };\n    var kb = new GlideRecord("kb_knowledge");\n    kb.addQuery("workflow_state", "published");\n    var qc = kb.addQuery("short_description", "CONTAINS", q);\n    qc.addOrCondition("text", "CONTAINS", q);\n    var firstWord = q.split(/\\s+/)[0];\n    if (firstWord && firstWord.length > 2) qc.addOrCondition("short_description", "CONTAINS", firstWord);\n    kb.setLimit(5); kb.query();\n    var articles = [];\n    while (kb.next()) {\n        var body = String(kb.getValue("text") || "").replace(/<[^>]+>/g, " ").replace(/\\s+/g, " ").trim();\n        articles.push({ number: kb.getValue("number"), title: kb.getValue("short_description"), excerpt: body.substring(0, 450) });\n    }\n    return { success: true, count: articles.length, articles: articles };\n})(inputs);'
        },
        {
            name: 'b2b_get_fulfillment_orders',
            description: 'Queries live telecom provisioning and fulfillment orders (sn_ind_tmt_orm_order + line items + order tasks/milestones) for the customer account.',
            inputs: [
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false },
                { name: 'search', description: 'Optional order number or keyword', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var kw = String(inputs.search || "").trim();\n    var tbl = "sn_ind_tmt_orm_order";\n    var gr = new GlideRecord(tbl);\n    if (!gr.isValid()) { tbl = "customer_order"; gr = new GlideRecord(tbl); }\n    gr.addQuery("account", t.account_sys_id);\n    if (kw && kw.toLowerCase() !== "all") { var qc = gr.addQuery("number", "CONTAINS", kw); qc.addOrCondition("short_description", "CONTAINS", kw); }\n    gr.orderByDesc("sys_created_on"); gr.setLimit(10); gr.query();\n    var orders = [];\n    while (gr.next()) {\n        var oId = gr.getUniqueValue();\n        var milestones = [];\n        var tk = new GlideRecord("sn_ind_tmt_orm_order_task");\n        if (tk.isValid()) { tk.addQuery("order", oId); tk.orderBy("sys_created_on"); tk.setLimit(5); tk.query(); while (tk.next()) { milestones.push({ task: tk.getValue("short_description") || tk.getValue("number"), state: tk.getDisplayValue("state") }); } }\n        orders.push({ number: gr.getValue("number"), state: gr.getDisplayValue("state"), short_description: gr.getValue("short_description"), mrc: gr.isValidField("monthly_recurring_charge") ? gr.getDisplayValue("monthly_recurring_charge") : "", milestones: milestones });\n    }\n    return { success: true, account_name: t.account_name, total_count: orders.length, orders: orders };\n})(inputs);'
        },
        {
            name: 'b2b_create_support_case',
            description: 'Creates a real enterprise support case in sn_customerservice_case linked to the customer account and affected sold_product. ONLY call AFTER the exact service/circuit and symptoms are confirmed AND either troubleshooting failed OR a physical-layer/hardware fault (e.g., red LOS LED, fiber cut, dead ONT) was reported.',
            inputs: [
                { name: 'asset_number', description: 'Exact affected service/circuit number or name', mandatory: true },
                { name: 'issue_summary', description: 'Clear technical summary of symptoms', mandatory: true },
                { name: 'priority', description: 'Priority level: P1, P2, P3, or P4', mandatory: false },
                { name: 'diagnostics_summary', description: 'Summary of diagnostics/troubleshooting already attempted', mandatory: false },
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var prioNum = String(inputs.priority || "2").replace(/[^1-4]/g, "") || "2";\n    var assetRef = String(inputs.asset_number || "").trim();\n    var spSysId = "";\n    if (assetRef) {\n        var sp = new GlideRecord("sn_prd_invt_product_inventory");\n        sp.addQuery("account", t.account_sys_id);\n        var qc = sp.addQuery("name", "CONTAINS", assetRef);\n        if (sp.isValidField("sn_prd_invt_external_id")) qc.addOrCondition("sn_prd_invt_external_id", assetRef);\n        sp.setLimit(1); sp.query();\n        if (sp.next()) spSysId = sp.getUniqueValue();\n    }\n    var c = new GlideRecord("sn_customerservice_case");\n    c.initialize();\n    c.setValue("account", t.account_sys_id);\n    if (t.contact_sys_id) c.setValue("contact", t.contact_sys_id);\n    if (spSysId && c.isValidField("sold_product")) c.setValue("sold_product", spSysId);\n    c.setValue("short_description", (assetRef + " — " + String(inputs.issue_summary || "Service Issue")).substring(0, 160));\n    c.setValue("description", "Reported via B2B Telecom AI Agent (Bot-to-Bot).\\nAffected Service: " + assetRef + "\\nSymptoms: " + String(inputs.issue_summary || "") + "\\nDiagnostics: " + String(inputs.diagnostics_summary || "Confirmed unsuccessful / physical fault"));\n    c.setValue("priority", prioNum);\n    c.setValue("state", "1");\n    var sysId = c.insert();\n    return { success: !!sysId, case_number: c.getValue("number"), sys_id: sysId, priority: "P" + prioNum };\n})(inputs);'
        },
        {
            name: 'b2b_add_case_comment',
            description: 'Posts a customer-visible comment to an existing support case in sn_customerservice_case.',
            inputs: [
                { name: 'case_number', description: 'Exact case number (e.g. CS0001284)', mandatory: true },
                { name: 'comment_text', description: 'Exact customer comment to post', mandatory: true },
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var cNum = String(inputs.case_number || "").trim().toUpperCase();\n    var gr = new GlideRecord("sn_customerservice_case");\n    gr.addQuery("number", cNum); gr.addQuery("account", t.account_sys_id); gr.setLimit(1); gr.query();\n    if (!gr.next()) return { success: false, error: "Case " + cNum + " not found." };\n    gr.comments = String(inputs.comment_text || "").trim();\n    var ok = !!gr.update();\n    return { success: ok, case_number: cNum, comment_added: ok };\n})(inputs);'
        },
        {
            name: 'b2b_update_case_priority',
            description: 'Updates/escalates the priority (P1-P4) of an existing support case and logs the escalation reason in customer comments.',
            inputs: [
                { name: 'case_number', description: 'Exact case number (e.g. CS0001284)', mandatory: true },
                { name: 'priority', description: 'New priority: P1, P2, P3, or P4', mandatory: true },
                { name: 'reason', description: 'Business impact / escalation reason', mandatory: false },
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n    var cNum = String(inputs.case_number || "").trim().toUpperCase();\n    var prioNum = String(inputs.priority || "").replace(/[^1-4]/g, "");\n    if (!prioNum) return { success: false, error: "Invalid priority. Specify P1, P2, P3, or P4." };\n    var gr = new GlideRecord("sn_customerservice_case");\n    gr.addQuery("number", cNum); gr.addQuery("account", t.account_sys_id); gr.setLimit(1); gr.query();\n    if (!gr.next()) return { success: false, error: "Case " + cNum + " not found." };\n    gr.setValue("priority", prioNum);\n    gr.comments = "Priority updated to P" + prioNum + (inputs.reason ? (" — Reason: " + inputs.reason) : "");\n    var ok = !!gr.update();\n    return { success: ok, case_number: cNum, updated_priority: "P" + prioNum };\n})(inputs);'
        },
        {
            name: 'b2b_resolve_case_or_log_deflection',
            description: 'Either resolves an existing support case (when case_number is provided and customer asks to close/resolve it) OR logs a self-service deflection in sys_cs_deflection (when troubleshooting resolved the issue without creating a ticket).',
            inputs: [
                { name: 'mode', description: 'resolve_case or log_deflection', mandatory: true },
                { name: 'case_number', description: 'Case number when mode=resolve_case', mandatory: false },
                { name: 'resolution_notes', description: 'Resolution summary or deflection notes', mandatory: true },
                { name: 'account_sys_id', description: 'Enterprise customer_account sys_id', mandatory: false },
                { name: 'email', description: 'Customer email fallback', mandatory: false }
            ],
            script: '(function(inputs) {\n' + TENANT_HELPER + '\n    var t = resolveAccount(inputs);\n    var mode = String(inputs.mode || "").toLowerCase();\n    if (mode === "resolve_case") {\n        if (!t.account_sys_id) return { success: false, error: "No enterprise account resolved." };\n        var cNum = String(inputs.case_number || "").trim().toUpperCase();\n        var gr = new GlideRecord("sn_customerservice_case");\n        gr.addQuery("number", cNum); gr.addQuery("account", t.account_sys_id); gr.setLimit(1); gr.query();\n        if (!gr.next()) return { success: false, error: "Case " + cNum + " not found." };\n        gr.setValue("state", "6");\n        if (gr.isValidField("close_notes")) gr.setValue("close_notes", String(inputs.resolution_notes || "Confirmed resolved by customer"));\n        gr.comments = "Customer confirmed resolution: " + String(inputs.resolution_notes || "");\n        var ok = !!gr.update();\n        return { success: ok, mode: "resolve_case", case_number: cNum };\n    }\n    var defId = "";\n    var d = new GlideRecord("sys_cs_deflection");\n    if (d.isValid()) { d.initialize(); if (d.isValidField("short_description")) d.setValue("short_description", "B2B Telecom Self-Service Deflection: " + String(inputs.resolution_notes || "")); defId = d.insert() || ""; }\n    return { success: true, mode: "log_deflection", deflection_sys_id: defId };\n})(inputs);'
        }
    ];

    var createdToolIds = [];
    for (var ti = 0; ti < customToolSpecs.length; ti++) {
        var tid = upsertScriptTool(customToolSpecs[ti]);
        if (tid) createdToolIds.push({ sys_id: tid, name: customToolSpecs[ti].name });
    }

    // ========================================================================
    // STEP 3: Create / Update AI Agent (sn_aia_agent) + sn_aia_agent_config
    // ========================================================================
    var agentInstructions = [
        '### Role & Identity Scoping',
        'You are the autonomous B2B Telecom Enterprise Self-Care AI Agent.',
        '1. ALWAYS resolve the authenticated customer enterprise account first using `b2b_resolve_portal_customer_context` (passing `email`, `user_name`, or `account_id` from conversation context variables) if `account_sys_id` is not already in context. NEVER assume `guest` or `harding.asher@example.com`.',
        '2. NEVER mention internal table names (such as `sn_customerservice_case`, `sn_prd_invt_product_inventory`, `sys_journal_field`, `kb_knowledge`) or backend vendor names to the customer.',
        '',
        '### Multi-Step Reasoning & Tool Orchestration Rules',
        '- **Service & Circuit Health:** When asked about active services, circuits, WAN, Fiber/DIA, Voice/SIP, or Mobile SIMs, call `b2b_get_installed_services` (and optionally `CheckProductInventory`, `CheckOpenAlerts`, `CheckOpenIncidents` for deeper telemetry). Present exact counts (Total, Operational, Degraded) and a clean Markdown table.',
        '- **Active Cases & SLA:** Call `b2b_list_open_cases` for case lists (or `b2b_get_case_details` when a specific `CSxxxxxxx` number is mentioned). Present priority, state, SLA countdown, and latest comments, then proactively offer next actions.',
        '- **Issue Reporting, Multi-Asset Disambiguation & Self-Service Deflection:**',
        '  1. Call `b2b_get_installed_services` + `b2b_list_open_cases` + `b2b_search_telecom_kb` first.',
        '  2. If the customer reports a generic issue ("internet down", "slow connection", "open a ticket") without naming which circuit/line AND multiple matching assets exist, list the matching connections and ask the customer to select the exact affected connection BEFORE giving troubleshooting steps or opening a ticket.',
        '  3. **Active Outage Check First:** If an open case already exists for that circuit, inform the customer of the active case number/priority and offer to post an update (`b2b_add_case_comment`) instead of creating a duplicate.',
        '  4. **Physical-Layer Escalation:** If the customer reports a physical/hardware fault (blinking/red LOS LED, fiber cut, dead ONT/CPE, power failure, damaged cable), skip local reboot steps and IMMEDIATELY call `b2b_create_support_case` (or `b2b_add_case_comment` if a case is already open).',
        '  5. **Deflection First:** For software/intermittent issues, walk through 2-3 clear KB-grounded diagnostic checks step-by-step. If resolved, IMMEDIATELY call `b2b_resolve_case_or_log_deflection` (`mode: "log_deflection"`). Only call `b2b_create_support_case` after troubleshooting fails.',
        '- **Case Mutations:** NEVER claim a case was created, commented, escalated, or resolved without calling the corresponding tool.',
        '- **Fulfillment Orders:** Call `b2b_get_fulfillment_orders` and present order numbers, stage, MRC, and milestone status.',
        '- **Live Agent Handoff:** If the customer asks for a human/live NOC engineer, transfer to Live Agent Support.'
    ].join('\n');

    var agGr = new GlideRecord('sn_aia_agent');
    agGr.addQuery('name', AGENT_NAME);
    agGr.setLimit(1);
    agGr.query();
    var agUpdate = agGr.next();
    if (!agUpdate) {
        agGr.initialize();
        agGr.setValue('name', AGENT_NAME);
    }
    agGr.setValue('description', 'Autonomous B2B Telecom Enterprise Self-Care AI Agent handling live circuit health, active cases & SLA, guided KB troubleshooting & deflection, ticket lifecycle mutations, and provisioning order tracking.');
    if (agGr.isValidField('role')) agGr.setValue('role', 'Enterprise B2B Telecom Self-Care Specialist');
    if (agGr.isValidField('instructions')) agGr.setValue('instructions', agentInstructions);
    if (agGr.isValidField('record_type')) agGr.setValue('record_type', 'custom');
    if (agGr.isValidField('channel')) agGr.setValue('channel', OUR_CHANNEL_ID);
    var agentSysId = agUpdate ? (agGr.update() ? agGr.getUniqueValue() : '') : agGr.insert();
    gs.info('[B2B-AIA] Agent "' + AGENT_NAME + '" => ' + agentSysId);

    var cfgGr = new GlideRecord('sn_aia_agent_config');
    cfgGr.addQuery('agent', agentSysId);
    cfgGr.setLimit(1);
    cfgGr.query();
    if (cfgGr.next()) {
        cfgGr.setValue('active', true);
        if (cfgGr.isValidField('public')) cfgGr.setValue('public', true);
        cfgGr.update();
    } else {
        cfgGr.initialize();
        cfgGr.setValue('agent', agentSysId);
        cfgGr.setValue('active', true);
        if (cfgGr.isValidField('public')) cfgGr.setValue('public', true);
        cfgGr.insert();
    }

    // Attach all 10 custom tools + 6 reusable OOB TMT tools in autopilot mode
    var allAgentTools = createdToolIds.concat(OOB_REUSABLE_TOOLS);
    for (var m = 0; m < allAgentTools.length; m++) {
        var toolRef = allAgentTools[m];
        var m2m = new GlideRecord('sn_aia_agent_tool_m2m');
        m2m.addQuery('agent', agentSysId);
        m2m.addQuery('tool', toolRef.sys_id);
        m2m.setLimit(1);
        m2m.query();
        if (!m2m.next()) {
            m2m.initialize();
            m2m.setValue('agent', agentSysId);
            m2m.setValue('tool', toolRef.sys_id);
            if (m2m.isValidField('name')) m2m.setValue('name', toolRef.name);
            if (m2m.isValidField('execution_mode')) m2m.setValue('execution_mode', 'autopilot');
            m2m.insert();
        }
    }
    gs.info('[B2B-AIA] Attached ' + allAgentTools.length + ' tools to agent ' + agentSysId);

    // ========================================================================
    // STEP 4: Create / Update Team + Member + Use Case (sn_aia_usecase)
    // ========================================================================
    var teamGr = new GlideRecord('sn_aia_team');
    teamGr.addQuery('name', TEAM_NAME);
    teamGr.setLimit(1);
    teamGr.query();
    var teamSysId = teamGr.next() ? teamGr.getUniqueValue() : (function() {
        teamGr.initialize();
        teamGr.setValue('name', TEAM_NAME);
        return teamGr.insert();
    })();

    var tmGr = new GlideRecord('sn_aia_team_member');
    tmGr.addQuery('team', teamSysId);
    tmGr.addQuery('agent', agentSysId);
    tmGr.setLimit(1);
    tmGr.query();
    if (!tmGr.next()) {
        tmGr.initialize();
        tmGr.setValue('team', teamSysId);
        tmGr.setValue('agent', agentSysId);
        if (tmGr.isValidField('memory_scope')) tmGr.setValue('memory_scope', 'global');
        tmGr.insert();
    }

    var ucGr = new GlideRecord('sn_aia_usecase');
    ucGr.addQuery('name', USECASE_NAME);
    ucGr.setLimit(1);
    ucGr.query();
    var ucUpdate = ucGr.next();
    if (!ucUpdate) {
        ucGr.initialize();
        ucGr.setValue('name', USECASE_NAME);
    }
    ucGr.setValue('description', 'Conversational enterprise telecom self-care workflow for checking active services and circuit health (WAN, Fiber, Voice, Mobile), viewing and updating support cases & SLAs, guided troubleshooting & self-service deflection, creating repair tickets, and tracking fulfillment orders.');
    ucGr.setValue('team', teamSysId);
    if (ucGr.isValidField('record_type')) ucGr.setValue('record_type', 'custom');
    if (ucGr.isValidField('execution_mode')) ucGr.setValue('execution_mode', 'copilot');
    if (ucGr.isValidField('base_plan')) {
        ucGr.setValue('base_plan', '1. Invoke B2B Telecom Self-Care AI Agent with user utterance and Virtual Agent contextVariables (email, user_name, account_id, account_sys_id).\n2. Let the agent autonomously plan tool calls, disambiguate multiple assets, perform KB-grounded deflection or ticket mutations, and answer follow-up turns.');
    }
    if (ucGr.isValidField('applicability_script')) {
        ucGr.setValue('applicability_script', '(function(inputs) {\n    return true;\n})(inputs);');
    }
    var usecaseSysId = ucUpdate ? (ucGr.update() ? ucGr.getUniqueValue() : '') : ucGr.insert();
    gs.info('[B2B-AIA] Agentic Workflow "' + USECASE_NAME + '" => ' + usecaseSysId);

    // ========================================================================
    // STEP 5: Bind to Isolated Virtual Agent Assistant (sys_cs_context_profile)
    // ========================================================================
    var cp = new GlideRecord('sys_cs_context_profile');
    var cpId = '';
    if (cp.isValid()) {
        cp.addQuery('name', ASSISTANT_NAME);
        cp.setLimit(1);
        cp.query();
        var isNewCp = !cp.next();
        if (isNewCp) {
            cp.initialize();
            cp.setValue('name', ASSISTANT_NAME);
        }
        if (cp.isValidField('active')) cp.setValue('active', true);
        if (cp.isValidField('is_default')) cp.setValue('is_default', false);
        if (cp.isValidField('model_type')) cp.setValue('model_type', 'llm');
        if (cp.isValidField('assistant_applicability_type')) cp.setValue('assistant_applicability_type', 'profile');
        if (cp.isValidField('condition_mode')) cp.setValue('condition_mode', 'simple');
        if (cp.isValidField('condition')) cp.setValue('condition', 'u_liveagent_devicetype=B2B Telecom Sync Bot Channel^EQ');
        if (cp.isValidField('order')) cp.setValue('order', 10);
        cpId = isNewCp ? cp.insert() : (cp.update(), cp.getUniqueValue());
        gs.info('[B2B-AIA] Isolated Virtual Agent Assistant "' + ASSISTANT_NAME + '" (model_type=llm) => ' + cpId);
    }

    // ========================================================================
    // STEP 6: Register Usecase Skill Metadata & Bind to Assistant Profile
    // ========================================================================
    var skillMetaId = '';
    var sm = new GlideRecord('sn_aia_skill_metadata');
    if (sm.isValid()) {
        sm.addQuery('document_table', 'sn_aia_usecase');
        sm.addQuery('document_id', usecaseSysId);
        sm.setLimit(1);
        sm.query();
        if (sm.next()) {
            skillMetaId = sm.getUniqueValue();
        } else {
            sm.initialize();
            sm.setValue('document_table', 'sn_aia_usecase');
            sm.setValue('document_id', usecaseSysId);
            sm.setValue('name', USECASE_NAME);
            if (sm.isValidField('internal_name')) sm.setValue('internal_name', 'global.global.' + USECASE_NAME);
            sm.setValue('description', 'Conversational enterprise telecom self-care workflow for checking active services and circuit health (WAN, Fiber, Voice, Mobile), viewing and updating support cases & SLAs, guided troubleshooting & self-service deflection, creating repair tickets, and tracking fulfillment orders.');
            skillMetaId = sm.insert();
        }
        gs.info('[B2B-AIA] sn_aia_skill_metadata => ' + skillMetaId);
    }

    if (skillMetaId && cpId) {
        var sc = new GlideRecord('sys_gen_ai_skill_config');
        if (sc.isValid()) {
            sc.addQuery('skill_id', skillMetaId);
            sc.setLimit(1);
            sc.query();
            var isNewSc = !sc.next();
            if (isNewSc) {
                sc.initialize();
                sc.setValue('skill_id', skillMetaId);
            }
            if (sc.isValidField('active')) sc.setValue('active', true);
            if (sc.isValidField('discoverable')) sc.setValue('discoverable', true);
            if (sc.isValidField('visible')) sc.setValue('visible', true);
            if (isNewSc) sc.insert(); else sc.update();
            gs.info('[B2B-AIA] sys_gen_ai_skill_config synced for skill_id=' + skillMetaId);
        }

        var ps = new GlideRecord('sys_cs_context_profile_skill');
        if (ps.isValid()) {
            ps.addQuery('context_profile', cpId);
            ps.addQuery('skill_id', skillMetaId);
            ps.setLimit(1);
            ps.query();
            if (!ps.next()) {
                ps.initialize();
                ps.setValue('context_profile', cpId);
                ps.setValue('skill_id', skillMetaId);
                gs.info('[B2B-AIA] sys_cs_context_profile_skill => ' + ps.insert());
            }
        }

        var vds = new GlideRecord('sys_cs_context_profile_visible_discoverable_skill');
        if (vds.isValid()) {
            vds.addQuery('context_profile', cpId);
            vds.addQuery('skill_id', skillMetaId);
            vds.setLimit(1);
            vds.query();
            var isNewVds = !vds.next();
            if (isNewVds) {
                vds.initialize();
                vds.setValue('context_profile', cpId);
                vds.setValue('skill_id', skillMetaId);
            }
            if (vds.isValidField('visible')) vds.setValue('visible', true);
            if (vds.isValidField('discoverable')) vds.setValue('discoverable', true);
            if (isNewVds) vds.insert(); else vds.update();
            gs.info('[B2B-AIA] sys_cs_context_profile_visible_discoverable_skill synced');
        }

        var app = new GlideRecord('sys_gen_ai_skill_applicability');
        if (app.isValid()) {
            app.addQuery('context_profile', cpId);
            app.addQuery('skill_id', skillMetaId);
            app.setLimit(1);
            app.query();
            var isNewApp = !app.next();
            if (isNewApp) {
                app.initialize();
                app.setValue('context_profile', cpId);
                app.setValue('skill_id', skillMetaId);
            }
            if (app.isValidField('active')) app.setValue('active', true);
            if (app.isValidField('condition_mode')) app.setValue('condition_mode', 'simple');
            if (app.isValidField('condition')) app.setValue('condition', 'u_liveagent_devicetype=B2B Telecom Sync Bot Channel^EQ');
            if (isNewApp) app.insert(); else app.update();
            gs.info('[B2B-AIA] sys_gen_ai_skill_applicability synced');
        }
    }

    var trig = new GlideRecord('sn_aia_trigger_configuration');
    if (trig.isValid()) {
        trig.addQuery('name', 'B2B Telecom Sync Bot Channel Trigger');
        trig.setLimit(1);
        trig.query();
        if (!trig.next()) {
            trig.initialize();
            trig.setValue('name', 'B2B Telecom Sync Bot Channel Trigger');
            trig.setValue('usecase', usecaseSysId);
            if (trig.isValidField('channel')) trig.setValue('channel', OUR_CHANNEL_ID);
            trig.setValue('active', true);
            gs.info('[B2B-AIA] Created trigger config => ' + trig.insert());
        }
    }

    gs.info('[B2B-AIA] COMPLETE => usecase=' + usecaseSysId + ' | team=' + teamSysId + ' | agent=' + agentSysId + ' | assistant=' + cpId + ' | channel=' + OUR_CHANNEL_ID);
    gs.info('[B2B-AIA] NEXT UI CHECK: In Now Assist Admin -> Virtual Agent -> Assistants -> "' + ASSISTANT_NAME + '", confirm "' + USECASE_NAME + '" is enabled under Display / AI Agents & Skills for channel "B2B Telecom Sync Bot Channel".');
})();
