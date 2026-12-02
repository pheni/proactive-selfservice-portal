(function processServices(request, response) {
    try {
        var userName = (request.queryParams && request.queryParams.user_name) ? String(request.queryParams.user_name).trim() : (gs.getUserName() !== 'guest' ? gs.getUserName() : '');
        var emailParam = (request.queryParams && request.queryParams.email) ? String(request.queryParams.email).trim() : '';
        var accountId = '';
        var accountName = '';
        var userSysId = '';

        // 1. Canonical multi-user lookup (supports customer_contact AND sys_user e.g. goutam.hazra & anish.kutti)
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
                    accountId = userGr.getValue('company');
                    accountName = userGr.company.getDisplayValue() || '';
                }
            }
            if (!accountId) {
                var cGr = new GlideRecord('customer_contact');
                if (userSysId && cGr.get(userSysId) && cGr.account) {
                    accountId = cGr.getValue('account');
                    accountName = cGr.account.getDisplayValue() || '';
                } else {
                    cGr.initialize();
                    if (userName) cGr.addQuery('user_name', userName);
                    if (emailParam) cGr.addQuery('email', emailParam);
                    cGr.addQuery('active', true);
                    cGr.setLimit(1);
                    cGr.query();
                    if (cGr.next() && cGr.account) {
                        accountId = cGr.getValue('account');
                        accountName = cGr.account.getDisplayValue() || '';
                    }
                }
            }
        }

        // Fail closed: no hardcoded fallback to Tata B2B when user is unlinked
        if (!accountId) {
            response.setBody({ result: [], sites: [], total_count: 0, tsm_module: true, _source: 'tsm_database' });
            return;
        }

        // Query active cases for this account sorted P1-first then newest
        var activeCasesByCkt = {};
        var activeCasesBySpId = {};
        var activeCaseGr = new GlideRecord('sn_customerservice_case');
        activeCaseGr.addActiveQuery();
        activeCaseGr.addQuery('account', accountId);
        activeCaseGr.orderBy('priority');
        activeCaseGr.orderByDesc('sys_created_on');
        activeCaseGr.query();
        while (activeCaseGr.next()) {
            var cNum = activeCaseGr.getValue('number');
            var pVal = activeCaseGr.getValue('priority') || '3';
            var spVal = activeCaseGr.isValidField('sold_product') ? activeCaseGr.getValue('sold_product') : '';
            if (spVal && !activeCasesBySpId[spVal]) {
                activeCasesBySpId[spVal] = { number: cNum, priority: pVal };
            }

            var ciTag = activeCaseGr.cmdb_ci ? (activeCaseGr.cmdb_ci.getValue('asset_tag') || activeCaseGr.cmdb_ci.getValue('name')) : '';
            var assetTag = activeCaseGr.asset ? activeCaseGr.asset.getValue('asset_tag') : '';
            var descText = (activeCaseGr.getValue('short_description') || '') + ' ' + (activeCaseGr.getValue('description') || '');

            if (ciTag && !activeCasesByCkt[ciTag.toUpperCase()]) activeCasesByCkt[ciTag.toUpperCase()] = { number: cNum, priority: pVal };
            if (assetTag && !activeCasesByCkt[assetTag.toUpperCase()]) activeCasesByCkt[assetTag.toUpperCase()] = { number: cNum, priority: pVal };

            var cktMatches = descText.match(/\b[A-Z]{2,5}-[A-Z0-9-]+\b/ig);
            if (cktMatches) {
                for (var m = 0; m < cktMatches.length; m++) {
                    var cKey = cktMatches[m].toUpperCase();
                    if (!activeCasesByCkt[cKey]) {
                        activeCasesByCkt[cKey] = { number: cNum, priority: pVal };
                    }
                }
            }
        }

        var services = [];
        var sitesMap = {};
        var siteParam = (request.queryParams && (request.queryParams.site || request.queryParams.site_code)) ? String(request.queryParams.site || request.queryParams.site_code).toUpperCase() : '';

        var spGr = new GlideRecord('sn_install_base_sold_product');
        spGr.addQuery('account', accountId);
        spGr.orderBy('number');
        spGr.query();

        while (spGr.next()) {
            var spSysId = spGr.getUniqueValue();
            var serviceId = spGr.getValue('number') || spSysId;
            var serviceName = spGr.getValue('name') || 'Managed Telecom Service';

            // 1. Prefer real cmn_location display value when product_location is properly linked
            var locationName = '';
            var siteCode = '';
            var rawLocVal = String(spGr.getValue('product_location') || '').trim();
            if (spGr.product_location) {
                var dispLoc = String(spGr.getDisplayValue('product_location') || '').trim();
                if (dispLoc && dispLoc !== rawLocVal) {
                    locationName = dispLoc;
                } else if (rawLocVal && !/^[a-f0-9]{32}$/i.test(rawLocVal)) {
                    // Legacy raw string seeded in reference column until relinked to cmn_location
                    locationName = rawLocVal;
                }
                if (spGr.product_location.correlation_id) {
                    siteCode = String(spGr.product_location.correlation_id).trim().toUpperCase();
                } else if (spGr.product_location.sn_tmt_core_external_id) {
                    siteCode = String(spGr.product_location.sn_tmt_core_external_id).trim().toUpperCase();
                }
            }

            // Clean location/site code fallback from locationName or circuit ID
            var sUpper = (serviceId + ' ' + serviceName + ' ' + locationName).toUpperCase();
            if (!siteCode) {
                if (sUpper.indexOf('BLR') !== -1 || sUpper.indexOf('BANGALORE') !== -1) {
                    siteCode = 'BLR-01';
                    if (!locationName) locationName = 'Bangalore Cloud & AI R&D Campus';
                } else if (sUpper.indexOf('CHE') !== -1 || sUpper.indexOf('CHENNAI') !== -1) {
                    siteCode = 'CHE-02';
                    if (!locationName) locationName = 'Chennai Automotive Smart Plant';
                } else if (sUpper.indexOf('MUM') !== -1 || sUpper.indexOf('MUMBAI') !== -1) {
                    siteCode = 'MUM-HQ';
                    if (!locationName) locationName = 'Mumbai Global HQ & Trading Floor';
                } else if (sUpper.indexOf('SGP') !== -1 || sUpper.indexOf('SINGAPORE') !== -1) {
                    siteCode = 'SGP-01';
                    if (!locationName) locationName = 'Singapore APAC Regional Gateway';
                } else if (sUpper.indexOf('PUN') !== -1 || sUpper.indexOf('PUNE') !== -1) {
                    siteCode = 'PUN-01';
                    if (!locationName) locationName = 'Pune Technical Center';
                } else {
                    siteCode = locationName ? locationName.replace(/[^A-Z0-9]/gi, '').substring(0, 6).toUpperCase() : 'SITE-01';
                    if (!locationName) locationName = accountName || 'Enterprise Site';
                }
            }
            if (!locationName) locationName = accountName || 'Enterprise Site';

            if (!sitesMap[siteCode]) {
                sitesMap[siteCode] = { code: siteCode, name: locationName, count: 0 };
            }
            sitesMap[siteCode].count++;

            if (siteParam && siteCode !== siteParam && sUpper.indexOf(siteParam) === -1) {
                continue;
            }

            // Domain classification (OOB prefix/name + product offering)
            var offeringName = spGr.prd_offering ? String(spGr.prd_offering.getDisplayValue() || '') : '';
            var prodName = spGr.product ? String(spGr.product.getDisplayValue() || '') : '';
            var catHint = (serviceId + ' ' + serviceName + ' ' + offeringName + ' ' + prodName).toLowerCase();

            var assetType = 'Core WAN & Circuits';
            var prodFamily = 'WAN & Internet';
            if (serviceId.toUpperCase().indexOf('MOB-') === 0 || /\b(sim|mobile|roaming|5g|data pool)\b/i.test(catHint)) {
                assetType = 'Mobile Fleet & SIMs';
                prodFamily = 'Mobility & IoT';
            } else if (serviceId.toUpperCase().indexOf('SIP-') === 0 || /\b(sip|voice|voice trunk|sbc)\b/i.test(catHint)) {
                assetType = 'Voice & SIP Trunks';
                prodFamily = 'Voice & Unified Comm';
            } else if (serviceId.toUpperCase().indexOf('DIA-') === 0 || serviceId.toUpperCase().indexOf('FBR-') === 0 || serviceId.toUpperCase().indexOf('CCE-') === 0 || serviceId.toUpperCase() === 'CKT-SGP-01' || /\b(dia|fiber|broadband|directconnect|cross-connect|cloud connect)\b/i.test(catHint)) {
                assetType = 'Fiber Broadband';
                prodFamily = (catHint.indexOf('directconnect') !== -1 || catHint.indexOf('cloud') !== -1 || catHint.indexOf('cross-connect') !== -1) ? 'Cloud & Interconnect' : 'Broadband & Optical';
            }

            // OOB DB Pricing (null/0 allowed — UI catalog config supplies domain default when 0)
            var rawMrc = parseFloat(String(spGr.getValue('monthly_recurring_price') || '0').replace(/[^0-9.]/g, '')) || 0;
            var rawArc = parseFloat(String(spGr.getValue('annual_recurring_price') || '0').replace(/[^0-9.]/g, '')) || 0;
            var qtyVal = parseInt(String(spGr.getValue('quantity') || '1'), 10) || 1;

            var matchingCase = activeCasesBySpId[spSysId] || activeCasesByCkt[serviceId.toUpperCase()];
            var statusStr = 'Operational';
            var activeCaseNum = null;
            if (matchingCase) {
                statusStr = (matchingCase.priority === '1') ? 'Critical' : 'Degraded';
                activeCaseNum = matchingCase.number;
            }

            services.push({
                sys_id: spSysId,
                service_id: serviceId,
                number: serviceId,
                name: serviceName,
                site_code: siteCode,
                site_name: locationName,
                location: locationName,
                category: assetType,
                product_family: prodFamily,
                offering: offeringName || prodName || '',
                quantity: qtyVal,
                monthly_recurring_price: rawMrc > 0 ? rawMrc : null,
                annual_recurring_price: rawArc > 0 ? rawArc : null,
                state: spGr.getDisplayValue('state') || 'installed',
                status: statusStr,
                active_case: activeCaseNum,
                tsm_table: 'sn_install_base_sold_product',
                _source: 'tsm_database'
            });
        }

        services.sort(function(a, b) {
            var pOrder = { 'Critical': 0, 'Degraded': 1, 'Operational': 2, 'Maintenance': 3 };
            var pA = pOrder[a.status] !== undefined ? pOrder[a.status] : 2;
            var pB = pOrder[b.status] !== undefined ? pOrder[b.status] : 2;
            if (pA !== pB) return pA - pB;
            var fOrder = { 'Core WAN & Circuits': 0, 'Fiber Broadband': 1, 'Voice & SIP Trunks': 2, 'Mobile Fleet & SIMs': 3 };
            var fA = fOrder[a.category] !== undefined ? fOrder[a.category] : 4;
            var fB = fOrder[b.category] !== undefined ? fOrder[b.category] : 4;
            if (fA !== fB) return fA - fB;
            return (a.name || '').localeCompare(b.name || '');
        });

        var dynamicSites = [];
        for (var sk in sitesMap) {
            if (Object.prototype.hasOwnProperty.call(sitesMap, sk)) {
                dynamicSites.push(sitesMap[sk]);
            }
        }
        dynamicSites.sort(function(a, b) { return a.name.localeCompare(b.name); });

        response.setBody({
            result: services,
            sites: dynamicSites,
            total_count: services.length,
            tsm_module: true,
            _source: 'tsm_database'
        });
    } catch (e) {
        gs.error('[B2B Portal API /services Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
