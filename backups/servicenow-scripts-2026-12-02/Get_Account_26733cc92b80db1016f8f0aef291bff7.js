(function processAccount(request, response) {
    try {
        var userName = (request.queryParams && request.queryParams.user_name) ? String(request.queryParams.user_name).trim() : (gs.getUserName() !== 'guest' ? gs.getUserName() : '');
        var emailParam = (request.queryParams && request.queryParams.email) ? String(request.queryParams.email).trim() : '';
        var fullName = 'Enterprise User';
        var userTitle = 'Infrastructure Lead';
        var userEmail = '';
        var userPhone = '';
        var accountId = '';
        var accountName = '';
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
                fullName = userGr.getDisplayValue('name') || fullName;
                userTitle = userGr.getValue('title') || userTitle;
                userEmail = userGr.getValue('email') || '';
                userPhone = userGr.getValue('phone') || '';
                if (userGr.company) {
                    accountId = userGr.getValue('company');
                }
            }

            if (!accountId) {
                var cGr = new GlideRecord('customer_contact');
                if (userSysId && cGr.get(userSysId)) {
                    if (cGr.account) accountId = cGr.getValue('account');
                    if (cGr.getDisplayValue('name')) fullName = cGr.getDisplayValue('name');
                    if (cGr.getValue('email')) userEmail = cGr.getValue('email');
                    if (cGr.getValue('phone')) userPhone = cGr.getValue('phone');
                } else {
                    cGr.initialize();
                    if (userName) cGr.addQuery('user_name', userName);
                    if (emailParam) cGr.addQuery('email', emailParam);
                    cGr.addQuery('active', true);
                    cGr.setLimit(1);
                    cGr.query();
                    if (cGr.next()) {
                        if (cGr.account) accountId = cGr.getValue('account');
                        if (cGr.getDisplayValue('name')) fullName = cGr.getDisplayValue('name');
                        if (cGr.getValue('email')) userEmail = cGr.getValue('email');
                        if (cGr.getValue('phone')) userPhone = cGr.getValue('phone');
                    }
                }
            }
        }

        if (!accountId) {
            response.setBody({
                result: {
                    account_id: '',
                    name: 'No Account Associated',
                    tier: 'None',
                    sla_tier: 'None',
                    health_score: 0,
                    health_status: 'Unlinked',
                    acv: '$0',
                    sites_count: 0,
                    active_subscriptions_count: 0,
                    orders_count: 0,
                    open_tickets_count: 0,
                    primary_contact: {
                        name: fullName,
                        title: userTitle,
                        email: userEmail,
                        phone: userPhone
                    },
                    _source: 'database'
                },
                _source: 'database'
            });
            return;
        }

        var accGr = new GlideRecord('customer_account');
        if (accGr.get(accountId)) {
            accountName = accGr.getValue('name') || 'Enterprise Account';
        }

        // Query live sold products for count, distinct sites, and OOB recurring price (ACV/MRC)
        var soldProductCount = 0;
        var siteSet = {};
        var totalAcvNum = 0;
        var spCountGr = new GlideRecord('sn_install_base_sold_product');
        if (spCountGr.isValid()) {
            spCountGr.addQuery('account', accountId);
            spCountGr.query();
            while (spCountGr.next()) {
                soldProductCount++;
                var rawLoc = String(spCountGr.getValue('product_location') || '').trim();
                var dispLoc = String(spCountGr.getDisplayValue('product_location') || '').trim();
                var locLabel = (dispLoc && dispLoc !== rawLoc) ? dispLoc : (!/^[a-f0-9]{32}$/i.test(rawLoc) ? rawLoc : '');
                if (locLabel) siteSet[locLabel] = true;

                var arp = parseFloat(String(spCountGr.getValue('annual_recurring_price') || '').replace(/[^0-9.]/g, ''));
                var mrp = parseFloat(String(spCountGr.getValue('monthly_recurring_price') || '').replace(/[^0-9.]/g, ''));
                if (!isNaN(arp) && arp > 0) totalAcvNum += arp;
                else if (!isNaN(mrp) && mrp > 0) totalAcvNum += (mrp * 12);
            }
        }
        var distinctSites = Object.keys(siteSet).length;

        if (distinctSites === 0) {
            var locCountGr = new GlideRecord('cmn_location');
            if (locCountGr.isValid()) {
                locCountGr.addQuery('company', accountId);
                locCountGr.query();
                distinctSites = locCountGr.getRowCount();
            }
        }

        // Count live orders for this account
        var orderCount = 0;
        var ordCountGr = new GlideRecord('sn_ind_tmt_orm_order');
        if (ordCountGr.isValid()) {
            ordCountGr.addQuery('account', accountId);
            ordCountGr.query();
            orderCount = ordCountGr.getRowCount();
        }

        // Count open tickets for this account
        var caseCount = 0;
        var p1Active = 0;
        var csCountGr = new GlideRecord('sn_customerservice_case');
        if (csCountGr.isValid()) {
            csCountGr.addActiveQuery();
            csCountGr.addQuery('account', accountId);
            csCountGr.query();
            while (csCountGr.next()) {
                caseCount++;
                if (String(csCountGr.getValue('priority') || '') === '1') p1Active++;
            }
        }

        var computedHealth = Math.max(70, 100 - (p1Active * 8) - Math.max(0, caseCount - p1Active) * 1);
        var formattedAcv = totalAcvNum > 0 ? ('$' + Math.round(totalAcvNum).toLocaleString('en-US')) : null;

        var accData = {
            account_id: accountId,
            name: accountName,
            tier: 'Tier-1 Platinum',
            sla_tier: 'Platinum (99.95% Uptime)',
            health_score: computedHealth,
            health_status: p1Active > 0 ? 'Degraded' : 'Healthy',
            acv: formattedAcv,
            sites_count: distinctSites,
            active_subscriptions_count: soldProductCount,
            orders_count: orderCount,
            open_tickets_count: caseCount,
            primary_contact: {
                name: fullName,
                title: userTitle,
                email: userEmail || '',
                phone: userPhone || ''
            },
            _source: 'database'
        };

        response.setBody({ result: accData, _source: 'database' });
    } catch (e) {
        gs.error('[B2B Portal API /account Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
