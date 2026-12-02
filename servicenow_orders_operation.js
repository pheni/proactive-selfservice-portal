(function processOrders(request, response) {
    try {
        var userName = (request.queryParams && request.queryParams.user_name) ? String(request.queryParams.user_name).trim() : (gs.getUserName() !== 'guest' ? gs.getUserName() : '');
        var emailParam = (request.queryParams && request.queryParams.email) ? String(request.queryParams.email).trim() : '';
        var accountSysId = '';
        var userSysId = '';

        // 1. Canonical multi-user resolution across sys_user & customer_contact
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
                if (userGr.company) {
                    accountSysId = userGr.getValue('company');
                }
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
                    }
                }
            }
        }

        // Fail closed if caller is not linked to an enterprise account
        if (!accountSysId) {
            response.setBody({ result: [], count: 0, _source: 'sn_ind_tmt_orm_order' });
            return;
        }

        function resolveSite(textHint, explicitLocName, explicitLocCode) {
            var locName = explicitLocName || '';
            var siteCode = explicitLocCode || '';
            var upper = (String(textHint || '') + ' ' + locName + ' ' + siteCode).toUpperCase();
            if (!siteCode) {
                if (upper.indexOf('BLR') !== -1 || upper.indexOf('BANGALORE') !== -1) {
                    siteCode = 'BLR-01';
                    if (!locName) locName = 'Bangalore Cloud & AI R&D Campus';
                } else if (upper.indexOf('CHE') !== -1 || upper.indexOf('CHENNAI') !== -1) {
                    siteCode = 'CHE-02';
                    if (!locName) locName = 'Chennai Automotive Smart Plant';
                } else if (upper.indexOf('MUM') !== -1 || upper.indexOf('MUMBAI') !== -1) {
                    siteCode = 'MUM-HQ';
                    if (!locName) locName = 'Mumbai Global HQ & Trading Floor';
                } else if (upper.indexOf('SGP') !== -1 || upper.indexOf('SINGAPORE') !== -1) {
                    siteCode = 'SGP-01';
                    if (!locName) locName = 'Singapore APAC Regional Gateway';
                } else if (upper.indexOf('LON') !== -1 || upper.indexOf('LONDON') !== -1) {
                    siteCode = 'LON-01';
                    if (!locName) locName = 'London Equinix LD4';
                } else {
                    siteCode = 'PUN-01';
                    if (!locName) locName = 'Pune Technical Center';
                }
            }
            return { siteName: locName || 'Enterprise Site', siteCode: siteCode };
        }

        var orders = [];
        var orderTable = 'sn_ind_tmt_orm_order';
        var testGr = new GlideRecord(orderTable);
        if (!testGr.isValid()) orderTable = 'customer_order';

        var ordGr = new GlideRecord(orderTable);
        if (ordGr.isValid()) {
            if (ordGr.isValidField('account')) {
                ordGr.addQuery('account', accountSysId);
            } else if (ordGr.isValidField('customer')) {
                ordGr.addQuery('customer', accountSysId);
            }
            ordGr.orderByDesc('sys_created_on');
            ordGr.query();

            while (ordGr.next()) {
                var orderId = ordGr.getUniqueValue();
                var orderNum = ordGr.getValue('number') || orderId;
                var pName = ordGr.getValue('short_description') || ordGr.getValue('product_name') || 'Telecom Service Order';
                var rawStatus = String(ordGr.getValue('status') || '').toLowerCase();
                var rawState = String(ordGr.getValue('state') || '').toLowerCase();
                var rawStage = ordGr.getValue('stage') || '';
                var nameLower = pName.toLowerCase();

                // Resolve Order Type from OOB field or description classification
                var orderType = ordGr.getValue('order_type');
                if (!orderType || orderType === 'add') {
                    if (nameLower.indexOf('bundle') !== -1 || nameLower.indexOf('transformation') !== -1 || nameLower.indexOf('infrastructure') !== -1) {
                        orderType = 'Macro Rollout';
                    } else if (nameLower.indexOf('upgrade') !== -1 || nameLower.indexOf('expansion') !== -1 || nameLower.indexOf('10g') !== -1 || nameLower.indexOf('interconnect') !== -1) {
                        orderType = 'Bandwidth Upgrade';
                    } else if (nameLower.indexOf('migration') !== -1 || nameLower.indexOf('cutover') !== -1 || nameLower.indexOf('sip') !== -1) {
                        orderType = 'MACD Change';
                    } else {
                        orderType = 'New Installation';
                    }
                }

                // 2. Query real child sn_ind_tmt_orm_order_line_item records
                var items = [];
                var totalLineMrc = 0;
                var lineLocName = '';
                var lineLocCode = '';
                var lineDueDate = '';

                var liGr = new GlideRecord('sn_ind_tmt_orm_order_line_item');
                if (liGr.isValid()) {
                    liGr.addQuery('order', orderId);
                    liGr.orderBy('sys_created_on');
                    liGr.query();
                    while (liGr.next()) {
                        var liDesc = liGr.getValue('short_description') || (liGr.offering ? liGr.offering.getDisplayValue() : '') || pName;
                        var liLower = liDesc.toLowerCase();
                        var liQty = parseInt(String(liGr.getValue('quantity') || '1'), 10) || 1;
                        var liMrc = parseFloat(String(liGr.getValue('mrc') || liGr.getValue('monthly_recurring_price') || liGr.getValue('unit_price') || '0').replace(/[^0-9.]/g, '')) || 0;
                        totalLineMrc += liMrc;

                        if (!lineLocName && liGr.isValidField('location') && liGr.location) {
                            lineLocName = liGr.location.getDisplayValue() || '';
                            if (liGr.location.correlation_id) lineLocCode = String(liGr.location.correlation_id).toUpperCase();
                        }
                        if (!lineDueDate && liGr.isValidField('committed_due_date') && liGr.getValue('committed_due_date')) {
                            lineDueDate = String(liGr.getValue('committed_due_date')).split(' ')[0];
                        }

                        var liCat = (liLower.indexOf('sip') !== -1 || liLower.indexOf('voice') !== -1) ? 'Voice & SIP' :
                                    (liLower.indexOf('wi-fi') !== -1 || liLower.indexOf('mobile') !== -1 || liLower.indexOf('sim') !== -1) ? 'Mobile / Wireless' :
                                    (liLower.indexOf('interconnect') !== -1 || liLower.indexOf('peering') !== -1 || liLower.indexOf('directconnect') !== -1) ? 'Cloud Interconnect' : 'Core WAN & Circuits';

                        items.push({
                            sys_id: liGr.getUniqueValue(),
                            category: liCat,
                            description: liDesc,
                            action: liGr.getValue('action') || 'add',
                            quantity: liQty,
                            unit: (liCat === 'Voice & SIP') ? 'Trunks' : (liCat === 'Mobile / Wireless' ? 'SIMs' : 'Circuit'),
                            monthly_recurring_cost: liMrc > 0 ? liMrc : undefined,
                            status: liGr.getDisplayValue('status') || liGr.getDisplayValue('state') || 'In Progress'
                        });
                    }
                }

                // 3. Query real child sn_ind_tmt_orm_order_task fulfillment milestones
                var stages = [];
                var completedStages = 0;
                var activeTaskName = '';
                var otGr = new GlideRecord('sn_ind_tmt_orm_order_task');
                if (otGr.isValid()) {
                    otGr.addQuery('customer_order', orderId);
                    otGr.orderBy('sys_created_on');
                    otGr.query();
                    while (otGr.next()) {
                        var tStateRaw = String(otGr.getValue('state') || '1').toLowerCase();
                        var tName = otGr.getValue('short_description') || 'Fulfillment Task';
                        var tStageStatus = 'pending';
                        var tDate = '';
                        if (tStateRaw === '3' || tStateRaw === '7' || tStateRaw.indexOf('complete') !== -1 || tStateRaw.indexOf('closed') !== -1) {
                            tStageStatus = 'complete';
                            completedStages++;
                            tDate = (otGr.getValue('closed_at') || otGr.getValue('sys_updated_on') || '').split(' ')[0] || 'Completed';
                        } else if (tStateRaw === '2' || tStateRaw.indexOf('work') !== -1 || tStateRaw.indexOf('progress') !== -1) {
                            tStageStatus = 'current';
                            tDate = 'In Progress';
                            if (!activeTaskName) activeTaskName = tName;
                        }
                        if (!lineLocName && otGr.isValidField('location') && otGr.location) {
                            lineLocName = otGr.location.getDisplayValue() || '';
                            if (otGr.location.correlation_id) lineLocCode = String(otGr.location.correlation_id).toUpperCase();
                        }
                        stages.push({
                            name: tName,
                            status: tStageStatus,
                            date: tDate
                        });
                    }
                }

                // Normalize overall order status & progress from real status + tasks
                var displayStatus = 'In Progress';
                var progressPct = 0;
                if (rawStatus === 'completed' || rawState === 'completed' || rawStatus === 'closed' || rawState === 'closed' || rawStatus === 'closed_complete') {
                    displayStatus = 'Completed';
                    progressPct = 100;
                    rawStage = activeTaskName || 'Delivered & Accepted';
                } else if (rawStatus === 'pending_acceptance' || rawState === 'pending_acceptance') {
                    displayStatus = 'Pending Acceptance';
                    progressPct = stages.length > 0 ? Math.round((completedStages / stages.length) * 100) : 85;
                    rawStage = activeTaskName || 'Customer UAT Active';
                } else {
                    displayStatus = 'In Progress';
                    if (stages.length > 0) {
                        progressPct = Math.round(((completedStages + (activeTaskName ? 0.5 : 0)) / stages.length) * 100);
                        rawStage = activeTaskName || rawStage || stages[stages.length - 1].name;
                    } else {
                        progressPct = 50;
                        rawStage = rawStage || 'Provisioning Scheduled';
                    }
                }

                // Resolve real order MRC (header or sum of real line items — null if 0 so UI catalog config supplies default)
                var headerMrc = parseFloat(String(ordGr.getValue('mrc') || ordGr.getValue('total_monthly_recurring_price') || '0').replace(/[^0-9.]/g, '')) || 0;
                var effectiveMrc = headerMrc > 0 ? headerMrc : (totalLineMrc > 0 ? totalLineMrc : null);

                var siteInfo = resolveSite(pName, lineLocName, lineLocCode);
                var createdOn = ordGr.getValue('order_date') || ordGr.getValue('sys_created_on') || '';
                var dateOnly = createdOn ? createdOn.split(' ')[0] : '';

                // Only synthesize single display item if 0 line items exist on newly added order
                if (items.length === 0) {
                    items.push({
                        category: (nameLower.indexOf('sip') !== -1 || nameLower.indexOf('voice') !== -1) ? 'Voice & SIP' :
                                  (nameLower.indexOf('wi-fi') !== -1 || nameLower.indexOf('mobile') !== -1) ? 'Mobile / Wireless' :
                                  (nameLower.indexOf('interconnect') !== -1 || nameLower.indexOf('peering') !== -1) ? 'Cloud Interconnect' : 'Core WAN & Circuits',
                        description: pName,
                        quantity: 1,
                        unit: 'Circuit',
                        status: rawStage
                    });
                }

                orders.push({
                    sys_id: orderId,
                    order_number: orderNum,
                    product_name: pName,
                    order_type: orderType,
                    site_location: siteInfo.siteName,
                    site_code: siteInfo.siteCode,
                    stage: rawStage,
                    status: displayStatus,
                    progress_pct: progressPct,
                    summary: pName + ' provisioning for ' + siteInfo.siteName + ' (' + siteInfo.siteCode + ').',
                    target_delivery_date: lineDueDate || (displayStatus === 'Completed' ? dateOnly : ''),
                    created_at: createdOn,
                    monthly_recurring_cost: effectiveMrc,
                    items: items,
                    stages: stages,
                    _has_real_line_items: totalLineMrc > 0 || (items.length > 0 && Boolean(items[0].sys_id)),
                    _has_real_tasks: stages.length > 0,
                    _source: 'sn_ind_tmt_orm_order'
                });
            }
        }

        gs.info('[B2B Portal API] /orders returning ' + orders.length + ' scoped orders for ' + userName);
        response.setBody({ result: orders, count: orders.length, _source: 'sn_ind_tmt_orm_order' });
    } catch (e) {
        gs.error('[B2B Portal API /orders Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
