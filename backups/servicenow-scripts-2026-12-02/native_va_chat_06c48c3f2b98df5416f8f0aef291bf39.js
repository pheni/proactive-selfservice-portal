(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    var startTime = Date.now();
    var body = request.body.data || {};

    try {
        var convId = String(body.conversation_id || '').trim();
        var rawMessage = body.message;
        var optionValue = body.value;
        var clientSessionId = String(body.client_session_id || body.session_id || '').trim();

        var sessionUser = gs.getUser();
        var userSysId = String(body.user_sys_id || sessionUser.getID() || '5136503cc611227c0183e96598c4f706').trim();
        var userEmail = String(body.email || sessionUser.getEmail() || 'goutam.hazra@tataglobal.com').trim();

        var PROVIDER_APP_SYS_ID = '37bb58ba53301010ad77ddeeff7b1256';
        var APP_INBOUND_ID = 'ServiceNow';
        var handler = new sn_va_as_service.VABotToBotRestMessageHandler();

        function extractMessages(syncResObj) {
            var outbound = [];
            if (!syncResObj) return outbound;
            var content = syncResObj.content || syncResObj;
            var rawList = content.body || syncResObj.messages || [];

            for (var i = 0; i < rawList.length; i++) {
                var item = rawList[i];
                if (!item) continue;
                if (item.uiType === 'ActionMsg' || item.type === 'ProcessingMessage' || item.type === 'Separator') continue;

                var text = item.label || item.value || item.text || item.plainTextMessage || '';
                if (typeof text !== 'string' || text === 'Show me everything') text = '';

                var options = [];
                var rawOpts = item.options || (item.uiMetadata && item.uiMetadata.options) || [];
                if (Array.isArray(rawOpts)) {
                    for (var o = 0; o < rawOpts.length; o++) {
                        options.push({
                            label: rawOpts[o].label,
                            value: rawOpts[o].value !== undefined ? String(rawOpts[o].value) : rawOpts[o].label
                        });
                    }
                }

                if (text || options.length > 0) {
                    outbound.push({
                        text: text.trim(),
                        options: options.length > 0 ? options : undefined,
                        uiType: item.uiType || 'OutputText'
                    });
                }
            }
            return outbound;
        }

        // =====================================================================
        // TURN 1: Handshake (CREATE_CONVERSATION -> START_CREATED_CONVERSATION)
        // =====================================================================
        if (!convId) {
            var initialText = typeof rawMessage === 'string' ? rawMessage : (body.text || 'I want to create a repair case');
            var newSessionId = clientSessionId || ('b2c_' + gs.generateGUID());

            var createPayload = {
                action: 'CREATE_CONVERSATION',
                appInboundId: APP_INBOUND_ID,
                provider_application_sys_id: PROVIDER_APP_SYS_ID,
                userId: userSysId,
                clientSessionId: newSessionId,
                syncResponse: true,
                message: { type: 'text', text: initialText },
                context: { user: { id: userSysId, email: userEmail } }
            };

            var createResRaw = handler.processPayload(createPayload, { 'content-type': 'application/json', 'va-synchronous': 'true' });
            var createRes = typeof createResRaw === 'string' ? JSON.parse(createResRaw) : createResRaw;

            var realConvId = (createRes && createRes.content && createRes.content.body && createRes.content.body.length > 0)
                ? createRes.content.body[0].conversationId : null;

            if (!realConvId) {
                response.setStatus(502);
                response.setBody({ success: false, error: 'CREATE_CONVERSATION failed to initialize conversation record.' });
                return;
            }

            var startPayload = {
                action: 'START_CREATED_CONVERSATION',
                appInboundId: APP_INBOUND_ID,
                provider_application_sys_id: PROVIDER_APP_SYS_ID,
                userId: userSysId,
                clientSessionId: newSessionId,
                conversationId: realConvId,
                conversation_id: realConvId,
                syncResponse: true,
                message: { type: 'text', text: initialText, typed: true },
                context: { user: { id: userSysId, email: userEmail } }
            };

            var startResRaw = handler.processPayload(startPayload, { 'content-type': 'application/json', 'va-synchronous': 'true' });
            var startRes = typeof startResRaw === 'string' ? JSON.parse(startResRaw) : startResRaw;

            var activeConvId = realConvId;
            if (startRes && startRes.content && Array.isArray(startRes.content.body)) {
                for (var b = 0; b < startRes.content.body.length; b++) {
                    if (startRes.content.body[b].conversationId) {
                        activeConvId = startRes.content.body[b].conversationId;
                        break;
                    }
                }
            }

            response.setStatus(200);
            response.setBody({
                success: true,
                conversation_id: activeConvId,
                client_session_id: newSessionId,
                session_id: newSessionId,
                messages: extractMessages(startRes),
                execution_time_ms: Date.now() - startTime
            });
            return;
        }

        // =====================================================================
        // TURN 2+: Message Reply (NO ACTION PROPERTY PER SERVICENOW SPEC)
        // =====================================================================
        if (!clientSessionId) {
            response.setStatus(400);
            response.setBody({ success: false, error: 'client_session_id is required from Turn 1.' });
            return;
        }

        // Snapshot existing message IDs prior to processing
        var knownMsgIds = {};
        var preGr = new GlideRecord('sys_cs_message');
        preGr.addQuery('conversation', convId);
        preGr.query();
        while (preGr.next()) {
            knownMsgIds[preGr.getUniqueValue()] = true;
        }

        var rawInput = String(optionValue || (typeof rawMessage === 'string' ? rawMessage : (rawMessage && rawMessage.text) || '')).trim();
        var isYes = /^(yes|y|true|1)$/i.test(rawInput);
        var isNo = /^(no|n|false|0)$/i.test(rawInput);

        var displayLabel = isYes ? 'Yes' : (isNo ? 'No' : rawInput);
        var resolvedValue = isYes ? 'true' : (isNo ? 'false' : rawInput);

        // DO NOT PASS 'action'. Per API spec, omitting 'action' signals an ongoing turn.
        var sendPayload = {
            appInboundId: APP_INBOUND_ID,
            provider_application_sys_id: PROVIDER_APP_SYS_ID,
            userId: userSysId,
            clientSessionId: clientSessionId,
            conversationId: convId,
            conversation_id: convId,
            syncResponse: true,
            message: {
                text: displayLabel,
                value: resolvedValue,
                typed: false
            },
            context: { user: { id: userSysId, email: userEmail } }
        };

        var sendResRaw = handler.processPayload(sendPayload, { 'content-type': 'application/json', 'va-synchronous': 'true' });
        var sendRes = typeof sendResRaw === 'string' ? JSON.parse(sendResRaw) : sendResRaw;

        var outboundMessages = extractMessages(sendRes);

        // Fallback: If synchronous builder returned empty envelope, read the newly committed turn from database
        if (outboundMessages.length === 0) {
            var turnDeadline = Date.now() + 1500;
            while (Date.now() < turnDeadline && outboundMessages.length === 0) {
                var msgGr = new GlideRecord('sys_cs_message');
                msgGr.addQuery('conversation', convId);
                msgGr.addQuery('direction', '!=', 'inbound');
                msgGr.orderBy('sys_created_on');
                msgGr.query();

                while (msgGr.next()) {
                    var mId = msgGr.getUniqueValue();
                    if (knownMsgIds[mId]) continue;

                    var plStr = msgGr.getValue('payload');
                    var textContent = msgGr.getDisplayValue('message') || '';
                    var opts = [];

                    if (plStr) {
                        try {
                            var pl = JSON.parse(plStr);
                            if (pl.type === 'ProcessingMessage' || pl.type === 'StartConversation' || pl.type === 'Separator') continue;
                            if (pl.plainTextMessage) textContent = pl.plainTextMessage;
                            else if (pl.label) textContent = pl.label;
                            else if (pl.uiMetadata && pl.uiMetadata.label) textContent = pl.uiMetadata.label;
                            else if (pl.value && typeof pl.value === 'string' && pl.value !== 'Show me everything') textContent = pl.value;

                            var rawOpts2 = pl.options || (pl.uiMetadata && pl.uiMetadata.options) || [];
                            for (var r = 0; r < rawOpts2.length; r++) {
                                opts.push({
                                    label: rawOpts2[r].label,
                                    value: rawOpts2[r].value !== undefined ? String(rawOpts2[r].value) : rawOpts2[r].label
                                });
                            }
                        } catch (eJSON) {}
                    }

                    if (textContent || opts.length > 0) {
                        outboundMessages.push({
                            text: textContent.trim(),
                            options: opts.length > 0 ? opts : undefined,
                            uiType: msgGr.getValue('message_type') || 'OutputText'
                        });
                    }
                }

                if (outboundMessages.length > 0) break;
                var pause = new GlideDateTime();
                while (new GlideDateTime().getNumericValue() - pause.getNumericValue() < 100) {}
            }
        }

        response.setStatus(200);
        response.setBody({
            success: true,
            conversation_id: convId,
            messages: outboundMessages,
            execution_time_ms: Date.now() - startTime
        });

    } catch (err) {
        gs.error('[native_va_chat] Critical exception: ' + err.message);
        response.setStatus(500);
        response.setBody({
            success: false,
            error: err.message,
            execution_time_ms: Date.now() - startTime
        });
    }
})(request, response);
