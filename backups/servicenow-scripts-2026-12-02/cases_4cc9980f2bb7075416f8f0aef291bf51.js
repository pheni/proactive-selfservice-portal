(function processCases(request, response) {
    try {
        var stateParam = request.queryParams.state || '';
        var limitParam = parseInt(request.queryParams.limit || '20', 10);
        var caseParam = (request.queryParams && (request.queryParams.case_number || request.queryParams.number)) ? String(request.queryParams.case_number || request.queryParams.number).trim() : '';
        var userName = (request.queryParams && request.queryParams.user_name) ? String(request.queryParams.user_name).trim() : (gs.getUserName() !== 'guest' ? gs.getUserName() : '');
        var emailParam = (request.queryParams && request.queryParams.email) ? String(request.queryParams.email).trim() : '';

        // Canonical multi-user resolution across sys_user & customer_contact (goutam.hazra, anish.kutti, any Tata B2B user)
        var userSysId = '';
        var accountSysId = '';
        if (userName || emailParam) {
            var userGr = new GlideRecord('sys_user');
            if (userName) {
                userGr.addQuery('user_name', userName);
                userGr.addOrCondition('email', userName);
            } else {
                userGr.addQuery('email', emailParam);
            }
            userGr.addQuery('active', true);
            userGr.setLimit(1);
            userGr.query();
            if (userGr.next()) {
                userSysId = userGr.getUniqueValue();
                if (userGr.company) accountSysId = userGr.getValue('company');
            }
            if (!accountSysId) {
                var cGr = new GlideRecord('customer_contact');
                if (userSysId && cGr.get(userSysId) && cGr.account) {
                    accountSysId = cGr.getValue('account');
                } else {
                    cGr.initialize();
                    if (userName) cGr.addQuery('user_name', userName);
                    if (emailParam) cGr.addQuery('email', emailParam);
                    cGr.addQuery('active', true);
                    cGr.setLimit(1);
                    cGr.query();
                    if (cGr.next() && cGr.account) {
                        accountSysId = cGr.getValue('account');
                        if (!userSysId) userSysId = cGr.getUniqueValue();
                    }
                }
            }
        }

        // Fail closed when user has no linked account
        if (!accountSysId && !userSysId) {
            response.setBody({ result: [], count: 0, tsm_module: true, _source: 'tsm_database' });
            return;
        }

        var caseGr = new GlideRecord('sn_customerservice_case');
        if (caseParam) {
            caseGr.addQuery('number', caseParam);
            if (accountSysId) {
                caseGr.addQuery('account', accountSysId);
            } else if (userSysId) {
                caseGr.addQuery('contact', userSysId);
            }
        } else {
            if (stateParam === 'active') {
                caseGr.addActiveQuery();
            }
            if (accountSysId) {
                caseGr.addQuery('account', accountSysId);
            } else if (userSysId) {
                caseGr.addQuery('contact', userSysId);
            }
        }
        caseGr.orderByDesc('sys_created_on');
        caseGr.setLimit(limitParam);
        caseGr.query();

        var cases = [];
        while (caseGr.next()) {
            var caseSysId = caseGr.getUniqueValue();
            var pVal = caseGr.getValue('priority') || '3';
            var sVal = caseGr.getValue('state') || '1';
            var assignedName = caseGr.assigned_to ? caseGr.assigned_to.getDisplayValue() : 'Duty Lead NOC';
            var queueName = caseGr.assignment_group ? caseGr.assignment_group.getDisplayValue() : 'Duty Lead NOC Desk';

            // Read-only contact display (zero DB writes on GET)
            var contactName = '';
            if (caseGr.contact && caseGr.contact.getDisplayValue()) {
                contactName = caseGr.contact.getDisplayValue();
            } else if (caseGr.opened_by && caseGr.opened_by.getDisplayValue() && caseGr.opened_by.getDisplayValue() !== 'Guest') {
                contactName = caseGr.opened_by.getDisplayValue();
            }

            var priority = (pVal === '1') ? 'P1' : (pVal === '2') ? 'P2' : (pVal === '3') ? 'P3' : 'P4';
            var status = (sVal === '6') ? 'Resolved' : (sVal === '7' || sVal === '3') ? 'Closed' : (sVal === '2' || sVal === '10') ? 'In Progress' : (sVal === '18') ? 'Awaiting Customer' : 'Open';

            var slaPercentage = null;
            var slaBreached = false;
            var slaName = '';
            var slaStage = '';
            var slaPlannedEndTime = '';
            var slaTimeLeft = '';
            var slaGr = new GlideRecord('task_sla');
            slaGr.addQuery('task', caseSysId);
            slaGr.setLimit(1);
            slaGr.query();
            if (slaGr.next()) {
                slaPercentage = slaGr.getValue('percentage') ? parseFloat(slaGr.getValue('percentage')) : null;
                slaBreached = slaGr.getValue('has_breached') === 'true' || slaGr.getValue('has_breached') === '1';
                slaName = slaGr.sla ? slaGr.sla.getDisplayValue() : '';
                slaStage = slaGr.getDisplayValue('stage') || '';
                slaPlannedEndTime = slaGr.getDisplayValue('planned_end_time') || '';
                slaTimeLeft = slaGr.getDisplayValue('business_time_left') || '';
            }

            var attachments = [];
            var attGr = new GlideRecord('sys_attachment');
            attGr.addQuery('table_sys_id', caseSysId);
            attGr.orderBy('sys_created_on');
            attGr.query();
            while (attGr.next()) {
                attachments.push({
                    sys_id: attGr.getUniqueValue(),
                    file_name: attGr.getValue('file_name') || '',
                    content_type: attGr.getValue('content_type') || '',
                    size_bytes: parseInt(attGr.getValue('size_bytes') || '0', 10),
                    sys_created_on: attGr.getValue('sys_created_on') || ''
                });
            }

            var serviceName = '';
            var serviceId = '';
            var siteName = '';
            var siteCode = '';

            if (caseGr.isValidField('sold_product') && caseGr.getValue('sold_product')) {
                var spRef = new GlideRecord('sn_install_base_sold_product');
                if (spRef.get(caseGr.getValue('sold_product'))) {
                    serviceName = spRef.getValue('name') || '';
                    serviceId = spRef.getValue('number') || '';
                    if (spRef.product_location) {
                        var dispLoc = String(spRef.getDisplayValue('product_location') || '').trim();
                        var rawLoc = String(spRef.getValue('product_location') || '').trim();
                        siteName = (dispLoc && dispLoc !== rawLoc) ? dispLoc : (!/^[a-f0-9]{32}$/i.test(rawLoc) ? rawLoc : '');
                    }
                }
            }

            if (!serviceId) {
                if (caseGr.cmdb_ci && caseGr.cmdb_ci.name) {
                    serviceName = caseGr.cmdb_ci.getDisplayValue();
                    serviceId = caseGr.cmdb_ci.getValue('asset_tag') || caseGr.cmdb_ci.getValue('name');
                } else if (caseGr.asset && caseGr.asset.display_name) {
                    serviceName = caseGr.asset.getDisplayValue();
                    serviceId = caseGr.asset.getValue('asset_tag') || caseGr.asset.getValue('serial_number');
                }
            }

            if (!serviceId) {
                var fullText = (caseGr.getValue('short_description') || '') + ' ' + (caseGr.getValue('description') || '');
                var matchCkt = fullText.match(/\b[A-Z]{2,5}-[A-Z0-9-]+\b/i);
                if (matchCkt) {
                    serviceId = matchCkt[0].toUpperCase();
                    var spLookup = new GlideRecord('sn_install_base_sold_product');
                    spLookup.addQuery('number', serviceId);
                    if (caseGr.account) spLookup.addQuery('account', caseGr.account);
                    spLookup.setLimit(1);
                    spLookup.query();
                    if (spLookup.next()) {
                        serviceName = spLookup.getValue('name');
                        if (spLookup.product_location) {
                            var dL = String(spLookup.getDisplayValue('product_location') || '').trim();
                            var rL = String(spLookup.getValue('product_location') || '').trim();
                            siteName = (dL && dL !== rL) ? dL : (!/^[a-f0-9]{32}$/i.test(rL) ? rL : '');
                        }
                    }
                }
            }

            if (!serviceId) {
                serviceId = 'GENERAL-ACCT';
                serviceName = 'General Enterprise Account Inquiry';
            }

            var sUpper = (siteName + ' ' + serviceId + ' ' + serviceName).toUpperCase();
            if (sUpper.indexOf('BLR') !== -1 || sUpper.indexOf('BANGALORE') !== -1) {
                siteName = siteName || 'Bangalore Cloud & AI R&D Campus';
                siteCode = 'BLR-01';
            } else if (sUpper.indexOf('CHE') !== -1 || sUpper.indexOf('CHENNAI') !== -1) {
                siteName = siteName || 'Chennai Automotive Smart Plant';
                siteCode = 'CHE-02';
            } else if (sUpper.indexOf('MUM') !== -1 || sUpper.indexOf('MUMBAI') !== -1) {
                siteName = siteName || 'Mumbai Global HQ & Trading Floor';
                siteCode = 'MUM-HQ';
            } else if (sUpper.indexOf('SGP') !== -1 || sUpper.indexOf('SINGAPORE') !== -1) {
                siteName = siteName || 'Singapore APAC Regional Gateway';
                siteCode = 'SGP-01';
            } else if (sUpper.indexOf('PUN') !== -1 || sUpper.indexOf('PUNE') !== -1) {
                siteName = siteName || 'Pune Technical Center';
                siteCode = 'PUN-01';
            } else {
                siteName = siteName || 'Enterprise Site';
                siteCode = 'SITE-01';
            }

            var activities = [];
            var openedTime = caseGr.getValue('sys_created_on') || '';
            var shortDescVal = (caseGr.getValue('short_description') || '').trim();
            var fullDescVal = (caseGr.getValue('description') || '').trim();
            var initText = shortDescVal;
            if (fullDescVal && fullDescVal.toLowerCase() !== shortDescVal.toLowerCase()) {
                initText = shortDescVal ? (shortDescVal + '\n\n' + fullDescVal) : fullDescVal;
            }
            activities.push({
                id: 'act_init_' + caseSysId,
                author: contactName || 'Customer',
                role: 'Customer',
                text: initText,
                timestamp: openedTime,
                isUrgent: (pVal === '1')
            });
            activities.push({
                id: 'act_sys_' + caseSysId,
                author: 'Service Assurance Automation',
                role: 'System Automation',
                text: 'Support case ' + caseGr.getValue('number') + ' initialized in Assurance Portal. Assigned to ' + queueName + '.',
                timestamp: openedTime,
                isUrgent: false
            });

            // Customer-visible journal comments only (element = 'comments')
            var jfGr = new GlideRecord('sys_journal_field');
            jfGr.addQuery('element_id', caseSysId);
            jfGr.addQuery('element', 'comments');
            jfGr.orderBy('sys_created_on');
            jfGr.query();
            var foundJournal = false;
            var initPrefix = shortDescVal.toLowerCase().substring(0, 40);
            while (jfGr.next()) {
                var jVal = (jfGr.getValue('value') || '').trim();
                if (!jVal) continue;
                foundJournal = true;
                var jCreatedBy = jfGr.getValue('sys_created_by') || '';
                var jAuthor = jfGr.getDisplayValue('sys_created_by') || contactName || jCreatedBy || 'Customer';
                var cleanJVal = jVal.replace(/^\[Selfcare Portal - [^\]]+\]:\s*/i, '')
                                    .replace(/^\[URGENT CUSTOMER UPDATE\]:\s*/i, '')
                                    .replace(/^\[Customer Update\]:\s*/i, '')
                                    .replace(/^\[Customer Self-Care\]:\s*/i, '');
                if (initPrefix && cleanJVal.toLowerCase().indexOf(initPrefix) === 0 && cleanJVal.length <= (shortDescVal.length + 30)) {
                    continue;
                }
                activities.push({
                    id: jfGr.getUniqueValue() || ('act_j_' + Math.random().toString(36).substr(2, 9)),
                    author: jAuthor,
                    role: 'Customer',
                    text: cleanJVal,
                    timestamp: jfGr.getValue('sys_created_on') || '',
                    isUrgent: cleanJVal.indexOf('P1') !== -1 || cleanJVal.indexOf('URGENT') !== -1
                });
            }

            if (!foundJournal && caseGr.comments) {
                var rawJournalComments = caseGr.comments.getJournalEntry(-1);
                if (rawJournalComments) {
                    var entries = rawJournalComments.split('\n\n');
                    for (var ej = 0; ej < entries.length; ej++) {
                        var eChunk = entries[ej].trim();
                        if (!eChunk) continue;
                        var lines = eChunk.split('\n');
                        var headerLine = lines[0] || '';
                        var bodyLines = lines.slice(1).join('\n').trim();
                        if (!bodyLines && lines.length === 1) bodyLines = headerLine;
                        var cleanB = bodyLines.replace(/^\[Selfcare Portal - [^\]]+\]:\s*/i, '');
                        if (initPrefix && cleanB.toLowerCase().indexOf(initPrefix) === 0 && cleanB.length <= (shortDescVal.length + 30)) {
                            continue;
                        }
                        activities.push({
                            id: 'act_parse_' + ej + '_' + caseSysId,
                            author: contactName || 'Customer',
                            role: 'Customer',
                            text: cleanB || bodyLines,
                            timestamp: headerLine.substring(0, 19) || 'Recently',
                            isUrgent: cleanB.indexOf('P1') !== -1 || cleanB.indexOf('URGENT') !== -1
                        });
                    }
                }
            }

            cases.push({
                sys_id: caseSysId,
                case_number: caseGr.getValue('number'),
                short_description: caseGr.getValue('short_description') || 'Telecom Case',
                description: caseGr.getValue('description') || '',
                priority: priority,
                status: status,
                state: sVal,
                category: caseGr.getDisplayValue('category') || caseGr.getValue('category') || '',
                service_id: serviceId,
                service_name: serviceName,
                site_name: siteName,
                site_code: siteCode,
                assignment_group: queueName,
                assigned_to: assignedName,
                contact: contactName,
                created_at: caseGr.getValue('sys_created_on'),
                updated_at: caseGr.getValue('sys_updated_on'),
                sla_name: slaName,
                sla_stage: slaStage,
                sla_planned_end_time: slaPlannedEndTime,
                sla_time_left: slaTimeLeft,
                sla_percentage: slaPercentage,
                sla_breached: slaBreached,
                attachments: attachments,
                activities: activities,
                sold_product_linked: Boolean(caseGr.isValidField('sold_product') && caseGr.sold_product),
                _source: 'tsm_database'
            });
        }

        response.setBody({ result: cases, count: cases.length, tsm_module: true, _source: 'tsm_database' });
    } catch (e) {
        gs.error('[B2B Portal API /cases Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
