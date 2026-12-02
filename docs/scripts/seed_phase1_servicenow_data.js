// ============================================================================
// ServiceNow Background Script (Run as admin in System Definition -> Scripts - Background)
// Purpose: Seed 100% OOB columns ONLY (ZERO new custom u_* columns added)
// Idempotent: Safe to run multiple times without creating duplicate records.
// ============================================================================
(function seedTataB2BData() {
    var ACCOUNT_ID = '66c0d2e02bc4935016f8f0aef291bf09'; // Tata B2B Enterprise Services

    var accGr = new GlideRecord('customer_account');
    if (!accGr.get(ACCOUNT_ID)) {
        gs.print('ERROR: customer_account ' + ACCOUNT_ID + ' not found.');
        return;
    }
    gs.print('Target Account: ' + accGr.getValue('name'));

    // ------------------------------------------------------------------------
    // 1. Create / Verify 5 cmn_location records (OOB columns only)
    // ------------------------------------------------------------------------
    var SITES = [
        { code: 'PUN-01', name: 'Pune Technical Center', city: 'Pune', country: 'India' },
        { code: 'MUM-HQ', name: 'Mumbai Global HQ & Trading Floor', city: 'Mumbai', country: 'India' },
        { code: 'BLR-01', name: 'Bangalore Cloud & AI R&D Campus', city: 'Bangalore', country: 'India' },
        { code: 'CHE-02', name: 'Chennai Automotive Smart Plant', city: 'Chennai', country: 'India' },
        { code: 'SGP-01', name: 'Singapore APAC Regional Gateway', city: 'Singapore', country: 'Singapore' }
    ];

    var locByCode = {};
    var locByNameLower = {};
    for (var s = 0; s < SITES.length; s++) {
        var site = SITES[s];
        var locGr = new GlideRecord('cmn_location');
        locGr.addQuery('name', site.name);
        locGr.setLimit(1);
        locGr.query();
        var locSysId = '';
        if (locGr.next()) {
            locSysId = locGr.getUniqueValue();
            if (!locGr.getValue('company')) locGr.setValue('company', ACCOUNT_ID);
            if (!locGr.getValue('correlation_id')) locGr.setValue('correlation_id', site.code);
            if (locGr.isValidField('sn_tmt_core_external_id') && !locGr.getValue('sn_tmt_core_external_id')) {
                locGr.setValue('sn_tmt_core_external_id', site.code);
            }
            locGr.update();
        } else {
            locGr.initialize();
            locGr.setValue('name', site.name);
            locGr.setValue('city', site.city);
            locGr.setValue('country', site.country);
            locGr.setValue('company', ACCOUNT_ID);
            locGr.setValue('correlation_id', site.code);
            if (locGr.isValidField('sn_tmt_core_external_id')) {
                locGr.setValue('sn_tmt_core_external_id', site.code);
            }
            locSysId = locGr.insert() || '';
        }
        locByCode[site.code] = locSysId;
        locByNameLower[site.name.toLowerCase()] = locSysId;
        gs.print('Location [' + site.code + '] -> ' + locSysId);
    }

    function resolveSiteSysId(textHint) {
        var u = String(textHint || '').toUpperCase();
        if (u.indexOf('BLR') !== -1 || u.indexOf('BANGALORE') !== -1) return locByCode['BLR-01'];
        if (u.indexOf('CHE') !== -1 || u.indexOf('CHENNAI') !== -1) return locByCode['CHE-02'];
        if (u.indexOf('MUM') !== -1 || u.indexOf('MUMBAI') !== -1) return locByCode['MUM-HQ'];
        if (u.indexOf('SGP') !== -1 || u.indexOf('SINGAPORE') !== -1) return locByCode['SGP-01'];
        return locByCode['PUN-01'];
    }

    // ------------------------------------------------------------------------
    // 2. Relink sn_install_base_sold_product.product_location & seed OOB pricing
    // ------------------------------------------------------------------------
    var spGr = new GlideRecord('sn_install_base_sold_product');
    spGr.addQuery('account', ACCOUNT_ID);
    spGr.query();
    var spUpdated = 0;
    while (spGr.next()) {
        var sNum = String(spGr.getValue('number') || '').toUpperCase();
        var sName = String(spGr.getValue('name') || '');
        var curLocRaw = String(spGr.getValue('product_location') || '').trim();
        var targetLocSysId = resolveSiteSysId(sNum + ' ' + sName + ' ' + curLocRaw);

        var needsUpdate = false;
        // Fix raw string values in Reference field product_location
        if (curLocRaw !== targetLocSysId) {
            spGr.setValue('product_location', targetLocSysId);
            needsUpdate = true;
        }

        // Populate OOB monthly_recurring_price & annual_recurring_price when $0
        var curMrc = parseFloat(String(spGr.getValue('monthly_recurring_price') || '0').replace(/[^0-9.]/g, '')) || 0;
        if (curMrc <= 0) {
            var mrcVal = 1200;
            if (sNum.indexOf('MOB-') === 0) mrcVal = 55;
            else if (sNum.indexOf('SIP-') === 0) mrcVal = sName.indexOf('500') !== -1 ? 1400 : 450;
            else if (sNum.indexOf('DIA-') === 0 || sName.toLowerCase().indexOf('directconnect') !== -1 || sName.toLowerCase().indexOf('10g') !== -1) {
                mrcVal = sName.toLowerCase().indexOf('10g') !== -1 ? 3500 : 850;
            } else if (sNum.indexOf('CKT-') === 0) {
                mrcVal = sName.toLowerCase().indexOf('10g') !== -1 ? 3200 : 1800;
            }
            spGr.setValue('monthly_recurring_price', mrcVal);
            spGr.setValue('annual_recurring_price', mrcVal * 12);
            needsUpdate = true;
        }

        if (needsUpdate) {
            spGr.setWorkflow(false);
            spGr.update();
            spUpdated++;
        }
    }
    gs.print('Updated sn_install_base_sold_product records: ' + spUpdated);

    // ------------------------------------------------------------------------
    // 3. Seed sn_ind_tmt_orm_order pricing + sn_ind_tmt_orm_order_line_item + sn_ind_tmt_orm_order_task
    // ------------------------------------------------------------------------
    var MILESTONES = [
        'Site Survey & Engineering Feasibility',
        'Optical Fiber Conduit & Path Build',
        'CPE Hardware Dispatch & Configuration',
        'End-to-End Throughput & Acceptance Testing',
        'Service Handover & Billing Activation'
    ];

    var ordGr = new GlideRecord('sn_ind_tmt_orm_order');
    ordGr.addQuery('account', ACCOUNT_ID);
    ordGr.query();
    var lineItemsCreated = 0;
    var tasksCreated = 0;

    while (ordGr.next()) {
        var ordSysId = ordGr.getUniqueValue();
        var ordNum = ordGr.getValue('number') || '';
        var ordDesc = ordGr.getValue('short_description') || 'Telecom Provisioning Order';
        var ordStatus = String(ordGr.getValue('status') || '').toLowerCase();
        var ordLower = ordDesc.toLowerCase();
        var isCompleted = (ordStatus === 'completed' || ordStatus === 'closed');
        var locSysIdForOrd = resolveSiteSysId(ordDesc);

        var calcMrc = (ordLower.indexOf('10g') !== -1 || ordLower.indexOf('bundle') !== -1) ? 14200
            : (ordLower.indexOf('sip') !== -1) ? 8400
            : (ordLower.indexOf('directconnect') !== -1 || ordLower.indexOf('cloud') !== -1) ? 9200
            : 4200;

        var curOrdMrc = parseFloat(String(ordGr.getValue('mrc') || '0').replace(/[^0-9.]/g, '')) || 0;
        if (curOrdMrc <= 0) {
            ordGr.setValue('mrc', calcMrc);
            if (ordGr.isValidField('total_monthly_recurring_price')) {
                ordGr.setValue('total_monthly_recurring_price', calcMrc);
            }
            ordGr.setWorkflow(false);
            ordGr.update();
        }

        // Check existing sn_ind_tmt_orm_order_line_item
        var liCheck = new GlideRecord('sn_ind_tmt_orm_order_line_item');
        liCheck.addQuery('order', ordSysId);
        liCheck.setLimit(1);
        liCheck.query();
        var liSysId = '';
        if (liCheck.next()) {
            liSysId = liCheck.getUniqueValue();
        } else {
            var liGr = new GlideRecord('sn_ind_tmt_orm_order_line_item');
            liGr.initialize();
            liGr.setValue('order', ordSysId);
            liGr.setValue('account', ACCOUNT_ID);
            liGr.setValue('short_description', ordDesc);
            liGr.setValue('action', 'add');
            liGr.setValue('quantity', '1');
            liGr.setValue('monthly_recurring_price', calcMrc);
            liGr.setValue('mrc', calcMrc);
            liGr.setValue('unit_price', calcMrc);
            liGr.setValue('annual_recurring_price', calcMrc * 12);
            if (liGr.isValidField('location')) liGr.setValue('location', locSysIdForOrd);
            if (liGr.isValidField('committed_due_date')) liGr.setValue('committed_due_date', isCompleted ? '2026-10-18' : '2026-12-15');
            liGr.setValue('state', isCompleted ? 'completed' : 'in_progress');
            liGr.setValue('status', isCompleted ? 'completed' : 'in_progress');
            liSysId = liGr.insert() || '';
            if (liSysId) lineItemsCreated++;
        }

        // Check existing sn_ind_tmt_orm_order_task milestones
        var tCheck = new GlideRecord('sn_ind_tmt_orm_order_task');
        tCheck.addQuery('customer_order', ordSysId);
        tCheck.setLimit(1);
        tCheck.query();
        if (!tCheck.hasNext()) {
            var completedThreshold = isCompleted ? 5 : ((ordNum.slice(-1) % 2 === 0) ? 3 : 2);
            for (var m = 0; m < MILESTONES.length; m++) {
                var tGr = new GlideRecord('sn_ind_tmt_orm_order_task');
                tGr.initialize();
                tGr.setValue('customer_order', ordSysId);
                if (liSysId && tGr.isValidField('order_line_item')) {
                    tGr.setValue('order_line_item', liSysId);
                }
                tGr.setValue('short_description', MILESTONES[m]);
                if (tGr.isValidField('milestone')) tGr.setValue('milestone', true);
                if (tGr.isValidField('location')) tGr.setValue('location', locSysIdForOrd);

                var st = (m < completedThreshold) ? '3' : (m === completedThreshold ? '2' : '1');
                tGr.setValue('state', st); // 3=Closed Complete, 2=WIP, 1=Open
                if (tGr.isValidField('percent_complete')) {
                    tGr.setValue('percent_complete', st === '3' ? 100 : (st === '2' ? 50 : 0));
                }
                if (tGr.insert()) tasksCreated++;
            }
        }
    }
    gs.print('Created Line Items: ' + lineItemsCreated + ' | Created Order Tasks: ' + tasksCreated);
})();
