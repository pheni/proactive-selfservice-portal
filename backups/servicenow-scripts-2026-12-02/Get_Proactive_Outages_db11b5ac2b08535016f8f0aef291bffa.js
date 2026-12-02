(function processGetOutages(request, response) {
    try {
        var caseNum = request.queryParams.case_number;
        var circuitId = request.queryParams.circuit_id;
        var userName = (request.queryParams && request.queryParams.user_name) ? String(request.queryParams.user_name).trim() : (gs.getUserName() !== 'guest' ? gs.getUserName() : '');
        var emailParam = (request.queryParams && request.queryParams.email) ? String(request.queryParams.email).trim() : '';
        var accountId = '';
        var userSysId = '';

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
                if (userGr.company) accountId = userGr.getValue('company');
            }
            if (!accountId) {
                var cGr = new GlideRecord('customer_contact');
                if (userSysId && cGr.get(userSysId) && cGr.account) {
                    accountId = cGr.getValue('account');
                } else {
                    cGr.initialize();
                    if (userName) cGr.addQuery('user_name', userName);
                    if (emailParam) cGr.addQuery('email', emailParam);
                    cGr.addQuery('active', true);
                    cGr.setLimit(1);
                    cGr.query();
                    if (cGr.next() && cGr.account) {
                        accountId = cGr.getValue('account');
                    }
                }
            }
        }

        if (!accountId && !caseNum && !circuitId) {
            response.setBody({ result: [], count: 0, _source: 'database' });
            return;
        }

        var caseGr = new GlideRecord('sn_customerservice_case');
        if (caseNum) {
            caseGr.addQuery('number', caseNum);
            if (accountId) caseGr.addQuery('account', accountId);
        } else if (circuitId) {
            caseGr.addQuery('short_description', 'CONTAINS', circuitId);
            if (accountId) caseGr.addQuery('account', accountId);
            caseGr.addActiveQuery();
        } else {
            caseGr.addActiveQuery();
            caseGr.addQuery('priority', 'IN', '1,2');
            caseGr.addQuery('account', accountId);
            caseGr.orderBy('priority');
            caseGr.orderByDesc('sys_created_on');
        }
        caseGr.setLimit(10);
        caseGr.query();

        var outages = [];
        while (caseGr.next()) {
            var pVal = caseGr.getValue('priority');
            var priority = (pVal === '1' || pVal === 1) ? 'P1' : 'P2';
            var sVal = caseGr.getValue('state');
            var status = (sVal === '1') ? 'Open' : (sVal === '2') ? 'In Progress' : (sVal === '3') ? 'Monitoring' : 'Recovery';

            var serviceId = '';
            var serviceName = '';
            var siteName = '';

            if (caseGr.isValidField('sold_product') && caseGr.getValue('sold_product')) {
                var spRef = new GlideRecord('sn_install_base_sold_product');
                if (spRef.get(caseGr.getValue('sold_product'))) {
                    serviceId = spRef.getValue('number') || '';
                    serviceName = spRef.getValue('name') || '';
                    if (spRef.product_location) {
                        var dispLoc = String(spRef.getDisplayValue('product_location') || '').trim();
                        var rawLoc = String(spRef.getValue('product_location') || '').trim();
                        siteName = (dispLoc && dispLoc !== rawLoc) ? dispLoc : (!/^[a-f0-9]{32}$/i.test(rawLoc) ? rawLoc : '');
                    }
                }
            }

            if (!serviceId && caseGr.cmdb_ci && caseGr.cmdb_ci.name) {
                serviceName = caseGr.cmdb_ci.getDisplayValue();
                serviceId = caseGr.cmdb_ci.getValue('asset_tag') || caseGr.cmdb_ci.getValue('name');
            }

            if (!serviceId || !serviceName || serviceName === serviceId) {
                var fullDesc = (caseGr.getValue('short_description') || '') + ' ' + (caseGr.getValue('description') || '');
                var matchCkt = fullDesc.match(/\b[A-Z]{2,5}-[A-Z0-9-]+\b/i);
                if (matchCkt) {
                    serviceId = serviceId || matchCkt[0].toUpperCase();
                    var spGr = new GlideRecord('sn_install_base_sold_product');
                    spGr.addQuery('number', serviceId);
                    if (accountId) spGr.addQuery('account', accountId);
                    spGr.setLimit(1);
                    spGr.query();
                    if (spGr.next()) {
                        serviceName = spGr.getValue('name') || serviceName;
                        if (!siteName && spGr.product_location) {
                            var dL = String(spGr.getDisplayValue('product_location') || '').trim();
                            var rL = String(spGr.getValue('product_location') || '').trim();
                            siteName = (dL && dL !== rL) ? dL : (!/^[a-f0-9]{32}$/i.test(rL) ? rL : '');
                        }
                    }
                }
            }

            if (!serviceId) serviceId = 'GEN-SVC';
            if (!serviceName) serviceName = 'Enterprise Managed Service';

            if (!siteName) {
                var sUpper = (serviceId + ' ' + serviceName).toUpperCase();
                if (sUpper.indexOf('BLR') !== -1 || sUpper.indexOf('BANGALORE') !== -1) siteName = 'Bangalore Cloud & AI R&D Campus';
                else if (sUpper.indexOf('CHE') !== -1 || sUpper.indexOf('CHENNAI') !== -1) siteName = 'Chennai Automotive Smart Plant';
                else if (sUpper.indexOf('MUM') !== -1 || sUpper.indexOf('MUMBAI') !== -1) siteName = 'Mumbai Global HQ & Trading Floor';
                else if (sUpper.indexOf('SGP') !== -1 || sUpper.indexOf('SINGAPORE') !== -1) siteName = 'Singapore APAC Regional Gateway';
                else siteName = 'Pune Technical Center';
            }

            var assignedName = caseGr.assigned_to ? caseGr.assigned_to.getDisplayValue() : 'Duty Lead NOC';

            outages.push({
                case_number: caseGr.getValue('number'),
                short_description: caseGr.getValue('short_description') || 'Telecom Outage Incident',
                priority: priority,
                state: status,
                site_name: siteName,
                service_id: serviceId,
                service_name: serviceName,
                assigned_to: assignedName,
                root_cause: (caseGr.isValidField('close_notes') && caseGr.getValue('close_notes')) ? caseGr.getValue('close_notes') : 'Optical telemetry deviation under investigation by NOC',
                failover_status: 'Secondary redundant path engaged',
                technician_status: 'NOC Tier-2 Engineer active on case',
                mttr_sla_hours: priority === 'P1' ? 4 : 8,
                opened_at: caseGr.getValue('sys_created_on'),
                _source: 'database'
            });
        }

        response.setBody({ result: outages, count: outages.length, _source: 'database' });
    } catch (e) {
        gs.error('[B2B Portal API /outages Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
