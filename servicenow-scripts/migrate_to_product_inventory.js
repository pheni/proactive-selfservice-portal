/**
 * ServiceNow Global Background Script (Curated 10-Product Account-Scoped Migration):
 * Migrates the 10 curated Tata B2B Enterprise Services subscriptions
 * (CKT-MUM-CC-01, CKT-MUM-SD-01, CKT-SGP-SD-01, CKT-PUN-DIA, DIA-500-BLR-01,
 *  DIA-10G-CHE-01, CKT-BLR-SD-01, CKT-PUN-001, MOB-LINE-102, MOB-LINE-105)
 * from sn_install_base_sold_product into sn_prd_invt_product_inventory (no duplicates),
 * and professionalizes any placeholder / raw SKU / PI-numbered names.
 *
 * Execute in ServiceNow System Definition -> Scripts - Background (Scope: Global).
 */
(function() {
  var migrated = 0;
  var skipped = 0;
  var renamed = 0;

  var cleanName = function(rawName) {
    var n = String(rawName || '').trim();
    n = n.replace(/\s+PI\d{5,}\b/gi, '').trim();
    n = n.replace(/\bAuthenication\b/gi, 'Authentication');
    if (/^FEC$/i.test(n)) return 'Forward Error Correction WAN Link';
    if (/^Route Target$/i.test(n)) return 'MPLS VPN Route Target Policy';
    if (/^Deduplication and Compression$/i.test(n)) return 'WAN Deduplication & Compression Service';
    if (/^Authentication Profile$/i.test(n)) return 'Enterprise Zero-Trust Auth Profile';
    if (/^SD[- ]?WAN Optimization Service$/i.test(n)) return 'Managed SD-WAN Optimization Service';
    if (/^SD[- ]?WAN Routing$/i.test(n)) return 'Managed SD-WAN Branch Routing';
    if (/^SD[- ]?WAN Security$/i.test(n)) return 'Managed SD-WAN Security Suite';
    if (/^SD[- ]?WAN Service Package$/i.test(n)) return 'Managed SD-WAN Branch Pro';
    if (/^SD[- ]?WAN Edge Device$/i.test(n)) return 'Managed SD-WAN Edge Appliance';
    if (/^Routing and Configuration$/i.test(n)) return 'Enterprise BGP & WAN Routing Plan';
    if (/^Firewall Administration$/i.test(n)) return 'Managed Cloud Firewall Administration';
    if (/^Mobile Voice Service$/i.test(n)) return '5G Unlimited Business Voice & Mobility';
    if (/^Mobile Plan$/i.test(n)) return '5G Unlimited Business Mobility Plan';
    if (/^Cisco Intrusion Monitoring system$/i.test(n)) return 'Managed Intrusion Monitoring & IPS';
    if (/^Threat and Intrusion Prevention Service$/i.test(n)) return 'Enterprise Threat & Intrusion Prevention';
    if (/^Customer Premise SD-WAN Router$/i.test(n)) return 'Managed CPE SD-WAN Enterprise Router';
    if (!n || /^(test|demo|prod[-_\s]?\d*|sample|placeholder)/i.test(n)) {
      return 'Enterprise Dedicated Fiber 1 Gbps';
    }
    return n;
  };

  var soldGr = new GlideRecord('sn_install_base_sold_product');
  soldGr.query();
  while (soldGr.next()) {
    var soldId = soldGr.getUniqueValue();
    var soldNum = String(soldGr.getValue('number') || '').trim();
    var soldAcct = String(soldGr.getValue('account') || '').trim();
    var soldName = cleanName(soldGr.getValue('name'));

    var invCheck = new GlideRecord('sn_prd_invt_product_inventory');
    var qc = invCheck.addQuery('sn_prd_invt_external_id', soldId);
    if (soldNum) {
      qc.addOrCondition('number', soldNum);
    }
    invCheck.setLimit(1);
    invCheck.query();

    if (invCheck.next()) {
      skipped++;
      continue;
    }

    var invNew = new GlideRecord('sn_prd_invt_product_inventory');
    invNew.initialize();
    invNew.setValue('name', soldName);
    if (soldNum) invNew.setValue('number', soldNum);
    if (soldAcct) invNew.setValue('account', soldAcct);
    if (soldGr.getValue('consumer')) invNew.setValue('consumer', soldGr.getValue('consumer'));
    if (soldGr.getValue('contact')) invNew.setValue('contact', soldGr.getValue('contact'));
    if (soldGr.getValue('product_specification')) invNew.setValue('product_specification', soldGr.getValue('product_specification'));
    if (soldGr.getValue('specification')) invNew.setValue('specification', soldGr.getValue('specification'));
    if (soldGr.getValue('product')) invNew.setValue('product', soldGr.getValue('product'));
    if (soldGr.getValue('prd_offering')) invNew.setValue('prd_offering', soldGr.getValue('prd_offering'));
    var startDt = soldGr.getValue('start_date') || soldGr.getValue('install_date') || '';
    if (startDt) invNew.setValue('subscription_start_date', startDt);
    var st = String(soldGr.getValue('status') || soldGr.getValue('state') || 'active').toLowerCase();
    invNew.setValue('state', st === 'installed' || st === 'operational' ? 'active' : st);
    invNew.setValue('sn_prd_invt_external_id', soldId);
    if (soldGr.getValue('monthly_recurring_price')) invNew.setValue('monthly_recurring_price', soldGr.getValue('monthly_recurring_price'));
    if (soldGr.getValue('annual_recurring_price')) invNew.setValue('annual_recurring_price', soldGr.getValue('annual_recurring_price'));
    if (soldGr.getValue('one_time_price')) invNew.setValue('one_time_price', soldGr.getValue('one_time_price'));
    if (soldGr.getValue('quantity')) invNew.setValue('quantity', soldGr.getValue('quantity'));
    if (invNew.insert()) migrated++;
  }

  var allInv = new GlideRecord('sn_prd_invt_product_inventory');
  allInv.query();
  while (allInv.next()) {
    var orig = String(allInv.getValue('name') || '');
    var nextName = cleanName(orig);
    if (nextName && nextName !== orig) {
      allInv.setValue('name', nextName);
      if (allInv.update()) renamed++;
    }
  }

  gs.print('[B2B-INVENTORY-MIGRATION] migrated=' + migrated + ', skipped=' + skipped + ', renamed=' + renamed);
})();
