(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    try {
        var body = request.body.data || {};
        var action = String(body.action || 'create_case').trim().toLowerCase();

        // Canonical multi-user resolution across sys_user & customer_contact (goutam.hazra, anish.kutti, any Tata B2B user)
        var rawUser = String(body.userName || body.user_name || (gs.getUserName() !== 'guest' ? gs.getUserName() : '')).trim();
        var rawEmail = String(body.contactEmail || body.email || '').trim();
        var userSysId = '';
        var contactSysId = '';
        var accountSysId = '';
        var resolvedName = '';

        if (rawUser || rawEmail) {
            var uGr = new GlideRecord('sys_user');
            if (rawUser) {
                uGr.addQuery('user_name', rawUser);
                uGr.addOrCondition('email', rawUser);
            } else {
                uGr.addQuery('email', rawEmail);
            }
            uGr.addQuery('active', true);
            uGr.setLimit(1);
            uGr.query();
            if (uGr.next()) {
                userSysId = uGr.getUniqueValue();
                resolvedName = uGr.getDisplayValue('name') || '';
                if (uGr.company) accountSysId = uGr.getValue('company');
            }

            var cLookup = new GlideRecord('customer_contact');
            if (userSysId && cLookup.get(userSysId)) {
                contactSysId = cLookup.getUniqueValue();
                if (!resolvedName) resolvedName = cLookup.getDisplayValue('name') || '';
                if (!accountSysId && cLookup.account) accountSysId = cLookup.getValue('account');
            } else {
                cLookup.initialize();
                if (rawUser) cLookup.addQuery('user_name', rawUser);
                if (rawEmail) cLookup.addQuery('email', rawEmail);
                cLookup.addQuery('active', true);
                cLookup.setLimit(1);
                cLookup.query();
                if (cLookup.next()) {
                    contactSysId = cLookup.getUniqueValue();
                    if (!userSysId) userSysId = contactSysId;
                    if (!resolvedName) resolvedName = cLookup.getDisplayValue('name') || '';
                    if (!accountSysId && cLookup.account) accountSysId = cLookup.getValue('account');
                }
            }
        }

        if (!accountSysId && body.account) {
            accountSysId = String(body.account).trim();
        }

        // Fail closed if caller has no linked account
        if (!accountSysId) {
            response.setStatus(403);
            return { status: 'error', message: 'No enterprise account associated with authenticated user.' };
        }

        // Deterministic portal comment / escalation / service-request actions (no LLM overhead!)
        if (action === 'add_comment') {
            var targetCaseNum = String(body.case_number || body.caseNumber || '').trim();
            var commentTxt = String(body.comment || body.comments || '').trim();
            if (!targetCaseNum || !commentTxt) {
                response.setStatus(400);
                return { status: 'error', message: 'case_number and comment are required.' };
            }

            var cUpd = new GlideRecord('sn_customerservice_case');
            cUpd.addQuery('number', targetCaseNum);
            cUpd.addQuery('account', accountSysId);
            cUpd.setLimit(1);
            cUpd.query();
            if (!cUpd.next()) {
                response.setStatus(404);
                return { status: 'error', message: 'Case ' + targetCaseNum + ' not found for your account.' };
            }

            var authorLabel = resolvedName || body.contactName || 'Customer Portal User';
            cUpd.comments = '[Selfcare Portal - ' + authorLabel + ']: ' + commentTxt;
            if (body.escalate_priority) {
                cUpd.setValue('priority', String(body.escalate_priority).replace(/[^0-9]/g, '') || '1');
            }
            cUpd.update();
            return {
                status: 'success',
                comment_added: true,
                case_number: cUpd.getValue('number'),
                author: authorLabel,
                tsm_module: true
            };
        }

        // Standard Create Support Case flow
        var gr = new GlideRecord('sn_customerservice_case');
        gr.initialize();
        gr.short_description = body.subject || body.short_description || 'Customer Self-Care Inquiry';
        gr.description = body.description || gr.short_description;
        gr.contact_type = 'self-service';

        if (contactSysId) gr.contact = contactSysId;
        else if (userSysId) gr.opened_by = userSysId;
        gr.account = accountSysId;

        var serviceId = body.serviceId || body.service_id || '';
        var soldProductSysId = body.sold_product || body.soldProductSysId || '';
        var fullText = (gr.short_description + ' ' + gr.description);
        if (!serviceId) {
            var matchCkt = fullText.match(/\b[A-Z]{2,5}-[A-Z0-9-]+\b/i);
            if (matchCkt) serviceId = matchCkt[0].toUpperCase();
        }

        if (soldProductSysId && gr.isValidField('sold_product')) {
            gr.sold_product = soldProductSysId;
        } else if (serviceId && serviceId !== 'GENERAL-ACCT') {
            var spLookup = new GlideRecord('sn_install_base_sold_product');
            spLookup.addQuery('number', serviceId);
            spLookup.addQuery('account', accountSysId);
            spLookup.setLimit(1);
            spLookup.query();
            if (spLookup.next() && gr.isValidField('sold_product')) {
                gr.sold_product = spLookup.getUniqueValue();
            }
        }

        if (serviceId && serviceId !== 'GENERAL-ACCT') {
            var ciGr = new GlideRecord('cmdb_ci_service');
            ciGr.addQuery('name', 'CONTAINS', serviceId);
            ciGr.setLimit(1);
            ciGr.query();
            if (ciGr.next()) {
                gr.cmdb_ci = ciGr.getUniqueValue();
            }
        }

        var category = body.category || '';
        if (!category || category === 'General Account & Billing Support') {
            var lowerAll = (serviceId + ' ' + fullText).toLowerCase();
            if (lowerAll.indexOf('mob-') !== -1 || lowerAll.indexOf('5g') !== -1 || lowerAll.indexOf('sim') !== -1 || lowerAll.indexOf('roaming') !== -1) {
                category = 'Mobile Fleet & SIMs';
            } else if (lowerAll.indexOf('sip-') !== -1 || lowerAll.indexOf('voice') !== -1 || lowerAll.indexOf('sip trunk') !== -1) {
                category = 'Voice & SIP Trunks';
            } else if (lowerAll.indexOf('dia-') !== -1 || lowerAll.indexOf('broadband') !== -1 || lowerAll.indexOf('directconnect') !== -1) {
                category = 'Fiber Broadband';
            } else {
                category = 'Core WAN & Circuits';
            }
        }
        if (gr.isValidField('category')) gr.category = category;

        var rawPrio = String(body.priority || '3').replace(/[^0-9]/g, '') || '3';
        gr.priority = rawPrio;
        if (rawPrio === '1') {
            gr.impact = '1';
            gr.urgency = '1';
        } else if (rawPrio === '2') {
            gr.impact = '2';
            gr.urgency = '1';
        } else if (rawPrio === '3') {
            gr.impact = '2';
            gr.urgency = '2';
        } else {
            gr.impact = '3';
            gr.urgency = '3';
        }

        if (body.comments) gr.comments = body.comments;
        if (body.work_notes) gr.work_notes = body.work_notes;

        var sys_id = gr.insert();
        if (!sys_id) {
            response.setStatus(500);
            return { status: 'error', message: 'Failed to insert record into sn_customerservice_case.' };
        }

        var caseNumber = gr.getValue('number');
        if (!caseNumber) {
            var grFetch = new GlideRecord('sn_customerservice_case');
            if (grFetch.get(sys_id)) caseNumber = grFetch.getValue('number');
        }

        response.setStatus(201);
        return {
            status: 'success',
            sys_id: sys_id,
            number: caseNumber,
            category: category,
            contact: resolvedName || (gr.contact ? gr.contact.getDisplayValue() : ''),
            account: gr.account ? gr.account.getDisplayValue() : '',
            sold_product: gr.isValidField('sold_product') && gr.sold_product ? gr.sold_product.getDisplayValue() : '',
            tsm_module: true
        };
    } catch (e) {
        response.setStatus(500);
        return { status: 'error', message: e.message };
    }
})(request, response);
