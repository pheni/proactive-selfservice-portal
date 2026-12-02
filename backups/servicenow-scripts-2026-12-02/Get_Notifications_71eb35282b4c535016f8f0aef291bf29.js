(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    try {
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

        var notifications = [];

        if (accountId) {
            var caseGr = new GlideRecord('sn_customerservice_case');
            caseGr.addQuery('account', accountId);
            caseGr.orderByDesc('sys_updated_on');
            caseGr.setLimit(4);
            caseGr.query();
            while (caseGr.next()) {
                var prio = String(caseGr.getValue('priority') || '3');
                var stateVal = String(caseGr.getValue('state') || '1');
                var isResolved = (stateVal === '6' || stateVal === '3' || stateVal === '7');
                var caseNum = caseGr.getValue('number') || '';
                var svcName = caseGr.sold_product ? caseGr.sold_product.getDisplayValue() : 'Managed Enterprise Service';
                var sevLabel = prio === '1' ? 'P1' : prio === '2' ? 'P2' : prio === '3' ? 'P3' : 'Info';
                if (isResolved) sevLabel = 'Info';

                notifications.push({
                    id: 'notif-case-' + caseGr.getUniqueValue(),
                    type: isResolved ? 'resolution' : 'incident',
                    title: (isResolved ? 'Resolved: ' : (sevLabel + ' Case Update: ')) + caseNum + ' — ' + svcName,
                    summary: caseGr.getValue('short_description') || 'Support case updated in dashboard.',
                    timestamp: caseGr.getDisplayValue('sys_updated_on') || caseGr.getDisplayValue('sys_created_on') || '',
                    service: svcName,
                    caseNumber: caseNum,
                    severity: sevLabel,
                    isRead: isResolved
                });
            }

            var ordGr = new GlideRecord('sn_ind_tmt_orm_order');
            ordGr.addQuery('account', accountId);
            ordGr.orderByDesc('sys_created_on');
            ordGr.setLimit(2);
            ordGr.query();
            while (ordGr.next()) {
                var ordNum = ordGr.getValue('number') || '';
                var ordStatus = ordGr.getDisplayValue('status') || ordGr.getDisplayValue('state') || 'In Progress';
                notifications.push({
                    id: 'notif-ord-' + ordGr.getUniqueValue(),
                    type: 'maintenance',
                    title: 'Order ' + ordNum + ' — ' + ordStatus,
                    summary: ordGr.getValue('short_description') || 'Enterprise circuit provisioning milestone updated.',
                    timestamp: ordGr.getDisplayValue('sys_updated_on') || ordGr.getDisplayValue('sys_created_on') || '',
                    service: ordNum,
                    severity: 'Info',
                    isRead: ordStatus.toLowerCase().indexOf('complete') !== -1
                });
            }
        }

        response.setStatus(200);
        response.setContentType('application/json');
        response.setBody({ result: notifications, _source: 'database' });
    } catch (e) {
        response.setStatus(500);
        response.setBody({ error: String(e.message || e) });
    }
})(request, response);
