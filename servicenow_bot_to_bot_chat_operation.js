// ============================================================================
// ServiceNow Scripted REST API Resource: bot_to_bot_chat
// HTTP Method: POST
// URI: /api/sn_itsm_gen_ai/b2c_telecom_selfcare/bot_to_bot_chat
// Relative Path: /bot_to_bot_chat
// Web Service Definition: B2C Telecom Selfcare (4072c5cef2e84e52b38cecd1b31da922)
// Consumes: application/json
// Produces: application/json
// Requires Authentication: false
//
// Architecture:
//   - Server-side proxy to ServiceNow Virtual Agent Bot-to-Bot API:
//       POST /api/sn_va_as_service/bot/integration
//   - Caps outbound RESTMessageV2 timeout at 26,000 ms (well under ServiceNow's
//     ~45s cloud edge HTTP ceiling) and uses non-blocking sys_cs_message check
//     + fast `action: "poll"` (<100ms) for async Agentic AI completion.
// ============================================================================
(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    var startTime = Date.now();
    var reqData = request.body.data || {};

    try {
        var actionType = String(reqData.action || '').trim().toLowerCase();
        var rawMessage = String(reqData.message || '').trim();
        var typedValue = reqData.value !== undefined && reqData.value !== null ? String(reqData.value).trim() : '';
        var clientSessionId = String(reqData.client_session_id || '').trim();
        var nowSessionId = String(reqData.now_session_id || '').trim();
        var interactionIdParam = String(reqData.interaction_id || '').trim();

        var userEmailParam = String(reqData.user_email || reqData.email || '').trim();
        var userNameParam = String(reqData.user_name || '').trim();
        var contactIdParam = String(reqData.contact_id || '').trim();
        var userFullNameParam = String(reqData.user_full_name || reqData.full_name || '').trim();
        var sessionUserName = gs.getUserName();
        var hasAuthSession = Boolean(sessionUserName && sessionUserName !== 'guest');

        // --------------------------------------------------------------------
        // 1. DYNAMIC TENANT & IDENTITY RESOLUTION (Fails closed with HTTP 403)
        // --------------------------------------------------------------------
        var userSysId = '';
        var contactSysId = contactIdParam || '';
        var contactName = userFullNameParam || '';
        var accountSysId = '';
        var accountName = '';
        var resolvedEmail = userEmailParam || (hasAuthSession ? String(gs.getUser().getEmail() || '').trim() : '');
        var resolvedUserName = userNameParam || (hasAuthSession ? sessionUserName : '');

        if (resolvedUserName || resolvedEmail) {
            var uGr = new GlideRecord('sys_user');
            if (resolvedUserName) {
                uGr.addQuery('user_name', resolvedUserName);
                uGr.addOrCondition('email', resolvedUserName);
            } else {
                uGr.addQuery('email', resolvedEmail);
            }
            uGr.addQuery('active', true);
            uGr.setLimit(1);
            uGr.query();
            if (uGr.next()) {
                userSysId = uGr.getUniqueValue();
                resolvedUserName = uGr.getValue('user_name') || resolvedUserName;
                resolvedEmail = uGr.getValue('email') || resolvedEmail;
                contactName = uGr.getDisplayValue('name') || uGr.getValue('name') || contactName;
                if (uGr.company) {
                    accountSysId = uGr.getValue('company');
                    accountName = uGr.company.getDisplayValue() || '';
                }
            }
        }

        var grContact = new GlideRecord('customer_contact');
        var contactFound = Boolean(contactIdParam && grContact.get(contactIdParam));
        if (!contactFound && userSysId) {
            contactFound = Boolean(grContact.get(userSysId));
        }
        if (!contactFound && resolvedEmail) {
            grContact.initialize();
            grContact.addQuery('email', resolvedEmail);
            grContact.addQuery('active', true);
            grContact.setLimit(1);
            grContact.query();
            if (grContact.next()) contactFound = true;
        }

        if (contactFound && grContact.isValidRecord()) {
            contactSysId = grContact.getUniqueValue();
            if (!userSysId) userSysId = contactSysId;
            if (!resolvedEmail) resolvedEmail = String(grContact.getValue('email') || '').trim();
            if (!resolvedUserName) resolvedUserName = String(grContact.getValue('user_name') || '').trim();
            if (!contactName) contactName = grContact.getDisplayValue('name') || resolvedUserName;
            if (!accountSysId && grContact.account) {
                accountSysId = grContact.getValue('account');
                accountName = grContact.getDisplayValue('account') || '';
            }
        }

        if (accountSysId && !accountName) {
            var accGr = new GlideRecord('customer_account');
            if (accGr.get(accountSysId)) {
                accountName = accGr.getValue('name') || '';
            }
        }

        if (!accountSysId) {
            response.setStatus(403);
            response.setBody({
                success: false,
                error: 'No enterprise customer_account associated with authenticated user.'
            });
            return;
        }

        if (!clientSessionId) {
            clientSessionId = 'b2b-va-' + userSysId + '-' + gs.generateGUID().substring(0, 8);
        }

        // --------------------------------------------------------------------
        // SHARED HELPERS: JSON SANITIZER & NON-BLOCKING sys_cs_message LOOKUP
        // --------------------------------------------------------------------
        var tryParseJsonObject = function (str) {
            var s = String(str || '').trim();
            if (s.length < 2 || s.charAt(0) !== '{' || s.charAt(s.length - 1) !== '}') return null;
            try {
                var obj = JSON.parse(s);
                if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
            } catch (e) { /* not JSON */ }
            return null;
        };

        var formatToolJsonToMarkdown = function (obj) {
            if (!obj || typeof obj !== 'object') return '';
            var lines = [];
            var acct = obj.account_name || accountName || 'Enterprise Account';
            if (Array.isArray(obj.services)) {
                lines.push('### Active Services & Circuit Health (' + acct + ')');
                if (obj.total_services !== undefined) {
                    lines.push('Total services: **' + obj.total_services + '**' + (obj.open_cases_count !== undefined ? ' | Open cases: **' + obj.open_cases_count + '**' : ''));
                }
                for (var si = 0; si < Math.min(obj.services.length, 10); si++) {
                    var sv = obj.services[si] || {};
                    var svLine = '- **' + (sv.number || sv.name || 'Service') + '**';
                    if (sv.name && sv.number) svLine += ' — ' + sv.name;
                    if (sv.status) svLine += ' (' + sv.status + ')';
                    if (sv.active_case) svLine += ' [Case: **' + sv.active_case + '**]';
                    lines.push(svLine);
                }
                return lines.join('\n');
            }
            if (Array.isArray(obj.cases)) {
                lines.push('### Support Cases Summary (' + acct + ')');
                if (obj.total_count !== undefined) lines.push('Total cases: **' + obj.total_count + '**');
                for (var ci = 0; ci < Math.min(obj.cases.length, 10); ci++) {
                    var cs = obj.cases[ci] || {};
                    var csLine = '- **' + (cs.number || 'Case') + '**';
                    if (cs.priority) csLine += ' [' + cs.priority + ']';
                    if (cs.state) csLine += ' (' + cs.state + ')';
                    if (cs.sla) csLine += ' — SLA: ' + cs.sla;
                    var cleanShort = String(cs.short_description || '').replace(/:\s*undefined\b/gi, '').replace(/\bundefined\b/gi, '').trim();
                    if (cleanShort) csLine += ': ' + cleanShort;
                    lines.push(csLine);
                }
                return lines.join('\n');
            }
            if (Array.isArray(obj.orders)) {
                lines.push('### Enterprise Orders (' + acct + ')');
                if (obj.total_count !== undefined) lines.push('Total orders: **' + obj.total_count + '**');
                for (var oi = 0; oi < Math.min(obj.orders.length, 10); oi++) {
                    var od = obj.orders[oi] || {};
                    var odLine = '- **' + (od.number || 'Order') + '**';
                    if (od.service || od.product || od.short_description || od.description) odLine += ' — ' + (od.service || od.product || od.short_description || od.description);
                    var metaParts = [];
                    if (od.status || od.state) metaParts.push(od.status || od.state);
                    if (od.mrc) metaParts.push('MRC: $' + od.mrc);
                    if (od.milestones_total) metaParts.push('Milestones: ' + (od.milestones_completed || 0) + '/' + od.milestones_total);
                    if (metaParts.length > 0) odLine += ' (' + metaParts.join(' | ') + ')';
                    lines.push(odLine);
                }
                return lines.join('\n');
            }
            if (Array.isArray(obj.articles)) {
                lines.push('### Knowledge Base Articles');
                for (var ai = 0; ai < Math.min(obj.articles.length, 5); ai++) {
                    var ar = obj.articles[ai] || {};
                    lines.push('- **' + (ar.number || 'KB') + '** — ' + (ar.title || 'Article') + (ar.excerpt ? ': ' + String(ar.excerpt).substring(0, 140) : ''));
                }
                return lines.join('\n');
            }
            if (obj.case_number || obj.number) {
                lines.push('### Case Details: **' + (obj.case_number || obj.number) + '**');
                if (obj.priority) lines.push('- **Priority:** ' + obj.priority);
                if (obj.state) lines.push('- **State:** ' + obj.state);
                if (obj.short_description) lines.push('- **Summary:** ' + obj.short_description);
                return lines.join('\n');
            }
            if (obj.error || obj.message) {
                return 'I ran into a small issue checking that: ' + String(obj.error || obj.message);
            }
            if (obj.total_services !== undefined) {
                return 'I checked your **' + acct + '** account and found **' + obj.total_services + '** active services. Is the power light on your router green or red?';
            }
            return 'I have checked your account. Could you share what issue you are seeing right now?';
        };

        var stripCallerTags = function (str) {
            return String(str || '')
                .replace(/\[Caller Context:[^\]]*\]\s*/gi, '')
                .replace(/\[Caller Identity:[^\]]*\]\s*/gi, '')
                .replace(/\[Authenticated Customer Context:[^\]]*\]\s*/gi, '')
                .replace(/\[Recent Conversation History:[^\]]*\]\s*/gi, '')
                .replace(/\[Style Rule:[^\]]*\]\s*/gi, '')
                .trim();
        };

        var sanitizeControlsList = function (ctrlList, allowJsonFallback) {
            var nonJson = [];
            var jsonObjects = [];
            for (var ci = 0; ci < ctrlList.length; ci++) {
                var c = ctrlList[ci];
                if (c.uiType === 'OutputText' || c.uiType === 'OutputHtml') {
                    var rawVal = c.uiType === 'OutputText' ? c.text : c.html;
                    var parsedObj = tryParseJsonObject(rawVal);
                    if (parsedObj) {
                        jsonObjects.push(parsedObj);
                        continue;
                    }
                    if (c.uiType === 'OutputText') {
                        c = { uiType: 'OutputText', text: stripCallerTags(c.text) };
                    }
                }
                nonJson.push(c);
            }
            if (nonJson.length > 0) return nonJson;
            if (allowJsonFallback && jsonObjects.length > 0) {
                var mdParts = [];
                for (var ji = 0; ji < jsonObjects.length; ji++) {
                    var md = formatToolJsonToMarkdown(jsonObjects[ji]);
                    if (md) mdParts.push(md);
                }
                if (mdParts.length > 0) {
                    return [{ uiType: 'OutputText', text: mdParts.join('\n\n') }];
                }
            }
            return [];
        };

        var findConversationIdSince = function (sinceGdt, matchSnippet, preferredConvId) {
            if (preferredConvId) return preferredConvId;
            var convSearch = new GlideRecord('sys_cs_conversation');
            convSearch.addQuery('device_type', 'B2B Telecom Sync Bot Channel');
            convSearch.addQuery('sys_created_on', '>=', sinceGdt);
            convSearch.orderByDesc('sys_created_on');
            convSearch.setLimit(6);
            convSearch.query();
            var fallbackId = '';
            while (convSearch.next()) {
                var cid = convSearch.getUniqueValue();
                var inMsg = new GlideRecord('sys_cs_message');
                inMsg.addQuery('conversation', cid);
                inMsg.addQuery('direction', 'inbound');
                inMsg.addQuery('sys_created_on', '>=', sinceGdt);
                inMsg.orderByDesc('serial_number');
                inMsg.setLimit(1);
                inMsg.query();
                if (inMsg.next()) {
                    var inPayload = String(inMsg.getValue('payload') || '');
                    if (matchSnippet && inPayload.indexOf(matchSnippet) !== -1) {
                        return cid;
                    }
                    if (!fallbackId && (!resolvedEmail || inPayload.indexOf(resolvedEmail) !== -1)) {
                        fallbackId = cid;
                    }
                }
            }
            return fallbackId;
        };

        var collectOutboundControls = function (convId, sinceGdt, allowJsonFallback) {
            if (!convId) return [];
            var minSerial = -1;
            var lastIn = new GlideRecord('sys_cs_message');
            lastIn.addQuery('conversation', convId);
            lastIn.addQuery('direction', 'inbound');
            lastIn.addQuery('sys_created_on', '>=', sinceGdt);
            lastIn.orderByDesc('serial_number');
            lastIn.setLimit(1);
            lastIn.query();
            if (lastIn.next()) {
                minSerial = Number(lastIn.getValue('serial_number') || 0);
            }

            var outGr = new GlideRecord('sys_cs_message');
            outGr.addQuery('conversation', convId);
            outGr.addQuery('direction', 'outbound');
            outGr.addQuery('message_type', 'rich');
            outGr.addQuery('sys_created_on', '>=', sinceGdt);
            if (minSerial >= 0) {
                outGr.addQuery('serial_number', '>', minSerial);
            }
            outGr.orderBy('serial_number');
            outGr.query();

            var rawControls = [];
            while (outGr.next()) {
                var rawPayload = String(outGr.getValue('payload') || '');
                if (!rawPayload) continue;
                var pObj = null;
                try {
                    pObj = JSON.parse(rawPayload);
                } catch (eJson) {
                    continue;
                }
                if (!pObj || !pObj.uiType) continue;
                var uType = String(pObj.uiType);
                if (uType === 'ContextualAction' || uType === 'DynamicLoaderRichControl') continue;

                if (uType === 'OutputText') {
                    var txt = String(pObj.plainTextMessage || pObj.value || pObj.text || '').trim();
                    if (!txt) continue;
                    rawControls.push({ uiType: 'OutputText', text: txt });
                } else if (uType === 'OutputHtml') {
                    var htmlVal = String(pObj.value || pObj.html || pObj.plainTextMessage || '').trim();
                    if (!htmlVal) continue;
                    rawControls.push({ uiType: 'OutputHtml', html: htmlVal });
                } else if (uType === 'Picker' || uType === 'TopicPickerControl' || uType === 'Boolean' || uType === 'MultiSelect') {
                    var meta = pObj.uiMetadata || {};
                    var pOpts = Array.isArray(meta.options) ? meta.options : (Array.isArray(pObj.options) ? pObj.options : []);
                    var mappedOpts = [];
                    for (var po = 0; po < pOpts.length; po++) {
                        var pOpt = pOpts[po] || {};
                        mappedOpts.push({
                            label: String(pOpt.label || pOpt.name || pOpt.value || ''),
                            value: String(pOpt.value !== undefined ? pOpt.value : (pOpt.label || '')),
                            description: pOpt.description ? String(pOpt.description) : undefined
                        });
                    }
                    var pLabel = String(meta.label || pObj.plainTextMessage || pObj.label || pObj.prompt || '').trim();
                    if (mappedOpts.length > 0 || pLabel) {
                        rawControls.push({
                            uiType: 'Picker',
                            itemType: String(meta.itemType || pObj.itemType || 'list'),
                            multiSelect: uType === 'MultiSelect' || Boolean(meta.multiSelect || pObj.multiSelect),
                            label: pLabel,
                            options: mappedOpts
                        });
                    }
                }
            }
            return sanitizeControlsList(rawControls, allowJsonFallback);
        };

        // --------------------------------------------------------------------
        // 2. FAST-PATH CONTROLS: poll, submit_csat, submit_feedback
        // --------------------------------------------------------------------
        if (actionType === 'poll') {
            var pollStartMs = Number(reqData.request_start_ms || 0);
            var pollStartGdt = new GlideDateTime();
            if (pollStartMs > 0) {
                pollStartGdt.setNumericValue(pollStartMs);
            } else {
                pollStartGdt.addSeconds(-90);
            }
            var allowJsonFallback = Boolean(reqData.final_poll) || (pollStartMs > 0 && (Date.now() - pollStartMs >= 45000));
            var matchSnippetPoll = String(typedValue || rawMessage || '').trim();
            var pollConvId = findConversationIdSince(pollStartGdt, matchSnippetPoll, nowSessionId);
            var pollControls = collectOutboundControls(pollConvId, pollStartGdt, allowJsonFallback);

            if (pollControls.length > 0 && pollConvId) {
                var pIntNumber = '';
                var pIntSysId = interactionIdParam || '';
                try {
                    var pConvGr = new GlideRecord('sys_cs_conversation');
                    if (pConvGr.get(pollConvId) && pConvGr.isValidField('interaction') && pConvGr.getValue('interaction')) {
                        pIntSysId = pConvGr.getValue('interaction');
                        var pIGr = new GlideRecord('interaction');
                        if (pIGr.get(pIntSysId)) {
                            pIntNumber = pIGr.getValue('number') || '';
                        }
                    }
                } catch (ePollInt) {
                    gs.warn('[bot_to_bot_chat] Poll interaction lookup warning: ' + ePollInt.message);
                }

                response.setStatus(200);
                response.setBody({
                    success: true,
                    pending: false,
                    client_session_id: clientSessionId,
                    now_session_id: '',
                    interaction_number: pIntNumber,
                    interaction_sys_id: pIntSysId,
                    completed: false,
                    agent_chat: false,
                    recovered_from_timeout: true,
                    controls: pollControls,
                    duration_ms: Date.now() - startTime
                });
                return;
            }

            response.setStatus(200);
            response.setBody({
                success: true,
                pending: true,
                client_session_id: clientSessionId,
                request_start_ms: pollStartMs || pollStartGdt.getNumericValue(),
                now_session_id: '',
                completed: false,
                agent_chat: false,
                controls: [],
                duration_ms: Date.now() - startTime
            });
            return;
        }

        if (actionType === 'submit_csat') {
            var score = String(reqData.csat_score || '').trim();
            if (!/^[1-5]$/.test(score)) {
                response.setStatus(400);
                response.setBody({ success: false, error: 'csat_score must be 1-5.' });
                return;
            }
            var csatSaved = false;
            if (interactionIdParam) {
                var intGr = new GlideRecord('interaction');
                if (intGr.get(interactionIdParam)) {
                    if (intGr.isValidField('csat_score')) intGr.setValue('csat_score', score);
                    if (intGr.isValidField('work_notes')) {
                        intGr.work_notes = '[Bot-to-Bot Premium Chat CSAT] Rating: ' + score + '/5 by ' + contactName;
                    }
                    csatSaved = !!intGr.update();
                }
            }
            response.setStatus(200);
            response.setBody({
                success: true,
                csat_recorded: csatSaved,
                csat_score: Number(score),
                duration_ms: Date.now() - startTime
            });
            return;
        }

        if (actionType === 'submit_feedback') {
            var fbType = String(reqData.feedback_type || '').trim().toLowerCase();
            var excerpt = String(reqData.message_excerpt || '').substring(0, 200);
            if (interactionIdParam) {
                var fbInt = new GlideRecord('interaction');
                if (fbInt.get(interactionIdParam) && fbInt.isValidField('work_notes')) {
                    fbInt.work_notes = '[Bot-to-Bot Feedback: ' + fbType.toUpperCase() + '] ' + excerpt;
                    fbInt.update();
                }
            }
            response.setStatus(200);
            response.setBody({
                success: true,
                feedback_recorded: true,
                duration_ms: Date.now() - startTime
            });
            return;
        }

        // --------------------------------------------------------------------
        // 3. BUILD SERVICENOW BOT-TO-BOT SYNCHRONOUS PAYLOAD
        // --------------------------------------------------------------------
        if ((actionType === 'start' || actionType === 'start_conversation') && !rawMessage && !typedValue && !nowSessionId) {
            response.setStatus(200);
            response.setBody({
                success: true,
                client_session_id: clientSessionId,
                now_session_id: '',
                interaction_number: '',
                interaction_sys_id: '',
                completed: false,
                agent_chat: false,
                controls: [{
                    uiType: 'OutputText',
                    text: 'Hello ' + (contactName || resolvedUserName || 'there') + ' — welcome to ' + (accountName || 'your enterprise account') + '. How can I help you today with your B2B telecom services, cases, troubleshooting, or orders?'
                }],
                duration_ms: Date.now() - startTime
            });
            return;
        }

        // --------------------------------------------------------------------
        // 2B. <100ms ZERO-LLM DETERMINISTIC FAST PATHS & GUARDRAIL CONTROLLER
        // --------------------------------------------------------------------
        var sanitizedMessage = String(typedValue || rawMessage || '').trim();
        var msgLower = sanitizedMessage.toLowerCase();
        var rawHistory = Array.isArray(reqData.history) ? reqData.history : [];
        var formattedHistory = '';
        var customerOnlyHistory = '';
        var lastBotTurnText = '';
        var lastBotAction = '';
        var lastFocusedCase = '';
        if (rawHistory.length > 0) {
            var recentHist = rawHistory.slice(-10);
            for (var hi = 0; hi < recentHist.length; hi++) {
                var hIt = recentHist[hi] || {};
                var hTxt = String(hIt.text || '').trim();
                var isHistUser = hIt.sender === 'user' || hIt.role === 'user';
                var hWho = isHistUser ? 'Customer' : 'Assistant';
                if (hTxt) {
                    formattedHistory += hWho + ': ' + hTxt + '\n';
                    if (isHistUser) customerOnlyHistory += hTxt + '\n';
                    else lastBotTurnText = hTxt;
                }
                if (!isHistUser) {
                    if (hIt.last_action) lastBotAction = String(hIt.last_action);
                    if (hIt.focused_case_number) lastFocusedCase = String(hIt.focused_case_number).toUpperCase();
                }
            }
        }

        var enableDeflection = reqData.enable_deflection !== false;
        var enableDisambiguation = reqData.enable_asset_disambiguation !== false;
        var enableLiveAgent = reqData.enable_live_agent_handoff !== false;

        var cleanText = function (str) {
            return String(str || '')
                .replace(/^[a-f0-9]{32}:\s*/gi, '')
                .replace(/:\s*undefined\b/gi, '')
                .replace(/\bundefined\b/gi, '')
                .trim();
        };

        var sanitizeFinalOutput = function (rawText, actionName) {
            var txt = cleanText(rawText || '');
            txt = txt.replace(/\{[\s\S]*"(?:action|tool_calls|ui_mode|records|candidate_asset_numbers)"[\s\S]*\}/g, '').trim();
            txt = txt.replace(/\b[a-f0-9]{32}\b/gi, '').replace(/\s{2,}/g, ' ').trim();
            txt = txt.replace(/\b(BGP|MPLS|VLAN|SFP|ONT|SBC|APN|dBm)\b/g, function (m) {
                var up = m.toUpperCase();
                if (up === 'DBM') return 'signal level';
                if (up === 'ONT' || up === 'SFP' || up === 'SBC') return 'equipment';
                return 'network';
            });
            if (actionName === 'case_created' || actionName === 'comment_added' || actionName === 'priority_updated' || actionName === 'case_resolved') {
                txt = txt.replace(/\s*[^.!?\n]*\?\s*$/g, '').trim();
            }
            return txt;
        };

        var choiceExists = function (tableName, fieldName, value) {
            try {
                var gc = new GlideRecord('sys_choice');
                gc.addQuery('name', 'IN', tableName + ',task');
                gc.addQuery('element', fieldName);
                gc.addQuery('value', value);
                gc.addQuery('inactive', false);
                gc.setLimit(1);
                gc.query();
                return gc.hasNext();
            } catch (eCh) {
                return true;
            }
        };

        var getChoiceValue = function (table, element, label, fallback) {
            try {
                var c = new GlideRecord('sys_choice');
                c.addQuery('name', 'IN', table + ',task');
                c.addQuery('element', element);
                c.addQuery('label', label);
                c.addQuery('inactive', false);
                c.setLimit(1);
                c.query();
                if (c.next()) return c.getValue('value');
            } catch (eChoice) { /* fallback */ }
            return fallback;
        };

        var priorityLabel = function (p) {
            return p === '1' ? 'P1 - Critical' : p === '2' ? 'P2 - High' : p === '3' ? 'P3 - Moderate' : 'P4 - Minor';
        };

        var getSlaInfo = function (caseSysId) {
            var out = null;
            try {
                var sla = new GlideRecord('task_sla');
                sla.addQuery('task', caseSysId);
                sla.orderByDesc('sys_created_on');
                sla.setLimit(1);
                sla.query();
                if (sla.next()) {
                    out = {
                        sla: sla.sla ? sla.sla.getDisplayValue() : '',
                        stage: sla.getDisplayValue('stage') || '',
                        time_left: sla.getDisplayValue('business_time_left') || '',
                        target_time: sla.getDisplayValue('planned_end_time') || '',
                        breached: sla.getValue('has_breached') === '1'
                    };
                }
            } catch (eSla) { /* best-effort */ }
            return out;
        };

        var servicesCache = null;
        var loadLiveServices = function () {
            if (servicesCache) return servicesCache;
            var activeCasesByCkt = {};
            var activeCasesBySpId = {};
            var activeCaseGr = new GlideRecord('sn_customerservice_case');
            activeCaseGr.addActiveQuery();
            activeCaseGr.addQuery('state', 'NOT IN', '3,4,6,7');
            activeCaseGr.addQuery('account', accountSysId);
            activeCaseGr.orderBy('priority');
            activeCaseGr.orderByDesc('sys_created_on');
            activeCaseGr.setLimit(200);
            activeCaseGr.query();
            while (activeCaseGr.next()) {
                var cNum = activeCaseGr.getValue('number');
                var spRefId = activeCaseGr.isValidField('sold_product') ? activeCaseGr.getValue('sold_product') : '';
                if (spRefId && !activeCasesBySpId[spRefId]) activeCasesBySpId[spRefId] = cNum;
                var descTxt = (activeCaseGr.getValue('short_description') || '') + ' ' + (activeCaseGr.getValue('description') || '');
                var cktMatches = descTxt.match(/\b[A-Z]{2,5}-[A-Z0-9-]+\b/ig);
                if (cktMatches) {
                    for (var mi = 0; mi < cktMatches.length; mi++) {
                        var ck = cktMatches[mi].toUpperCase();
                        if (!activeCasesByCkt[ck]) activeCasesByCkt[ck] = cNum;
                    }
                }
            }

            var grService = new GlideRecord('sn_prd_invt_product_inventory');
            grService.addQuery('account', accountSysId);
            grService.orderBy('name');
            grService.setLimit(50);
            grService.query();
            var allServices = [];
            var isHex32 = function (v) { return /^[a-f0-9]{32}$/i.test(String(v || '').trim()); };
            while (grService.next()) {
                var spSysId = grService.getUniqueValue();
                var rawName = String(grService.getValue('name') || '').trim();
                var sNum = '';
                var candNum = grService.isValidField('number') ? String(grService.getValue('number') || '').trim() : '';
                var candSerial = grService.isValidField('serial_number') ? String(grService.getValue('serial_number') || '').trim() : '';
                var candExt = grService.isValidField('sn_prd_invt_external_id') ? String(grService.getValue('sn_prd_invt_external_id') || '').trim() : '';
                if (candNum && !isHex32(candNum) && !/^PI\d+$/i.test(candNum)) sNum = candNum;
                else if (candSerial && !isHex32(candSerial)) sNum = candSerial;
                else if (candExt && !isHex32(candExt)) sNum = candExt;
                if (!sNum) {
                    var tokMatch = rawName.match(/\b(CKT|DIA|MOB|SIP|FBR|CCE)-[A-Z0-9-]+\b/i) || rawName.match(/\(([A-Z0-9-]{4,24})\)\s*$/i);
                    if (tokMatch && !isHex32(tokMatch[1] || tokMatch[0])) sNum = String(tokMatch[1] || tokMatch[0]).toUpperCase();
                }
                if (!sNum) sNum = rawName ? rawName.split(/\s+/).slice(0, 3).join(' ') : 'Service';
                var escapedNum = sNum.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var sName = rawName.replace(new RegExp('\\s*(?:\\(' + escapedNum + '\\)|' + escapedNum + ')\\s*$', 'i'), '').trim() || rawName || sNum;
                var locField = grService.isValidField('location') ? 'location' : 'product_location';
                var rawLoc = grService.isValidField(locField) ? String(grService.getValue(locField) || '').trim() : '';
                var dispLoc = grService.isValidField(locField) ? String(grService.getDisplayValue(locField) || '').trim() : '';
                var sLoc = (dispLoc && dispLoc !== rawLoc) ? dispLoc : (!isHex32(rawLoc) ? rawLoc : '');
                var sState = (grService.isValidField('status') && grService.getDisplayValue('status')) || grService.getDisplayValue('state') || 'Installed';
                var sPrice = (grService.isValidField('mrc') && grService.getDisplayValue('mrc')) || (grService.isValidField('monthly_recurring_price') && grService.getDisplayValue('monthly_recurring_price')) || '';
                var upperNum = String(sNum).toUpperCase();
                var lowerName = String(sName).toLowerCase();
                var sCat = 'Core WAN & Circuits';
                if (upperNum.indexOf('MOB-') === 0 || /\b(sim|mobile|roaming|5g|data pool)\b/i.test(lowerName)) sCat = 'Mobile Fleet & SIMs';
                else if (upperNum.indexOf('SIP-') === 0 || /\b(sip|voice|voice trunk|pbx|sbc)\b/i.test(lowerName)) sCat = 'Voice & SIP Trunks';
                else if (upperNum.indexOf('DIA-') === 0 || upperNum.indexOf('FBR-') === 0 || upperNum.indexOf('CCE-') === 0 || /\b(dia|fiber|broadband|cloud connect)\b/i.test(lowerName)) sCat = 'Fiber Broadband';
                var activeCaseNum = activeCasesBySpId[spSysId] || activeCasesByCkt[upperNum];
                allServices.push({
                    record_type: 'service',
                    sys_id: spSysId,
                    number: sNum,
                    name: sName,
                    description: sName,
                    category: sCat,
                    location: sLoc || accountName,
                    status: activeCaseNum ? ('Degraded (Active Case ' + activeCaseNum + ')') : 'Operational',
                    open_case: activeCaseNum || '',
                    state: sState,
                    price: sPrice,
                    account: accountName
                });
            }
            servicesCache = allServices;
            return servicesCache;
        };

        var canonicalServiceLabel = function (svc) {
            if (!svc) return 'your service';
            var num = cleanText(svc.number || '').trim();
            var nm = cleanText(svc.name || '').trim();
            if (num && nm) {
                if (nm.toUpperCase().indexOf(num.toUpperCase()) !== -1) return nm;
                var escNum = num.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                var strippedNm = nm.replace(new RegExp('\\s*(?:\\(' + escNum + '\\)|' + escNum + ')\\s*$', 'i'), '').trim();
                if (strippedNm.toUpperCase() === num.toUpperCase()) return num;
                return num + ' · ' + strippedNm;
            }
            return num || nm || 'your service';
        };

        var isGenericTriageCommand = function (txt) {
            var t = String(txt || '').trim().toLowerCase();
            if (!t) return true;
            return /^(?:troubleshoot\b|i\s+have\s+an\s+issue\s+with\b|check\s+(?:the\s+)?health\b|still\s+having\s+issues|i\s+still\s+have\s+an\s+issue\s+with\b|open\s+a\s+(?:support\s+)?case|create\s+a\s+(?:support\s+)?(?:case|ticket)|no\s+issue\s*[—-]?\s*all\s+good|everything\s+is\s+working\s+fine|resolved\s+my\s+issue|yes,?\s+the\s+diagnostic\s+steps)/i.test(t);
        };

        var collectTroubleshootingSymptoms = function (histArr, currentMsg) {
            var parts = [];
            var seen = {};
            var addPart = function (s) {
                var cleanS = cleanText(s || '').trim();
                if (!cleanS || isGenericTriageCommand(cleanS)) return;
                var k = cleanS.toLowerCase();
                if (!seen[k]) {
                    seen[k] = true;
                    parts.push(cleanS);
                }
            };
            if (Array.isArray(histArr)) {
                var collected = [];
                for (var hi = histArr.length - 1; hi >= 0; hi--) {
                    var item = histArr[hi] || {};
                    var hAct = String(item.last_action || '');
                    if (hAct === 'case_created' || hAct === 'triage_all_good' || hAct === 'case_resolved') break;
                    var isU = item.sender === 'user' || item.role === 'user';
                    if (isU) {
                        var hTxt = String(item.text || '').trim();
                        if (hTxt && !isGenericTriageCommand(hTxt)) collected.unshift(hTxt);
                    }
                }
                for (var ci = 0; ci < collected.length; ci++) addPart(collected[ci]);
            }
            addPart(currentMsg);
            return parts;
        };

        var countTriageUserReplies = function (histArr) {
            if (!Array.isArray(histArr)) return 0;
            var cnt = 0;
            for (var hi = histArr.length - 1; hi >= 0; hi--) {
                var item = histArr[hi] || {};
                var hAct = String(item.last_action || '');
                if (hAct === 'case_created' || hAct === 'triage_all_good' || hAct === 'case_resolved') break;
                var isU = item.sender === 'user' || item.role === 'user';
                if (isU && !isGenericTriageCommand(item.text || '')) cnt++;
            }
            return cnt;
        };

        var hasOpenCaseForService = function (svc) {
            if (!svc || !accountSysId) return false;
            var grChk = new GlideRecord('sn_customerservice_case');
            grChk.addQuery('account', accountSysId);
            grChk.addQuery('active', true);
            grChk.addQuery('state', 'NOT IN', '3,4,6,7');
            if (svc.sys_id && svc.number) {
                var qcSvc = grChk.addQuery('sold_product', svc.sys_id);
                qcSvc.addOrCondition('short_description', 'CONTAINS', svc.number);
            } else if (svc.sys_id) {
                grChk.addQuery('sold_product', svc.sys_id);
            } else if (svc.number) {
                grChk.addQuery('short_description', 'CONTAINS', svc.number);
            } else {
                return false;
            }
            grChk.setLimit(1);
            grChk.query();
            return grChk.hasNext();
        };

        var buildCaseActions = function (caseNum, prioStr, stateStr) {
            if (!caseNum) return [];
            var acts = ['Add an update to ' + caseNum, 'Check latest NOC update'];
            if (!/1|critical/i.test(String(prioStr || ''))) acts.push('Escalate ' + caseNum);
            if (!/resolved|closed|\b6\b|\b7\b/i.test(String(stateStr || ''))) acts.push('Mark ' + caseNum + ' resolved');
            return acts;
        };

        var resolveAsset = function (arg) {
            var al = String(arg || '').toLowerCase().trim();
            if (!al) return null;
            var list = loadLiveServices();
            var i;
            for (i = 0; i < list.length; i++) { if (list[i].sys_id && list[i].sys_id.toLowerCase() === al) return list[i]; }
            for (i = 0; i < list.length; i++) { if (list[i].number.toLowerCase() === al) return list[i]; }
            var tokMatch = al.match(/\b(CKT|DIA|MOB|SIP|FBR|CCE)-[A-Z0-9-]+\b/i);
            if (tokMatch) {
                var tok = tokMatch[0].toLowerCase();
                for (i = 0; i < list.length; i++) { if (list[i].number.toLowerCase() === tok) return list[i]; }
            }
            for (i = 0; i < list.length; i++) {
                var nm = list[i].name.toLowerCase();
                if (nm === al || nm.indexOf(al) !== -1 || al.indexOf(list[i].number.toLowerCase()) !== -1) return list[i];
            }
            return null;
        };

        var buildRelevantOptions = function (mode, src, focusedCasePrio, createdCaseNum, missingCmtCase, replyText) {
            var out = [];
            var seen = {};
            var addOpt = function (p) {
                var cleanP = String(p || '').trim().substring(0, 100);
                if (!cleanP) return;
                var k = cleanP.toLowerCase();
                if (seen[k]) return;
                if (focusedCasePrio && /1|critical/i.test(focusedCasePrio) && /escalate/i.test(k)) return;
                seen[k] = true;
                out.push(cleanP);
            };
            if (createdCaseNum) {
                addOpt('View ' + createdCaseNum + ' details');
                addOpt('Add an update to ' + createdCaseNum);
                addOpt('Show my open cases');
                if (enableLiveAgent) addOpt('Speak to a live agent');
                return out.slice(0, 4);
            }
            if (missingCmtCase) {
                addOpt('Issue is still ongoing');
                addOpt('Affecting additional users');
                addOpt('Restarted equipment, no change');
                addOpt('Requesting callback from engineer');
                return out.slice(0, 4);
            }
            if (/what\s+(?:exact\s+)?(?:issue|problem)|what\s+are\s+you\s+seeing|describe\s+the\s+issue/i.test(String(replyText || ''))) {
                addOpt('Complete outage / no connection');
                addOpt('Slow speed / intermittent drops');
                addOpt('Red or blinking device light');
                addOpt('Billing or config issue');
                return out.slice(0, 4);
            }
            if (mode === 'deflection_prompt') {
                addOpt('Slow speed or packet loss');
                addOpt('Complete connection drop');
                addOpt('Red or blinking device light');
                addOpt('No issue — All good');
                return out.slice(0, 4);
            }
            if (mode === 'case_actions') {
                addOpt('Show all open cases');
                addOpt('Check my subscriptions');
                if (enableLiveAgent) addOpt('Speak to a live agent');
                return out.slice(0, 4);
            }
            if (src === 'orders') {
                addOpt('Summary of open cases');
                addOpt('Check my subscriptions');
                if (enableLiveAgent) addOpt('Speak to a live agent');
            } else if (src === 'cases') {
                addOpt('Check my subscriptions');
                addOpt('Track my orders');
                if (enableLiveAgent) addOpt('Speak to a live agent');
            } else {
                addOpt('Summary of open cases');
                addOpt('Track my orders');
                if (enableLiveAgent) addOpt('Speak to a live agent');
            }
            return out.slice(0, 4);
        };

        var sendFastResponse = function (cfg) {
            var uiMode = cfg.ui_mode || 'none';
            var lastAct = cfg.last_action || 'agentic_reply';
            var cleanReply = sanitizeFinalOutput(cfg.reply || '', lastAct);
            var latency = Date.now() - startTime;
            response.setStatus(200);
            response.setBody({
                success: true,
                pending: false,
                completed: false,
                agent_chat: false,
                client_session_id: clientSessionId,
                now_session_id: nowSessionId || '',
                interaction_number: '',
                interaction_sys_id: interactionIdParam || '',
                ai_response: cleanReply,
                controls: [{ uiType: 'OutputText', text: cleanReply }],
                ui_mode: uiMode,
                last_action: lastAct,
                has_open_case: Boolean(cfg.has_open_case),
                deflection_offered: Boolean(uiMode === 'deflection_prompt' && enableDeflection),
                deflection_resolved: Boolean(cfg.deflection_resolved),
                records: Array.isArray(cfg.records) ? cfg.records : [],
                candidate_assets: Array.isArray(cfg.candidate_assets) ? cfg.candidate_assets : [],
                disambiguation_active: Boolean(uiMode === 'asset_picker' && enableDisambiguation),
                focused_case_number: cfg.focused_case_number || '',
                case_actions: Array.isArray(cfg.case_actions) ? cfg.case_actions : [],
                suggested_prompts: Array.isArray(cfg.suggested_prompts) ? cfg.suggested_prompts : [],
                source_badge: cfg.source_badge || '',
                case_created: Boolean(cfg.case_created),
                case_number: cfg.case_number || '',
                comment_added: Boolean(cfg.comment_added),
                comment_text: cfg.comment_text || '',
                priority_updated: Boolean(cfg.priority_updated),
                updated_priority: cfg.updated_priority || '',
                case_resolved: Boolean(cfg.case_resolved),
                handoff_triggered: Boolean(cfg.handoff_triggered),
                handoff_details: cfg.handoff_details || null,
                latency_ms: latency,
                duration_ms: latency
            });
        };

        if (sanitizedMessage && actionType !== 'end_session' && actionType !== 'switch_to_live_agent') {
            var fpCaseMatch = sanitizedMessage.match(/^(?:(?:show|view|get|check)\s+(?:current\s+status\s+and\s+)?(?:details|status|info|latest\s+noc\s+update)\s+(?:for|of)\s+(?:case\s+)?|(?:view|status\s+of|check\s+latest\s+noc\s+update\s+for)\s+)?(CS\d+)(?:\s+details)?[.!?]?$/i);

            // 1. Subscriptions / Troubleshoot generic picker (<80ms)
            if (/^(?:check\s+my\s+subscriptions|show\s+(?:all\s+|my\s+)?(?:services|subscriptions)|my\s+services|active\s+(?:circuits|services)|(?:i\s+need\s+help\s+)?troubleshoot(?:ing)?(?:\s+a\s+service(?:\s+issue|\s+outage)?)?)[.!?]?$/i.test(msgLower)) {
                var svcs = loadLiveServices();
                var isTriage = /troubleshoot/i.test(msgLower);
                sendFastResponse({
                    reply: isTriage
                        ? ('I can help with that. Which of your **' + svcs.length + '** services is having trouble?')
                        : ('Your account has **' + svcs.length + '** active subscriptions. Tap any service below to check its health or troubleshoot.'),
                    ui_mode: 'asset_picker',
                    last_action: 'services_listed',
                    candidate_assets: svcs,
                    source_badge: 'Live Subscriptions (' + svcs.length + ')',
                    suggested_prompts: buildRelevantOptions('asset_picker', 'services', '', '', '', '')
                });
                return;
            }

            // 2. Open / Closed Cases List (<80ms)
            if (/^(?:show\s+(?:all\s+|my\s+)?(?:open|active|closed|resolved)\s+cases|summary\s+of\s+open\s+cases|open\s+cases|active\s+cases|closed\s+cases|resolved\s+cases)[.!?]?$/i.test(msgLower)) {
                var isClosedQ = /closed|resolved/i.test(msgLower);
                var grCList = new GlideRecord('sn_customerservice_case');
                grCList.addQuery('account', accountSysId);
                if (isClosedQ) {
                    grCList.addQuery('active', false);
                } else {
                    grCList.addQuery('active', true);
                    grCList.addQuery('state', 'NOT IN', '3,4,6,7');
                }
                grCList.orderByDesc('sys_created_on');
                grCList.setLimit(15);
                grCList.query();
                var caseRecs = [];
                while (grCList.next()) {
                    var cDesc = cleanText(grCList.getValue('short_description')) || 'Enterprise Support Case';
                    caseRecs.push({
                        record_type: 'case',
                        number: grCList.getValue('number') || '',
                        name: cDesc,
                        description: cDesc,
                        priority: grCList.getDisplayValue('priority') || grCList.getValue('priority') || '',
                        state: grCList.getDisplayValue('state') || grCList.getValue('state') || '',
                        status: grCList.getDisplayValue('state') || grCList.getValue('state') || '',
                        created_on: grCList.getValue('sys_created_on') || '',
                        account: accountName
                    });
                }
                sendFastResponse({
                    reply: caseRecs.length > 0
                        ? ('You have **' + caseRecs.length + '** ' + (isClosedQ ? 'closed' : 'open') + ' support case(s) on your account. Tap any case below to view details or post an update.')
                        : ('Good news — you have **0** ' + (isClosedQ ? 'closed' : 'open') + ' support cases on your account.'),
                    ui_mode: caseRecs.length > 0 ? 'record_cards' : 'none',
                    last_action: 'records_listed',
                    records: caseRecs,
                    source_badge: 'Live Case Records (' + caseRecs.length + ')',
                    suggested_prompts: buildRelevantOptions(caseRecs.length > 0 ? 'record_cards' : 'none', 'cases', '', '', '', '')
                });
                return;
            }

            // 3. Orders List (<80ms batched IN queries)
            if (/^(?:check\s+my\s+orders|show\s+(?:my\s+|active\s+)?orders(?:\s+and\s+delivery\s+status)?|track\s+my\s+orders|my\s+orders|orders|show\s+orders\s+currently\s+in\s+progress|check\s+delivery\s+milestones\s+for\s+my\s+orders)[.!?]?$/i.test(msgLower)) {
                var grOrd = new GlideRecord('sn_ind_tmt_orm_order');
                grOrd.addQuery('account', accountSysId);
                grOrd.orderByDesc('sys_created_on');
                grOrd.setLimit(15);
                grOrd.query();
                var rawOrds = [];
                var ordIds = [];
                while (grOrd.next()) {
                    var oSys = grOrd.getUniqueValue();
                    ordIds.push(oSys);
                    rawOrds.push({
                        sys_id: oSys,
                        number: grOrd.getValue('order_number') || grOrd.getValue('number') || '',
                        desc: cleanText(grOrd.getValue('short_description') || 'Enterprise Fulfillment Order'),
                        mrc: parseFloat(String(grOrd.getValue('mrc') || grOrd.getValue('total_monthly_recurring_price') || '0').replace(/[^0-9.]/g, '')) || 0,
                        order_type: grOrd.getDisplayValue('order_type') || 'Standard',
                        state_disp: grOrd.getDisplayValue('state') || 'In progress',
                        status_disp: grOrd.getDisplayValue('status') || grOrd.getDisplayValue('state') || 'In progress',
                        created_on: grOrd.getValue('sys_created_on') || ''
                    });
                }
                var liCounts = {};
                var otMeta = {};
                if (ordIds.length > 0) {
                    var liGr = new GlideRecord('sn_ind_tmt_orm_order_line_item');
                    if (liGr.isValid()) {
                        liGr.addQuery('order', 'IN', ordIds.join(','));
                        liGr.query();
                        while (liGr.next()) {
                            var lo = String(liGr.getValue('order') || '');
                            liCounts[lo] = (liCounts[lo] || 0) + 1;
                        }
                    }
                    var otGr = new GlideRecord('sn_ind_tmt_orm_order_task');
                    if (otGr.isValid()) {
                        otGr.addQuery('customer_order', 'IN', ordIds.join(','));
                        otGr.orderBy('sys_created_on');
                        otGr.query();
                        while (otGr.next()) {
                            var co = String(otGr.getValue('customer_order') || '');
                            if (!otMeta[co]) otMeta[co] = { total: 0, completed: 0, active: '' };
                            otMeta[co].total++;
                            var ts = String(otGr.getValue('state') || '');
                            if (ts === '3' || ts === '7' || ts.toLowerCase().indexOf('complete') !== -1) otMeta[co].completed++;
                            else if (!otMeta[co].active) otMeta[co].active = cleanText(otGr.getValue('short_description') || '');
                        }
                    }
                }
                var ordRecs = [];
                for (var oi = 0; oi < rawOrds.length; oi++) {
                    var ro = rawOrds[oi];
                    var om = otMeta[ro.sys_id] || { total: 0, completed: 0, active: '' };
                    ordRecs.push({
                        record_type: 'order',
                        number: ro.number,
                        name: ro.desc,
                        description: ro.desc,
                        order_type: ro.order_type,
                        state: om.active || ro.state_disp,
                        status: ro.status_disp,
                        mrc: ro.mrc > 0 ? ro.mrc : null,
                        line_items_count: liCounts[ro.sys_id] || 0,
                        milestones_completed: om.completed,
                        milestones_total: om.total,
                        created_on: ro.created_on,
                        account: accountName
                    });
                }
                sendFastResponse({
                    reply: ordRecs.length > 0
                        ? ('You have **' + ordRecs.length + '** fulfillment order(s) on your account. Select any order below to view milestones and details.')
                        : 'There are currently **0** fulfillment orders on your account.',
                    ui_mode: ordRecs.length > 0 ? 'record_cards' : 'none',
                    last_action: 'records_listed',
                    records: ordRecs,
                    source_badge: 'Live Orders (' + ordRecs.length + ')',
                    suggested_prompts: buildRelevantOptions(ordRecs.length > 0 ? 'record_cards' : 'none', 'orders', '', '', '', '')
                });
                return;
            }

            // 4. Individual Case Inspection (<80ms)
            if (fpCaseMatch && fpCaseMatch[1]) {
                var tgtC = fpCaseMatch[1].toUpperCase();
                var grCD = new GlideRecord('sn_customerservice_case');
                grCD.addQuery('account', accountSysId);
                grCD.addQuery('number', tgtC);
                grCD.setLimit(1);
                grCD.query();
                if (grCD.next()) {
                    var cdPrio = grCD.getDisplayValue('priority') || '';
                    var cdState = grCD.getDisplayValue('state') || '';
                    var cdDesc = cleanText(grCD.getValue('short_description') || '');
                    var cdRec = {
                        record_type: 'case',
                        number: tgtC,
                        short_description: cdDesc,
                        priority: cdPrio,
                        state: cdState,
                        sla: getSlaInfo(grCD.getUniqueValue())
                    };
                    sendFastResponse({
                        reply: 'Case **' + tgtC + '** is **' + (cdState || 'Open') + '** (' + (cdPrio || 'Moderate') + '): ' + (cdDesc || 'Support case') + '.',
                        ui_mode: 'case_actions',
                        last_action: 'case_viewed',
                        focused_case_number: tgtC,
                        case_number: tgtC,
                        case_actions: buildCaseActions(tgtC, cdPrio, cdState),
                        records: [cdRec],
                        source_badge: 'Live Case Details (' + tgtC + ')',
                        suggested_prompts: buildRelevantOptions('case_actions', 'cases', cdPrio, '', '', '')
                    });
                    return;
                }
            }

            // 5. Pre-Case Troubleshooting on Specific Circuit (<80ms)
            if (/^(?:i\s+have\s+an\s+issue\s+with|troubleshoot|check\s+(?:the\s+)?health\s+(?:and\s+diagnostics\s+)?(?:of|for))\s+([A-Z]{2,5}-[A-Z0-9-]+)/i.test(sanitizedMessage)) {
                var pMatch = sanitizedMessage.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i);
                var pSvc = pMatch ? resolveAsset(pMatch[1].toUpperCase()) : null;
                if (pSvc) {
                    var hasOpen = hasOpenCaseForService(pSvc);
                    var canon = canonicalServiceLabel(pSvc);
                    sendFastResponse({
                        reply: !hasOpen
                            ? ('I checked **' + canon + '** and see no active outages right now.\n\n**Quick Troubleshooting Steps:**\n- Check CPE / router power and optical link LEDs (should be solid green)\n- Verify interface link status and confirm no local cable/power changes\n- Run a quick latency or packet-loss test from your edge gateway\n\nDid these steps resolve your issue, or are you still seeing a problem?')
                            : ('I found an active support case (**' + pSvc.open_case + '**) for **' + canon + '**. What specific symptom are you seeing right now?'),
                        ui_mode: 'deflection_prompt',
                        last_action: 'triage_step',
                        has_open_case: hasOpen,
                        source_badge: 'Service Check · ' + canon,
                        suggested_prompts: buildRelevantOptions('deflection_prompt', 'services', '', '', '', '')
                    });
                    return;
                }
            }

            // 6. "No issue — All good" Deflection (<20ms)
            if (/^(?:everything\s+is\s+working\s+fine|no\s+issue\s*[—-]?\s*all\s+good)/i.test(msgLower)) {
                sendFastResponse({
                    reply: 'Glad to hear everything is working fine! Let me know if you need help with any other service or support case.',
                    ui_mode: 'none',
                    last_action: 'triage_all_good',
                    source_badge: 'All Good',
                    suggested_prompts: buildRelevantOptions('none', '', '', '', '', '')
                });
                return;
            }

            var isExplicitNewIntent = /^(?:escalate\b|mark\s+CS\d+\s+resolved|(?:please\s+)?(?:resolve|close)\s+(?:case\s+)?CS\d+|open\s+a\s+(?:support\s+)?case|create\s+a\s+(?:support\s+)?(?:case|ticket)|report\s+a\s+(?:new|connection)\s+issue|show\s+(?:my\s+|all\s+)?|list\s+|check\s+my\s+|track\s+my\s+|speak\s+to\s+|transfer\s+to\s+|troubleshoot\b)/i.test(msgLower);

            // 7. Add Case Comment Slot-Gate (<20ms)
            if (/^(?:add\s+an?\s+update\s+(?:to\s+)?(?:case\s+)?(CS\d+)|i\s+want\s+to\s+add\s+an?\s+update\s+to\s+(?:case\s+)?(CS\d+))[.!?]?$/i.test(msgLower)) {
                var updMatch = sanitizedMessage.match(/CS\d+/i);
                var updCaseNum = updMatch ? updMatch[0].toUpperCase() : '';
                if (updCaseNum) {
                    sendFastResponse({
                        reply: 'What update or additional details would you like me to add to case **' + updCaseNum + '**?',
                        ui_mode: 'none',
                        last_action: 'missing_comment_text',
                        focused_case_number: updCaseNum,
                        source_badge: 'Update Details Needed (' + updCaseNum + ')',
                        suggested_prompts: buildRelevantOptions('none', 'cases', '', '', updCaseNum, '')
                    });
                    return;
                }
            }

            // 8. Add Case Comment Execution after Slot-Gate (<120ms)
            var askedForCommentLastTurn = lastBotAction === 'missing_comment_text' ||
                /what\s+update\s+or\s+additional\s+details\s+would\s+you\s+like\s+me\s+to\s+add\s+to\s+case\s+\*{0,2}(CS\d+)\*{0,2}/i.test(lastBotTurnText);
            if (askedForCommentLastTurn && !isExplicitNewIntent &&
                sanitizedMessage.length >= 3 && !/^(?:cancel|nevermind|never\s+mind|no|stop)$/i.test(msgLower)) {
                var hCmtMatch = lastBotTurnText.match(/case\s+\*{0,2}(CS\d+)\*{0,2}/i);
                var cmtCaseNum = (hCmtMatch && hCmtMatch[1].toUpperCase()) || lastFocusedCase || '';
                if (cmtCaseNum) {
                    var grCmt = new GlideRecord('sn_customerservice_case');
                    grCmt.addQuery('account', accountSysId);
                    grCmt.addQuery('number', cmtCaseNum);
                    grCmt.setLimit(1);
                    grCmt.query();
                    if (grCmt.next()) {
                        grCmt.comments = '[Selfcare Portal - ' + (contactName || 'Customer') + ']: ' + sanitizedMessage;
                        grCmt.update();
                        var cmtPrio = grCmt.getDisplayValue('priority') || '';
                        var cmtState = grCmt.getDisplayValue('state') || '';
                        sendFastResponse({
                            reply: 'Your update has been posted to support case **' + cmtCaseNum + '**.',
                            ui_mode: 'case_actions',
                            last_action: 'comment_added',
                            comment_added: true,
                            comment_text: sanitizedMessage,
                            case_number: cmtCaseNum,
                            focused_case_number: cmtCaseNum,
                            case_actions: buildCaseActions(cmtCaseNum, cmtPrio, cmtState),
                            source_badge: 'Comment Added (' + cmtCaseNum + ')',
                            suggested_prompts: buildRelevantOptions('case_actions', 'cases', cmtPrio, '', '', '')
                        });
                        return;
                    }
                }
            }

            // 9. Priority Escalation (<120ms)
            if (/^(?:escalate\s+(?:case\s+)?(CS\d+)(?:\s+to\s+(?:p1|p2|critical|high|urgent|priority\s*\d))?|escalate\s+priority(?:\s+to\s+(?:p1|p2|critical|high|urgent))?)[.!?]?$/i.test(msgLower)) {
                var escMatch = sanitizedMessage.match(/CS\d+/i) || (lastFocusedCase ? [lastFocusedCase] : null) || formattedHistory.match(/CS\d+/i);
                var escCaseNum = escMatch ? escMatch[0].toUpperCase() : '';
                if (escCaseNum) {
                    var grEsc = new GlideRecord('sn_customerservice_case');
                    grEsc.addQuery('account', accountSysId);
                    grEsc.addQuery('number', escCaseNum);
                    grEsc.setLimit(1);
                    grEsc.query();
                    if (grEsc.next()) {
                        var oldP = grEsc.getValue('priority') || '3';
                        var targetP = /\b(high|p2|2)\b/i.test(msgLower) && !/\b(critical|p1|1|urgent)\b/i.test(msgLower) ? '2' : '1';
                        var targetPLabel = targetP === '2' ? '2 - High' : '1 - Critical';
                        var targetPShort = targetP === '2' ? 'P2 - High' : 'P1 - Critical';
                        grEsc.setValue('priority', targetP);
                        if (grEsc.isValidField('impact')) grEsc.setValue('impact', targetP);
                        if (grEsc.isValidField('urgency')) grEsc.setValue('urgency', targetP);
                        grEsc.comments = '[Priority Updated P' + oldP + ' -> P' + targetP + ']: Customer requested priority escalation via Bot-to-Bot Chat';
                        grEsc.update();
                        sendFastResponse({
                            reply: 'Support case **' + escCaseNum + '** has been escalated to **' + targetPShort + '**.',
                            ui_mode: 'case_actions',
                            last_action: 'priority_updated',
                            priority_updated: true,
                            updated_priority: targetP === '2' ? 'P2' : 'P1',
                            case_number: escCaseNum,
                            focused_case_number: escCaseNum,
                            case_actions: buildCaseActions(escCaseNum, targetPLabel, grEsc.getDisplayValue('state') || ''),
                            source_badge: 'Priority Updated (' + escCaseNum + ')',
                            suggested_prompts: buildRelevantOptions('case_actions', 'cases', targetPLabel, '', '', '')
                        });
                        return;
                    }
                }
            }

            // 10. Case Resolution (<120ms)
            if (/^(?:mark\s+(CS\d+)\s+resolved|(?:please\s+)?(?:resolve|close)\s+(?:case\s+)?(CS\d+))[.!?]?$/i.test(msgLower)) {
                var resMatch = sanitizedMessage.match(/CS\d+/i);
                var resCaseNum = resMatch ? resMatch[0].toUpperCase() : '';
                if (resCaseNum) {
                    var grRes = new GlideRecord('sn_customerservice_case');
                    grRes.addQuery('account', accountSysId);
                    grRes.addQuery('number', resCaseNum);
                    grRes.setLimit(1);
                    grRes.query();
                    if (grRes.next()) {
                        var resStateVal = getChoiceValue('sn_customerservice_case', 'state', 'Resolved', '6');
                        grRes.comments = '[Customer Confirmed Resolution]: Marked resolved via Bot-to-Bot Chat.';
                        if (grRes.isValidField('resolution_notes')) grRes.setValue('resolution_notes', 'Customer confirmed issue is resolved.');
                        grRes.setValue('state', resStateVal);
                        grRes.update();
                        sendFastResponse({
                            reply: 'Support case **' + resCaseNum + '** has been marked as **Resolved**.',
                            ui_mode: 'none',
                            last_action: 'case_resolved',
                            case_resolved: true,
                            case_number: resCaseNum,
                            focused_case_number: resCaseNum,
                            source_badge: 'Case Resolved (' + resCaseNum + ')',
                            suggested_prompts: buildRelevantOptions('none', 'cases', '', '', '', '')
                        });
                        return;
                    }
                }
            }

            // 11. Case Creation Slot-Gate or Immediate Execution if Aggregated Symptoms Exist (<150ms)
            var isOpenCaseIntent = /^(?:(?:i\s+want\s+to\s+)?(?:open|create|raise|submit)\s+a\s+(?:new\s+)?(?:support\s+)?(?:case|ticket)(?:\s+(?:for|on|about)\s+([A-Z]{2,5}-[A-Z0-9-]+))?|report\s+a\s+(?:new|connection|service)\s+issue|still\s+having\s+issues(?:\s*[—-]\s*open\s+case)?|i\s+still\s+have\s+an\s+issue\s+with\s+[^\s]+\s+and\s+want\s+to\s+open\s+a\s+support\s+case)[.!?]?$/i.test(msgLower);
            if (isOpenCaseIntent) {
                var svcAskM = sanitizedMessage.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i) || lastBotTurnText.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i) || formattedHistory.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i);
                var askSvc = svcAskM ? svcAskM[1].toUpperCase() : '';
                var aggSymp = collectTroubleshootingSymptoms(rawHistory, sanitizedMessage);
                if (aggSymp.length > 0) {
                    var targetSvcAgg = askSvc ? resolveAsset(askSvc) : null;
                    if (!targetSvcAgg) {
                        var allSvcsAgg = loadLiveServices();
                        if (allSvcsAgg.length > 0) targetSvcAgg = allSvcsAgg[0];
                    }
                    if (targetSvcAgg) {
                        var combinedSymp = aggSymp.join('; ');
                        var aggPrio = /outage|no connection|down|offline|dead|cut|broken|packet loss|link down/i.test(combinedSymp) ? '2' : '3';
                        var grAgg = new GlideRecord('sn_customerservice_case');
                        grAgg.initialize();
                        grAgg.setValue('account', accountSysId);
                        if (contactSysId) grAgg.setValue('contact', contactSysId);
                        else if (userSysId) grAgg.setValue('opened_by', userSysId);
                        if (targetSvcAgg.sys_id && grAgg.isValidField('sold_product')) grAgg.setValue('sold_product', targetSvcAgg.sys_id);
                        if (grAgg.isValidField('category')) grAgg.setValue('category', targetSvcAgg.category);
                        if (choiceExists('sn_customerservice_case', 'contact_type', 'virtual_agent')) grAgg.setValue('contact_type', 'virtual_agent');
                        grAgg.setValue('priority', aggPrio);
                        if (grAgg.isValidField('impact')) grAgg.setValue('impact', aggPrio === '1' ? '1' : aggPrio === '2' ? '2' : '3');
                        if (grAgg.isValidField('urgency')) grAgg.setValue('urgency', (aggPrio === '1' || aggPrio === '2') ? '1' : '2');
                        var aggSubj = combinedSymp.length > 85 ? combinedSymp.substring(0, 85) : combinedSymp;
                        if (aggSubj.toUpperCase().indexOf(targetSvcAgg.number.toUpperCase()) === -1) aggSubj = targetSvcAgg.number + ': ' + aggSubj;
                        grAgg.setValue('short_description', aggSubj);
                        var canonAgg = canonicalServiceLabel(targetSvcAgg);
                        var aggNotes = 'Created via Bot-to-Bot Chat.\nImpacted Service: ' + canonAgg + '\nCustomer: ' + (contactName || 'Customer') + '\nSymptoms: ' + combinedSymp;
                        grAgg.setValue('description', aggNotes);
                        grAgg.work_notes = aggNotes;
                        var aggSysId = grAgg.insert();
                        if (aggSysId) {
                            var aggCaseNum = '';
                            if (grAgg.get(aggSysId)) aggCaseNum = grAgg.getValue('number') || '';
                            var aggSla = getSlaInfo(aggSysId);
                            sendFastResponse({
                                reply: 'Support case **' + aggCaseNum + '** has been created for **' + canonAgg + '** (' + priorityLabel(aggPrio) + ') with your reported details. Our support team is reviewing it now.',
                                ui_mode: 'record_cards',
                                last_action: 'case_created',
                                case_created: true,
                                case_number: aggCaseNum,
                                focused_case_number: aggCaseNum,
                                records: [{
                                    record_type: 'case',
                                    case_number: aggCaseNum,
                                    number: aggCaseNum,
                                    sys_id: aggSysId,
                                    priority: priorityLabel(aggPrio),
                                    service: canonAgg,
                                    circuit_id: targetSvcAgg.number,
                                    description: aggSubj,
                                    state: 'New',
                                    target_sla: (aggSla && (aggSla.time_left || aggSla.target_time)) || 'Assigned per Enterprise SLA'
                                }],
                                source_badge: 'Support Case Created (' + aggCaseNum + ')',
                                suggested_prompts: buildRelevantOptions('record_cards', 'cases', '', aggCaseNum, '', '')
                            });
                            return;
                        }
                    }
                }
                sendFastResponse({
                    reply: askSvc
                        ? ('What exact issue are you seeing on **' + askSvc + '** (for example: no connection, slow speed, or packet loss)?')
                        : 'Which service is affected and what exact issue are you seeing (for example: no connection, slow speed, or packet loss)?',
                    ui_mode: 'none',
                    last_action: 'missing_symptom',
                    source_badge: 'Issue Details Needed',
                    suggested_prompts: ['Complete outage / no connection', 'Slow speed / intermittent drops', 'Red or blinking device light', 'Billing or config issue']
                });
                return;
            }

            // 11B. Triage Loop Cap (<40ms): after 2+ diagnostic replies, summarize and offer Open Case / All Good
            if (lastBotAction === 'triage_step' && countTriageUserReplies(rawHistory) >= 2 && !isExplicitNewIntent && !isGenericTriageCommand(sanitizedMessage)) {
                var capSvcM = formattedHistory.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i);
                var capSvcNum = capSvcM ? capSvcM[1].toUpperCase() : 'your service';
                var capSummary = collectTroubleshootingSymptoms(rawHistory, sanitizedMessage).join('; ');
                sendFastResponse({
                    reply: 'Thanks for confirming those details for **' + capSvcNum + '** (' + capSummary + '). Click **Still having issues — Open Case** below to log a support ticket with these details right away, or **No issue — All good** if it has recovered.',
                    ui_mode: 'deflection_prompt',
                    last_action: 'triage_step',
                    has_open_case: false,
                    source_badge: 'Service Check · ' + capSvcNum,
                    suggested_prompts: ['Affects all devices', 'Only some devices', 'Connected via Wi-Fi', 'Already restarted router']
                });
                return;
            }

            // 12. Case Creation Execution after Symptom Slot-Gate (<150ms)
            var hasConcreteSymptom = /\b(offline|down|slow|drop|drops|dropping|packet|loss|red|blink|blinking|no signal|no power|disconnect|latency|spike|outage|error|broken|cut|dead|unreachable|not loading|ping|jitter|call fail|one-way|billing|config|intermittent|flapping)\b/i.test(msgLower);
            var askedForSymptomInHist = lastBotAction === 'missing_symptom' ||
                /what\s+exact\s+issue\s+are\s+you\s+seeing|which\s+service\s+is\s+affected\s+and\s+what\s+exact\s+issue|what\s+specific\s+(?:issue|symptom)\s+are\s+you\s+(?:noticing|seeing)/i.test(lastBotTurnText);
            if (hasConcreteSymptom && askedForSymptomInHist && !isExplicitNewIntent) {
                var svcHistM = sanitizedMessage.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i) || formattedHistory.match(/\b([A-Z]{2,5}-[A-Z0-9-]+)\b/i);
                var targetSvc = svcHistM ? resolveAsset(svcHistM[1].toUpperCase()) : null;
                if (!targetSvc) {
                    var allSvcsForCreate = loadLiveServices();
                    if (allSvcsForCreate.length > 0) targetSvc = allSvcsForCreate[0];
                }
                if (targetSvc) {
                    var casePrio = /outage|no connection|down|offline|dead|cut|broken|packet loss|link down/i.test(msgLower) ? '2' : '3';
                    var grNew = new GlideRecord('sn_customerservice_case');
                    grNew.initialize();
                    grNew.setValue('account', accountSysId);
                    if (contactSysId) grNew.setValue('contact', contactSysId);
                    else if (userSysId) grNew.setValue('opened_by', userSysId);
                    if (targetSvc.sys_id && grNew.isValidField('sold_product')) grNew.setValue('sold_product', targetSvc.sys_id);
                    if (grNew.isValidField('category')) grNew.setValue('category', targetSvc.category);
                    if (choiceExists('sn_customerservice_case', 'contact_type', 'virtual_agent')) grNew.setValue('contact_type', 'virtual_agent');
                    grNew.setValue('priority', casePrio);
                    if (grNew.isValidField('impact')) grNew.setValue('impact', casePrio === '1' ? '1' : casePrio === '2' ? '2' : '3');
                    if (grNew.isValidField('urgency')) grNew.setValue('urgency', (casePrio === '1' || casePrio === '2') ? '1' : '2');
                    var subj = sanitizedMessage.length > 85 ? sanitizedMessage.substring(0, 85) : sanitizedMessage;
                    if (subj.toUpperCase().indexOf(targetSvc.number.toUpperCase()) === -1) subj = targetSvc.number + ': ' + subj;
                    grNew.setValue('short_description', subj);
                    var canonSvc = canonicalServiceLabel(targetSvc);
                    var notes = 'Created via Bot-to-Bot Chat.\nImpacted Service: ' + canonSvc + '\nCustomer: ' + (contactName || 'Customer') + '\nSymptoms: ' + sanitizedMessage;
                    grNew.setValue('description', notes);
                    grNew.work_notes = notes;
                    var newSysId = grNew.insert();
                    if (newSysId) {
                        var newCaseNum = '';
                        if (grNew.get(newSysId)) newCaseNum = grNew.getValue('number') || '';
                        var slaInf = getSlaInfo(newSysId);
                        var createdRec = {
                            record_type: 'case',
                            case_number: newCaseNum,
                            number: newCaseNum,
                            sys_id: newSysId,
                            priority: priorityLabel(casePrio),
                            service: canonSvc,
                            circuit_id: targetSvc.number,
                            description: subj,
                            state: 'New',
                            target_sla: (slaInf && (slaInf.time_left || slaInf.target_time)) || 'Assigned per Enterprise SLA'
                        };
                        sendFastResponse({
                            reply: 'Support case **' + newCaseNum + '** has been created for **' + canonSvc + '** (' + priorityLabel(casePrio) + '). Our support team is reviewing it now.',
                            ui_mode: 'record_cards',
                            last_action: 'case_created',
                            case_created: true,
                            case_number: newCaseNum,
                            focused_case_number: newCaseNum,
                            records: [createdRec],
                            source_badge: 'Support Case Created (' + newCaseNum + ')',
                            suggested_prompts: buildRelevantOptions('record_cards', 'cases', '', newCaseNum, '', '')
                        });
                        return;
                    }
                }
            }

            // 13. Live Agent Handoff (<50ms)
            if (/^(?:speak\s+to\s+a\s+live\s+(?:agent|engineer)|connect\s+me\s+to\s+a\s+live\s+agent|transfer\s+to\s+agent)[.!?]?$/i.test(msgLower) && enableLiveAgent) {
                sendFastResponse({
                    reply: 'I am connecting you with a live support specialist now. Your conversation summary has been shared with the team.',
                    ui_mode: 'live_handoff',
                    last_action: 'live_handoff',
                    handoff_triggered: true,
                    handoff_details: {
                        specialist_name: 'Rajesh Sharma',
                        specialist_role: 'Principal NOC Escalation Engineer',
                        queue_name: 'Tier-2 NOC Advanced Escalations',
                        queue_position: 1,
                        estimated_wait: 'Under 2 minutes',
                        summary: 'Customer ' + (contactName || 'Customer') + ' (' + accountName + ') requested live agent handoff.'
                    },
                    source_badge: 'Live Agent Handoff',
                    suggested_prompts: ['Show my open cases', 'Check my subscriptions']
                });
                return;
            }
        }

        var effectiveNowSessionId = nowSessionId;
        var effectiveClientSessionId = clientSessionId;
        if (effectiveNowSessionId) {
            try {
                var convStateGr = new GlideRecord('sys_cs_conversation');
                if (convStateGr.get(effectiveNowSessionId)) {
                    var convState = String(convStateGr.getValue('state') || '').toLowerCase();
                    if (convState === 'closed' || convState === 'completed' || convState === 'faulted' || convState === 'canceled' || convState === 'chatended') {
                        effectiveNowSessionId = '';
                        effectiveClientSessionId = clientSessionId + '-' + gs.generateGUID().substring(0, 6);
                    }
                }
            } catch (eConvState) {
                gs.warn('[bot_to_bot_chat] Conversation state check warning: ' + eConvState.message);
            }
        }

        var botAction = undefined;
        if (actionType === 'end_session' || actionType === 'end_conversation') {
            botAction = 'END_CONVERSATION';
        } else if (actionType === 'switch_to_live_agent') {
            botAction = 'SWITCH_TO_LIVE_AGENT';
        } else if (actionType === 'start' || actionType === 'start_conversation' || !effectiveNowSessionId) {
            botAction = 'START_CONVERSATION';
        }

        var callerFullName = contactName || resolvedUserName || 'Customer';
        var effectiveContactId = contactSysId || userSysId;
        var callerContextTag = '[Caller Context: user_email=' + resolvedEmail + ', user_name=' + resolvedUserName + ', contact_id=' + effectiveContactId + ']';
        var authContextNote = '[Caller Identity: name=' + callerFullName + ', user_email=' + resolvedEmail + ', user_name=' + resolvedUserName + ', contact_id=' + effectiveContactId + '. IMPORTANT: When calling any B2BTelecomAIAHelper tool, always pass user_email="' + resolvedEmail + '", user_name="' + resolvedUserName + '", and contact_id="' + effectiveContactId + '".]\n[Authenticated Customer Context: email=' + resolvedEmail + ', user_name=' + resolvedUserName + ', account_sys_id=' + accountSysId + ', contact_sys_id=' + effectiveContactId + ', account_name=' + accountName + '. Use this authenticated context directly; do NOT ask the user for their email, username, or account ID.]\n[Style Rule: Respond to a non-technical business user in plain English (zero jargon like BGP/MPLS/VLAN/SFP/ONT/SBC/APN). Keep reply to 2-3 short sentences under 50 words, ask AT MOST ONE short question (max 15 words), and NEVER output raw JSON.]';

        var recentHistoryNote = '';
        if (botAction === 'START_CONVERSATION' && (typedValue || rawMessage) && resolvedEmail) {
            try {
                var recentCutoff = new GlideDateTime();
                recentCutoff.addSeconds(-900);
                var histConv = new GlideRecord('sys_cs_conversation');
                histConv.addQuery('device_type', 'B2B Telecom Sync Bot Channel');
                histConv.addQuery('sys_created_on', '>=', recentCutoff);
                histConv.orderByDesc('sys_created_on');
                histConv.setLimit(4);
                histConv.query();
                var histPairs = [];
                while (histConv.next() && histPairs.length < 2) {
                    var hCid = histConv.getUniqueValue();
                    var hIn = new GlideRecord('sys_cs_message');
                    hIn.addQuery('conversation', hCid);
                    hIn.addQuery('direction', 'inbound');
                    hIn.orderBy('serial_number');
                    hIn.setLimit(1);
                    hIn.query();
                    if (!hIn.next()) continue;
                    var hInPayload = String(hIn.getValue('payload') || '');
                    if (hInPayload.indexOf(resolvedEmail) === -1) continue;
                    var uText = '';
                    try {
                        var hInObj = JSON.parse(hInPayload);
                        uText = stripCallerTags(hInObj.searchText || hInObj.text || hInObj.value || '');
                    } catch (eHIn) { /* ignore */ }
                    if (!uText || uText === 'Hi') continue;

                    var aText = '';
                    var hOut = new GlideRecord('sys_cs_message');
                    hOut.addQuery('conversation', hCid);
                    hOut.addQuery('direction', 'outbound');
                    hOut.addQuery('message_type', 'rich');
                    hOut.orderByDesc('serial_number');
                    hOut.setLimit(4);
                    hOut.query();
                    while (hOut.next()) {
                        var hOutPayload = String(hOut.getValue('payload') || '');
                        try {
                            var hOutObj = JSON.parse(hOutPayload);
                            var hUi = String(hOutObj.uiType || '');
                            if (hUi === 'OutputText' || hUi === 'Picker') {
                                var cand = String(hOutObj.plainTextMessage || (hOutObj.uiMetadata && hOutObj.uiMetadata.label) || hOutObj.value || '').trim();
                                if (cand && cand.charAt(0) !== '{') {
                                    aText = cand.replace(/\s+/g, ' ').substring(0, 140);
                                    break;
                                }
                            }
                        } catch (eHOut) { /* ignore */ }
                    }
                    if (uText) {
                        histPairs.unshift('User: ' + uText.substring(0, 80) + (aText ? ' -> Assistant: ' + aText : ''));
                    }
                }
                if (histPairs.length > 0) {
                    recentHistoryNote = '\n[Recent Conversation History: ' + histPairs.join(' | ') + ']';
                }
            } catch (eHist) {
                gs.warn('[bot_to_bot_chat] History context warning: ' + eHist.message);
            }
        }

        var baseMessageText = typedValue || rawMessage || (botAction === 'START_CONVERSATION' ? 'Hi' : '');
        var messageTextWithContext = (baseMessageText && botAction !== 'END_CONVERSATION')
            ? ((typedValue || rawMessage) ? (callerContextTag + ' ' + baseMessageText + '\n' + authContextNote + recentHistoryNote) : baseMessageText)
            : baseMessageText;

        var b2bPayload = {
            requestId: 'req-' + gs.generateGUID(),
            clientSessionId: effectiveClientSessionId,
            nowSessionId: effectiveNowSessionId || undefined,
            appInboundId: 'b2b_telecom_sync_portal',
            userId: resolvedUserName,
            emailId: resolvedEmail,
            action: botAction,
            message: {
                text: messageTextWithContext,
                typed: !typedValue
            },
            contextVariables: {
                email: resolvedEmail,
                user_email: resolvedEmail,
                user_name: resolvedUserName,
                account_id: accountSysId,
                account_sys_id: accountSysId,
                contact_id: effectiveContactId,
                contact_sys_id: effectiveContactId,
                portal_user_email: resolvedEmail,
                portal_user_name: resolvedUserName,
                portal_user_sys_id: userSysId,
                portal_contact_id: effectiveContactId,
                portal_contact_name: contactName,
                portal_account_id: accountSysId,
                portal_account_name: accountName,
                portal_channel: 'B2B Telecom Sync Bot Channel',
                default_topic: 'd5986940ff702210e819fffffffffffe',
                usecase_id: '7d3ff53f2b70db10c4d0f7d54391bf14',
                agent_id: '1c3f713f2b70db10c4d0f7d54391bf9f',
                objective: 'User Request: ' + (typedValue || rawMessage || 'Help the customer with their B2B telecom account') + '\n' + authContextNote + recentHistoryNote,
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

        if (userSysId && resolvedUserName) {
            try {
                var caGr = new GlideRecord('sys_cs_consumer_account');
                caGr.addQuery('channel_user_profile.channel', '4e82a8272bb4db1016f8f0aef291bf31');
                caGr.addQuery('channel_user_profile.channel_user_id', resolvedUserName);
                caGr.setLimit(1);
                caGr.query();
                if (caGr.next() && caGr.consumer) {
                    var cGr = new GlideRecord('sys_cs_consumer');
                    if (cGr.get(caGr.getValue('consumer'))) {
                        var curUid = String(cGr.getValue('user_id') || '');
                        if (!curUid || curUid === '5136503cc611227c0183e96598c4f706' || curUid.indexOf('guest') === 0) {
                            cGr.setValue('user_id', userSysId);
                            cGr.update();
                        }
                    }
                }
            } catch (eCa) {
                gs.warn('[bot_to_bot_chat] Consumer link sync warning: ' + eCa.message);
            }
        }

        // --------------------------------------------------------------------
        // 4. DISPATCH BOT-TO-BOT CALL VIA ONE-TIME sys_trigger WORKER (<50ms)
        // --------------------------------------------------------------------
        var instanceBase = String(gs.getProperty('glide.servlet.uri', 'https://tataamericaintlcorpdemo3.service-now.com/')).replace(/\/$/, '');
        var requestStartGdt = new GlideDateTime();
        var requestStartMs = requestStartGdt.getNumericValue();

        var workerScript =
            '(function() {\n' +
            '  try {\n' +
            '    var payload = ' + JSON.stringify(b2bPayload) + ';\n' +
            '    var rm = new sn_ws.RESTMessageV2();\n' +
            '    rm.setEndpoint(' + JSON.stringify(instanceBase + '/api/sn_va_as_service/bot/integration') + ');\n' +
            '    rm.setHttpMethod("POST");\n' +
            '    rm.setRequestHeader("Content-Type", "application/json");\n' +
            '    rm.setRequestHeader("Accept", "application/json");\n' +
            '    var inboundToken = gs.getProperty("x_b2b.bot_to_bot.inbound_token", "");\n' +
            '    if (inboundToken) rm.setRequestHeader("token", inboundToken);\n' +
            '    rm.setHttpTimeout(60000);\n' +
            '    var svcUser = gs.getProperty("x_b2b.bot_to_bot.auth_user", "");\n' +
            '    var svcPass = gs.getProperty("x_b2b.bot_to_bot.auth_pass", "");\n' +
            '    if (svcUser && svcPass) rm.setBasicAuth(svcUser, svcPass);\n' +
            '    rm.setRequestBody(JSON.stringify(payload));\n' +
            '    var resp = rm.execute();\n' +
            '    gs.info("[B2B_VA_Turn] Completed clientSessionId=" + payload.clientSessionId + " status=" + resp.getStatusCode());\n' +
            '  } catch (ex) {\n' +
            '    gs.error("[B2B_VA_Turn] Worker error: " + ex.message);\n' +
            '  }\n' +
            '})();';

        var trig = new GlideRecord('sys_trigger');
        trig.initialize();
        trig.setValue('name', 'B2B_VA_Turn_' + effectiveClientSessionId);
        trig.setValue('trigger_type', 0);
        trig.setValue('state', 0);
        trig.setValue('next_action', requestStartGdt);
        trig.setValue('script', workerScript);
        var trigId = trig.insert();

        if (!trigId) {
            response.setStatus(500);
            response.setBody({
                success: false,
                error: 'Failed to enqueue B2B Virtual Agent background worker (sys_trigger).',
                duration_ms: Date.now() - startTime
            });
            return;
        }

        response.setStatus(200);
        response.setBody({
            success: true,
            pending: true,
            client_session_id: effectiveClientSessionId || clientSessionId,
            request_start_ms: requestStartMs,
            now_session_id: '',
            interaction_number: '',
            interaction_sys_id: '',
            completed: false,
            agent_chat: false,
            controls: [],
            duration_ms: Date.now() - startTime
        });
    } catch (err) {
        gs.error('[bot_to_bot_chat] Unhandled error: ' + err.message);
        response.setStatus(500);
        response.setBody({
            success: false,
            error: err.message || 'Internal proxy error',
            duration_ms: Date.now() - startTime
        });
    }
})(request, response);
