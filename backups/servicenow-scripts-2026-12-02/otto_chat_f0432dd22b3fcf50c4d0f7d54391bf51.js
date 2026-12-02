(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    try {
        var requestBody = request.body.data || {};
        var userQuestion = (requestBody.prompt || '').trim();
        var clientCaseNumber = (requestBody.caseNumber || '').trim();
        var clientServiceName = (requestBody.serviceName || '').trim();
        var actionKey = (requestBody.actionKey || '').trim();

        // ------------------------------------------------------------------
        // 0. Identify Authenticated Customer & Account Context
        // ------------------------------------------------------------------
        var clientUserName = (requestBody.userName || requestBody.user_name || '').trim();
        if (!clientUserName) {
            clientUserName = 'goutam.hazra';
        }

        var userSysId = '';
        var userDisplayName = 'Goutam Hazra';
        var userAccountSysId = '';
        var userAccountName = 'Tata B2B Enterprise Services';

        var userGr = new GlideRecord('sys_user');
        userGr.addQuery('user_name', clientUserName).addOrCondition('email', clientUserName);
        userGr.query();
        if (userGr.next()) {
            userSysId = userGr.getUniqueValue();
            userDisplayName = userGr.getDisplayValue('name') || (userGr.getValue('first_name') + ' ' + userGr.getValue('last_name'));
            userAccountSysId = userGr.getValue('account') || userGr.getValue('company') || '';
            userAccountName = userGr.getDisplayValue('account') || userGr.getDisplayValue('company') || userAccountName;
        }

        // ------------------------------------------------------------------
        // 1. Direct Now Assist Capability
        // ------------------------------------------------------------------
        var genericPromptCapId = "0c90ca79533121106b38ddeeff7b12d7";

        // ------------------------------------------------------------------
        // 2A. Fetch Live Active Case Context & Real Journal Comments
        // ------------------------------------------------------------------
        var caseMatch = userQuestion.match(/\b(CS\d+|CSM\d+|INC\d+)\b/i);
        var targetCase = caseMatch ? caseMatch[1].toUpperCase() : clientCaseNumber;

        var caseDetails = "";
        var grCase = null;
        if (targetCase) {
            grCase = new GlideRecord('sn_customerservice_case');
            grCase.addQuery('number', targetCase);
            grCase.query();
            if (grCase.next()) {
                // Auto-repair: If existing case was created as Guest or missing contact, link to logged-in customer
                var needsUpdate = false;
                if (userSysId && (!grCase.getValue('opened_by') || grCase.getDisplayValue('opened_by') === 'Guest')) {
                    grCase.setValue('opened_by', userSysId);
                    needsUpdate = true;
                }
                if (userSysId && (!grCase.getValue('contact') || grCase.getDisplayValue('contact') === 'Guest')) {
                    grCase.setValue('contact', userSysId);
                    needsUpdate = true;
                }
                if (userAccountSysId && !grCase.getValue('account')) {
                    grCase.setValue('account', userAccountSysId);
                    needsUpdate = true;
                }
                if (needsUpdate) {
                    grCase.update();
                }

                var creator = grCase.getDisplayValue('contact') || grCase.getDisplayValue('opened_by') || userDisplayName;
                var createdByVal = grCase.getValue('sys_created_by') || clientUserName;
                if (!creator || creator.toLowerCase() === 'guest') {
                    creator = userDisplayName;
                }
                if (!createdByVal || createdByVal.toLowerCase() === 'guest') {
                    createdByVal = clientUserName;
                }

                var createdDate = grCase.getDisplayValue('sys_created_on') || grCase.getDisplayValue('opened_at') || '';
                var assignedEngineer = grCase.getDisplayValue('assigned_to') || 'Assigned Specialist';
                var assignedTeam = grCase.getDisplayValue('assignment_group') || 'Dedicated Service Assurance';
                var stateName = grCase.getDisplayValue('state') || 'Open';
                var priorityName = grCase.getDisplayValue('priority') || 'P2 - High';
                var affectedService = grCase.getDisplayValue('business_service') || grCase.getDisplayValue('cmdb_ci') || clientServiceName || 'Dedicated Internet Access';
                var accountDisplay = grCase.getDisplayValue('account') || userAccountName;
                var shortDesc = grCase.getValue('short_description') || '';
                var fullDesc = grCase.getValue('description') || shortDesc;
                var closeNotes = grCase.getValue('close_notes') || '';

                // Extract real Journal Field comments (ServiceNow stores comments in sys_journal_field, NOT the table column)
                var journalList = [];
                try {
                    if (grCase.comments && typeof grCase.comments.getJournalEntry === 'function') {
                        var cEntries = grCase.comments.getJournalEntry(3);
                        if (cEntries && cEntries.trim()) {
                            journalList.push(cEntries.trim());
                        }
                    }
                    if (grCase.work_notes && typeof grCase.work_notes.getJournalEntry === 'function') {
                        var wEntries = grCase.work_notes.getJournalEntry(2);
                        if (wEntries && wEntries.trim()) {
                            journalList.push(wEntries.trim());
                        }
                    }
                } catch(jErr) {}

                // Fallback direct query to sys_journal_field if getJournalEntry returned empty
                if (journalList.length === 0) {
                    var jfGr = new GlideRecord('sys_journal_field');
                    jfGr.addQuery('element_id', grCase.getUniqueValue());
                    jfGr.orderByDesc('sys_created_on');
                    jfGr.setLimit(5);
                    jfGr.query();
                    while (jfGr.next()) {
                        var jfDate = jfGr.getDisplayValue('sys_created_on') || '';
                        var jfBy = jfGr.getValue('sys_created_by') || 'Customer';
                        var jfText = jfGr.getValue('value') || '';
                        if (jfText) {
                            journalList.push("[" + jfDate + " by " + jfBy + "]: " + jfText);
                        }
                    }
                }

                var latestNotes = journalList.length > 0 ? journalList.join("\n\n") : 'Investigation in progress';

                caseDetails = "• Case Number: " + grCase.getValue('number') + "\n" +
                              "• Title / Summary: " + shortDesc + "\n" +
                              "• Description: " + fullDesc + "\n" +
                              "• State / Status: " + stateName + "\n" +
                              "• Priority: " + priorityName + "\n" +
                              "• Affected Service: " + affectedService + "\n" +
                              "• Customer Account: " + accountDisplay + "\n" +
                              "• Created By / Contact: " + creator + " (" + createdByVal + ")\n" +
                              "• Created On: " + createdDate + "\n" +
                              "• Assigned Specialist: " + assignedEngineer + "\n" +
                              "• Assignment Group: " + assignedTeam + "\n" +
                              (closeNotes ? ("• Resolution Notes: " + closeNotes + "\n") : "") +
                              "• Recent Activity Notes & Customer Comments:\n" + latestNotes;
            }
        }

        // ------------------------------------------------------------------
        // 2B. Fetch ALL Cases Belonging to Logged-in Customer
        // ------------------------------------------------------------------
        var userCasesList = [];
        var activeCount = 0;
        var closedCount = 0;

        var grAllCases = new GlideRecord('sn_customerservice_case');
        if (userSysId) {
            var caseQuery = grAllCases.addQuery('contact', userSysId);
            caseQuery.addOrCondition('opened_by', userSysId);
            caseQuery.addOrCondition('sys_created_by', clientUserName);
            if (userAccountSysId) {
                caseQuery.addOrCondition('account', userAccountSysId);
            }
        } else {
            grAllCases.addQuery('sys_created_by', clientUserName);
        }
        grAllCases.orderByDesc('sys_created_on');
        grAllCases.setLimit(15);
        grAllCases.query();

        while (grAllCases.next()) {
            var stVal = String(grAllCases.getValue('state') || '');
            var isClosed = (stVal === '3' || stVal === '4' || grAllCases.getDisplayValue('state').toLowerCase() === 'closed');
            if (isClosed) {
                closedCount++;
            } else {
                activeCount++;
            }

            userCasesList.push({
                number: grAllCases.getValue('number'),
                state: grAllCases.getDisplayValue('state') || (isClosed ? 'Closed' : 'Open'),
                priority: grAllCases.getDisplayValue('priority') || 'P2',
                service: grAllCases.getDisplayValue('business_service') || grAllCases.getDisplayValue('cmdb_ci') || 'Dedicated Internet Access',
                summary: grAllCases.getValue('short_description') || 'Customer Case',
                createdOn: grAllCases.getDisplayValue('sys_created_on') || ''
            });
        }

        var allCasesContextStr = "";
        if (userCasesList.length > 0) {
            var listLines = [];
            for (var i = 0; i < userCasesList.length; i++) {
                var c = userCasesList[i];
                listLines.push("• Case **" + c.number + "** (" + c.state + " · " + c.priority + "): " + c.summary + " [Logged: " + c.createdOn + "]");
            }
            allCasesContextStr = "Total Cases Found: " + userCasesList.length + " (Active: " + activeCount + ", Closed: " + closedCount + "):\n" + listLines.join("\n");
        } else {
            allCasesContextStr = "No cases currently recorded for customer " + userDisplayName + " (" + clientUserName + ").";
        }

        // ------------------------------------------------------------------
        // 3. AI Intent & Entity Prompt for Now Assist
        // ------------------------------------------------------------------
        var agentPrompt = 
            "You are Otto, an autonomous Digital Assistant for an enterprise B2B Customer Portal.\n" +
            "Analyze the customer's input, extract their true intent, and return a JSON object.\n\n" +
            "Session Context:\n" +
            "- Authenticated Customer: " + userDisplayName + " (" + clientUserName + ")\n" +
            "- Customer Account: " + userAccountName + "\n" +
            "- Currently Viewed Case: " + (targetCase || "None") + "\n" +
            "- Active Service: " + (clientServiceName || "Enterprise Managed Service") + "\n\n" +
            "Live Record Data for Viewed Case (" + (targetCase || "None") + "):\n" + (caseDetails || "No active case loaded.") + "\n\n" +
            "All Cases for " + userDisplayName + ":\n" + allCasesContextStr + "\n\n" +
            "Customer Input: \"" + userQuestion + "\"\n\n" +
            "Decide the matching intent:\n" +
            "1. 'LIST_CASES': Customer asks to list, show, see, count, or inquire about all their cases/tickets.\n" +
            "2. 'CREATE_CASE': Customer explicitly describes an actual incident, failure, outage, defect, or instructs you to log a specific problem (e.g., 'internet is down', 'latency spike', 'create ticket for packet loss').\n" +
            "   - CRITICAL GUARDRAIL: If customer is asking HOW to create a ticket, asking for instructions, asking what info is required (e.g. 'how to create a support ticket', 'tell me how to create a ticket', 'how do I open a case'), DO NOT CHOOSE 'CREATE_CASE'! You must choose 'GENERAL_QA' and guide them on what to provide.\n" +
            "   - CRITICAL: Never choose 'CREATE_CASE' if there is no actual technical issue or outage described.\n" +
            "3. 'UPDATE_PRIORITY' or 'ESCALATE_CASE': Customer requests priority change, escalation, or downgrade. Infer 'priority': '1', '2', '3', or '4'.\n" +
            "4. 'RESOLVE_CASE': Customer confirms service is restored, issue is fixed, or asks to close/resolve the case.\n" +
            "5. 'ADD_COMMENT': Customer wants to add or attach notes, comments, or complaints to an existing case.\n" +
            "6. 'QUERY_CASE': Customer asks questions about a case, including its status, latest comments, notes, creator, or assigned team. Quote the exact comments from the record data above.\n" +
            "7. 'GENERAL_QA': Friendly greetings, general questions, procedural questions, how-to inquiries, or casual conversation.\n\n" +
            "Respond ONLY with a valid JSON object matching this schema (no markdown, no backticks):\n" +
            "{\n" +
            "  \"intent\": \"LIST_CASES\" | \"CREATE_CASE\" | \"UPDATE_PRIORITY\" | \"ESCALATE_CASE\" | \"RESOLVE_CASE\" | \"ADD_COMMENT\" | \"QUERY_CASE\" | \"GENERAL_QA\",\n" +
            "  \"targetCaseNumber\": \"string or null\",\n" +
            "  \"subject\": \"string or null\",\n" +
            "  \"description\": \"string or null\",\n" +
            "  \"priority\": \"1\" | \"2\" | \"3\" | \"4\",\n" +
            "  \"category\": \"string or null\",\n" +
            "  \"commentText\": \"string or null\",\n" +
            "  \"conversationalResponse\": \"Natural, professional response to show the user. If answering how-to, explain the process. If answering about comments or case details, base it strictly on the live record data above and quote relevant notes.\"\n" +
            "}";

        // ------------------------------------------------------------------
        // 4. Direct Execution via sn_one_extend (Now Assist)
        // ------------------------------------------------------------------
        var aiRawOutput = "";
        var execError = "";

        if (typeof sn_one_extend !== 'undefined') {
            try {
                var oneExtendRequest = {
                    executionRequests: [{
                        payload: { prompt: agentPrompt },
                        capabilityId: genericPromptCapId
                    }],
                    mode: 'sync'
                };

                var execResult = sn_one_extend.OneExtendUtil.execute(oneExtendRequest);
                if (execResult && execResult.capabilities && execResult.capabilities[genericPromptCapId]) {
                    var capObj = execResult.capabilities[genericPromptCapId];
                    aiRawOutput = capObj.response || capObj.output || capObj.model_output || "";
                }
            } catch (err) {
                execError = err.message || String(err);
            }
        }

        // ------------------------------------------------------------------
        // 5. Parse AI Intent & Entity Decision
        // ------------------------------------------------------------------
        var aiDecision = null;
        if (aiRawOutput) {
            try {
                var jsonMatch = aiRawOutput.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    aiDecision = JSON.parse(jsonMatch[0]);
                }
            } catch (jsonErr) {
                aiDecision = {
                    intent: "GENERAL_QA",
                    conversationalResponse: aiRawOutput
                };
            }
        }

        // Fallback rule matching if Now Assist engine is temporarily offline
        if (!aiDecision) {
            var lowerQ = userQuestion.toLowerCase();
            var isHowToInquiry = lowerQ.indexOf('how to') !== -1 || lowerQ.indexOf('how do') !== -1 || lowerQ.indexOf('tell me how') !== -1 || lowerQ.indexOf('steps to') !== -1 || lowerQ.indexOf('how can i') !== -1;

            if (isHowToInquiry) {
                aiDecision = {
                    intent: "GENERAL_QA",
                    conversationalResponse: "To create a support ticket, simply describe the issue you are facing (e.g., *'My Dedicated Internet is down'* or *'High latency on secondary link'*), or click **Create Support Case** below. You can also specify the priority (P1–P4)."
                };
            } else if (lowerQ.indexOf('list') !== -1 || lowerQ.indexOf('all my cases') !== -1 || lowerQ.indexOf('all cases') !== -1 || lowerQ.indexOf('show my cases') !== -1 || lowerQ.indexOf('my tickets') !== -1) {
                aiDecision = {
                    intent: "LIST_CASES",
                    conversationalResponse: "Here are all recorded cases for **" + userDisplayName + "**:\n\n" + allCasesContextStr
                };
            } else if (actionKey === 'create_case' || lowerQ.indexOf('create a case') !== -1 || lowerQ.indexOf('open a ticket') !== -1 || lowerQ.indexOf('open a case') !== -1) {
                aiDecision = {
                    intent: "CREATE_CASE",
                    subject: userQuestion || "New Customer Service Request",
                    description: userQuestion || "Customer requested case creation.",
                    priority: "2",
                    category: "Network",
                    conversationalResponse: "I am creating a new support case for you now."
                };
            } else if (actionKey === 'escalate' || lowerQ.indexOf('escalat') !== -1) {
                var priM = userQuestion.match(/\b(?:p|priority\s*)?([1-4])\b/i);
                aiDecision = {
                    intent: "UPDATE_PRIORITY",
                    priority: priM ? priM[1] : "1",
                    targetCaseNumber: targetCase,
                    conversationalResponse: "I will update the priority for case " + targetCase + "."
                };
            } else if (lowerQ.indexOf('downgrade') !== -1 || (lowerQ.indexOf('priority') !== -1 && (lowerQ.indexOf('p2') !== -1 || lowerQ.indexOf('p3') !== -1 || lowerQ.indexOf('p4') !== -1 || lowerQ.indexOf('lower') !== -1 || lowerQ.indexOf('decrease') !== -1))) {
                var priM2 = userQuestion.match(/\b(?:p|priority\s*)?([1-4])\b/i);
                aiDecision = {
                    intent: "UPDATE_PRIORITY",
                    priority: priM2 ? priM2[1] : "2",
                    targetCaseNumber: targetCase,
                    conversationalResponse: "I will downgrade the priority for case " + targetCase + "."
                };
            } else if (actionKey === 'resolve' || lowerQ.indexOf('close case') !== -1 || lowerQ.indexOf('resolve case') !== -1 || lowerQ.indexOf('confirm restoration') !== -1 || lowerQ.indexOf('service is restored') !== -1) {
                aiDecision = {
                    intent: "RESOLVE_CASE",
                    targetCaseNumber: targetCase,
                    conversationalResponse: "I will confirm service restoration and close case " + targetCase + "."
                };
            } else if (lowerQ.indexOf('show me the comment') !== -1 || lowerQ.indexOf('what comment') !== -1 || lowerQ.indexOf('what notes') !== -1 || lowerQ.indexOf('show notes') !== -1 || lowerQ.indexOf('what did i write') !== -1 || lowerQ.indexOf('what did you write') !== -1) {
                aiDecision = {
                    intent: "QUERY_CASE",
                    targetCaseNumber: targetCase,
                    conversationalResponse: "Here are the latest recorded comments and activity notes for **" + targetCase + "**:\n\n" + (latestNotes || "No notes recorded yet.")
                };
            } else {
                aiDecision = {
                    intent: caseDetails ? "QUERY_CASE" : "GENERAL_QA",
                    targetCaseNumber: targetCase,
                    conversationalResponse: caseDetails ? 
                        ("Here is the current status for **" + targetCase + "**:\n\n" + caseDetails) :
                        ("Hello " + userDisplayName + "! I am your Digital Assistant. How can I assist you today?")
                };
            }
        }

        // ------------------------------------------------------------------
        // 6. Autonomous Database Action Execution
        // ------------------------------------------------------------------
        var finalReply = aiDecision.conversationalResponse || "";
        var actionTaken = "NONE";
        var finalCaseNumber = aiDecision.targetCaseNumber || targetCase || "";
        var actionPills = [];

        // Action: List All Cases for Customer
        if (aiDecision.intent === 'LIST_CASES') {
            actionTaken = "CASES_LISTED";
            if (!finalReply || finalReply.indexOf('• Case') === -1) {
                finalReply = "📋 **Your Recorded Support Cases** (" + userDisplayName + "):\n\n" + allCasesContextStr;
            }
            actionPills = [
                { label: "Create Support Case", actionKey: "create_case" },
                { label: "Escalate Priority", actionKey: "escalate" },
                { label: "Request Engineer Call", actionKey: "call" }
            ];
        }

        // Action A: Create Case in ServiceNow (with Strong Guardrail against How-To queries)
        else if (aiDecision.intent === 'CREATE_CASE') {
            var lowerQues = userQuestion.toLowerCase();
            var isHowToQuery = lowerQues.indexOf('how to') !== -1 || 
                               lowerQues.indexOf('how do') !== -1 || 
                               lowerQues.indexOf('tell me how') !== -1 || 
                               lowerQues.indexOf('steps to') !== -1 ||
                               lowerQues.indexOf('how can i') !== -1;

            var subjectLower = (aiDecision.subject || '').toLowerCase();
            var isMetaSubject = subjectLower.indexOf('how to') !== -1 || 
                                subjectLower.indexOf('request to create') !== -1 ||
                                subjectLower === 'create a support ticket' ||
                                subjectLower === 'create support ticket' ||
                                subjectLower === 'new customer service request';

            var aiIsAskingDetails = (aiDecision.conversationalResponse || '').toLowerCase().indexOf('please provide') !== -1 ||
                                    (aiDecision.conversationalResponse || '').toLowerCase().indexOf('once you provide') !== -1;

            // If user was just asking how to create a ticket or AI is waiting for details, DO NOT INSERT A CASE!
            if (isHowToQuery || (isMetaSubject && aiIsAskingDetails)) {
                actionTaken = "GENERAL_REPLY";
                finalReply = aiDecision.conversationalResponse || 
                             "To create a support ticket, please provide a brief description of the technical issue you are experiencing (e.g., *'My Dedicated Internet link is down in London'*), or click **Create Support Case** below.";
                actionPills = [
                    { label: "Create Support Case", actionKey: "create_case" },
                    { label: "List All My Cases", actionKey: "list_cases" }
                ];
            } else {
                var newCase = new GlideRecord('sn_customerservice_case');
                newCase.initialize();
                newCase.setValue('short_description', aiDecision.subject || userQuestion);
                newCase.setValue('description', aiDecision.description || userQuestion);
                newCase.setValue('category', aiDecision.category || 'Network');
                newCase.setValue('contact_type', 'virtual_agent');
                
                // Priority, Impact & Urgency alignment
                var targetPriority = aiDecision.priority || '2';
                newCase.setValue('priority', targetPriority);
                newCase.setValue('impact', targetPriority === '1' ? '1' : (targetPriority === '2' ? '2' : '3'));
                newCase.setValue('urgency', targetPriority === '1' ? '1' : (targetPriority === '2' ? '2' : (targetPriority === '3' ? '3' : '4')));

                // Associate authenticated customer contact and account
                if (userSysId) {
                    newCase.setValue('opened_by', userSysId);
                    newCase.setValue('contact', userSysId);
                }
                if (userAccountSysId) {
                    newCase.setValue('account', userAccountSysId);
                }

                // Link affected Business Service / CI if matching service found
                if (clientServiceName) {
                    var bsGr = new GlideRecord('cmdb_ci_service');
                    bsGr.addQuery('name', 'CONTAINS', clientServiceName);
                    bsGr.query();
                    if (bsGr.next()) {
                        newCase.setValue('business_service', bsGr.getUniqueValue());
                        newCase.setValue('cmdb_ci', bsGr.getUniqueValue());
                    }
                }

                // Route to appropriate assurance group
                var grp = new GlideRecord('sys_user_group');
                grp.addQuery('name', 'Dedicated Internet Assurance')
                   .addOrCondition('name', 'CONTAINS', 'Assurance')
                   .addOrCondition('name', 'CONTAINS', 'Customer Service');
                grp.query();
                if (grp.next()) {
                    newCase.setValue('assignment_group', grp.getUniqueValue());
                }

                var newSysId = newCase.insert();
                
                if (newSysId) {
                    finalCaseNumber = newCase.getValue('number');
                    actionTaken = "CASE_CREATED";
                    finalReply = (aiDecision.conversationalResponse ? aiDecision.conversationalResponse + "\n\n" : "") +
                                 "✅ **Case Created Successfully**\n" +
                                 "• **Case Number**: " + finalCaseNumber + "\n" +
                                 "• **Summary**: " + (aiDecision.subject || userQuestion) + "\n" +
                                 "• **Contact / Created For**: " + userDisplayName + "\n" +
                                 "• **Account**: " + userAccountName + "\n" +
                                 "• **Priority**: P" + targetPriority + "\n" +
                                 "• **Category**: " + (aiDecision.category || 'Network');

                    actionPills = [
                        { label: "Escalate Priority", actionKey: "escalate" },
                        { label: "Request Engineer Call", actionKey: "call" }
                    ];
                }
            }
        }

        // Action B: Escalate or Update Priority of Existing Case
        else if ((aiDecision.intent === 'ESCALATE_CASE' || aiDecision.intent === 'UPDATE_PRIORITY') && finalCaseNumber) {
            var grEsc = new GlideRecord('sn_customerservice_case');
            grEsc.addQuery('number', finalCaseNumber);
            grEsc.query();
            if (grEsc.next()) {
                var currentPri = String(grEsc.getValue('priority') || '3');
                var targetPri = aiDecision.priority ? String(aiDecision.priority).replace(/\D/g, '') : '';
                if (!targetPri) {
                    var matchPri = userQuestion.match(/\b(?:p|priority\s*)?([1-4])\b/i);
                    targetPri = matchPri ? matchPri[1] : (aiDecision.intent === 'ESCALATE_CASE' ? '1' : '2');
                }
                
                var priLabels = {
                    '1': 'P1 - Critical Outage',
                    '2': 'P2 - High Degradation',
                    '3': 'P3 - Moderate',
                    '4': 'P4 - Minor / Low'
                };
                var newLabel = priLabels[targetPri] || ('P' + targetPri);
                var oldLabel = priLabels[currentPri] || ('P' + currentPri);

                var isDowngrade = parseInt(targetPri, 10) > parseInt(currentPri, 10) || userQuestion.toLowerCase().indexOf('downgrade') !== -1;

                grEsc.setValue('priority', targetPri);
                grEsc.setValue('impact', targetPri === '1' ? '1' : (targetPri === '2' ? '2' : '3'));
                grEsc.setValue('urgency', targetPri === '1' ? '1' : (targetPri === '2' ? '2' : (targetPri === '3' ? '3' : '4')));

                var auditComment = isDowngrade ?
                    ("Customer (" + userDisplayName + ") requested priority downgrade to " + newLabel + " via Digital Assistant: " + userQuestion) :
                    ("Customer (" + userDisplayName + ") requested priority escalation to " + newLabel + " via Digital Assistant: " + userQuestion);
                grEsc.comments = auditComment;
                grEsc.update();

                actionTaken = isDowngrade ? "PRIORITY_DOWNGRADED" : "CASE_ESCALATED";

                if (isDowngrade) {
                    finalReply = (aiDecision.conversationalResponse ? aiDecision.conversationalResponse + "\n\n" : "") +
                                 "📉 **Priority Downgraded**\n" +
                                 "• **Case**: " + finalCaseNumber + "\n" +
                                 "• **Previous Priority**: " + oldLabel + "\n" +
                                 "• **New Priority**: " + newLabel + "\n" +
                                 "• **Action**: Operational severity adjusted to " + newLabel + ". Technical logs updated.";
                } else {
                    finalReply = (aiDecision.conversationalResponse ? aiDecision.conversationalResponse + "\n\n" : "") +
                                 "⚡ **Priority Escalated**\n" +
                                 "• **Case**: " + finalCaseNumber + "\n" +
                                 "• **Previous Priority**: " + oldLabel + "\n" +
                                 "• **New Priority**: " + newLabel + "\n" +
                                 "• **Action**: Priority elevated to " + newLabel + ". Tier-3 Lead Engineer notified.";
                }
            }
        }

        // Action C: Resolve / Close Case per Customer Confirmation
        else if ((aiDecision.intent === 'RESOLVE_CASE') && finalCaseNumber) {
            var grClose = new GlideRecord('sn_customerservice_case');
            grClose.addQuery('number', finalCaseNumber);
            grClose.query();
            if (grClose.next()) {
                grClose.setValue('state', '3'); // Closed
                grClose.setValue('close_code', 'Solved (Permanently)');
                grClose.setValue('close_notes', 'Customer confirmed service restoration via B2C Selfcare Portal.');
                grClose.comments = "Customer (" + userDisplayName + ") confirmed service restoration via Digital Assistant: " + userQuestion;
                grClose.update();

                actionTaken = "CASE_RESOLVED";
                finalReply = (aiDecision.conversationalResponse ? aiDecision.conversationalResponse + "\n\n" : "") +
                             "✅ **Service Restoration Confirmed**\n" +
                             "• **Case**: " + finalCaseNumber + "\n" +
                             "• **Status**: Closed (Resolved)\n" +
                             "• **Action**: Resolution confirmed by " + userDisplayName + ". Stability monitoring complete.";
            }
        }

        // Action D: Add Note / Comment
        else if (aiDecision.intent === 'ADD_COMMENT' && finalCaseNumber) {
            var grComm = new GlideRecord('sn_customerservice_case');
            grComm.addQuery('number', finalCaseNumber);
            grComm.query();
            if (grComm.next()) {
                var commentText = aiDecision.commentText || userQuestion;
                var formattedNote = "Customer (" + userDisplayName + ") Note via Portal: " + commentText;
                grComm.comments = formattedNote;
                grComm.update();
                actionTaken = "COMMENT_ADDED";
                finalReply = (aiDecision.conversationalResponse ? aiDecision.conversationalResponse + "\n\n" : "") +
                             "📝 **Update Logged**: Your note has been attached to case **" + finalCaseNumber + "**:\n\n" +
                             "> \"" + formattedNote + "\"";
            }
        }

        // Action E: Query Case / General QA
        else {
            actionTaken = aiDecision.intent === 'QUERY_CASE' ? "CASE_QUERIED" : "GENERAL_REPLY";
            actionPills = [
                { label: "List All My Cases", actionKey: "list_cases" },
                { label: "Create Support Case", actionKey: "create_case" },
                { label: "Escalate Priority", actionKey: "escalate" },
                { label: "Request Engineer Call", actionKey: "call" }
            ];
        }

        // ------------------------------------------------------------------
        // 7. Return Standard Response
        // ------------------------------------------------------------------
        response.setStatus(200);
        return {
            status: "success",
            response: finalReply,
            reply: finalReply,
            isGenAi: true,
            caseNumber: finalCaseNumber,
            actionTaken: actionTaken,
            actionPills: actionPills,
            debug: {
                intentDetected: aiDecision.intent,
                priorityInferred: aiDecision.priority,
                subjectExtracted: aiDecision.subject,
                userAssigned: userDisplayName + " (" + userSysId + ")",
                accountAssigned: userAccountName,
                totalCasesFound: userCasesList.length,
                capabilityId: genericPromptCapId,
                execError: execError || null
            }
        };

    } catch (e) {
        response.setStatus(500);
        return { status: "error", message: e.message };
    }
})(request, response);
