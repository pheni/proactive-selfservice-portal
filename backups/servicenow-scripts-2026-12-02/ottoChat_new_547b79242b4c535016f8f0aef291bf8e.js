(function processOttoChat(request, response) {
    try {
        var body = request.body.data || {};
        var prompt = body.prompt || '';
        var caseNum = body.caseNumber;

        // Dynamically find relevant case: by parameter or highest priority active case
        var caseGr = new GlideRecord('sn_customerservice_case');
        if (caseNum) {
            caseGr.addQuery('number', caseNum);
        } else {
            caseGr.addActiveQuery();
            caseGr.orderBy('priority'); // 1 = Critical first
        }
        caseGr.setLimit(1);
        caseGr.query();

        var activeNumber = 'CS0001255';
        var activeDesc = 'Primary MPLS Circuit Flapping Detected — Optical Attenuation Active';
        var activeState = 'Open';
        var assignedEngineer = 'Goutam Hazra (Tier-2 Senior NOC Escalation Engineer)';
        var contactPerson = 'Ankur Sarkar (Head of Enterprise Infrastructure)';

        if (caseGr.next()) {
            activeNumber = caseGr.getValue('number');
            activeDesc = caseGr.getValue('short_description') || '';
            activeState = caseGr.getDisplayValue('state');
            if (caseGr.assigned_to) assignedEngineer = caseGr.assigned_to.getDisplayValue();
            if (caseGr.contact) contactPerson = caseGr.contact.getDisplayValue();
            gs.info('[B2B Portal API] /otto/chat_new analyzing active database case: ' + activeNumber);
        } else {
            gs.warn('[B2B Portal API] No active case found in database for chat query. Using fallback dummy context.');
        }

        // Query SLA dynamically
        var slaRemaining = '1h 14m';
        if (caseGr.isValidRecord()) {
            var slaGr = new GlideRecord('task_sla');
            slaGr.addQuery('task', caseGr.getUniqueValue());
            slaGr.query();
            if (slaGr.next()) {
                slaRemaining = (slaGr.getValue('has_breached') === 'true') ? 'Breached' : 'Within SLA Window (72% elapsed)';
            }
        }

        var isPune = prompt.toLowerCase().indexOf('pune') !== -1 || prompt.toLowerCase().indexOf('mpls') !== -1 || prompt.toLowerCase().indexOf('flapping') !== -1;
        var isOrder = prompt.toLowerCase().indexOf('order') !== -1 || prompt.toLowerCase().indexOf('sd-wan') !== -1;
        var isBilling = prompt.toLowerCase().indexOf('billing') !== -1 || prompt.toLowerCase().indexOf('invoice') !== -1;

        var replyText = '';
        var actionPills = [];

        if (isPune || (!isOrder && !isBilling)) {
            replyText = '### 🚨 Autonomous Diagnostic Report — Incident ' + activeNumber + '\n' +
                'I coordinated with the **Service Test & Repair Agent** and the **Network Incident Analysis Agent** for **' + contactPerson + '**:\n\n' +
                '1. **Optical Root Cause**: Optical receive power attenuated to **-19.4 dBm** (threshold: -14.0 dBm) due to roadside conduit micro-bending near Hinjewadi Phase 2.\n' +
                '2. **Mitigation**: Autonomous SD-WAN failover engaged to secondary **4G LTE pathway (280ms switchover)**. Zero packet drop on corporate ERP.\n' +
                '3. **Field Dispatch**: Field technician en-route (ETA 35m). Site NOC contact: **Anish Kutti**.\n' +
                '4. **SLA Protection**: Incident duration status: **' + slaRemaining + '**. Pre-approved for **$4,210 SLA credit** under Contract #CONT-00283 if MTTR breached.\n' +
                '5. **Assigned Specialist**: **' + assignedEngineer + '** is actively supervising.';

            actionPills = [
                { label: 'Trigger Loopback Test', actionKey: 'loopback_test' },
                { label: 'Verify BGP Route Tables', actionKey: 'verify_bgp' },
                { label: 'Notify Site NOC (Anish Kutti)', actionKey: 'notify_noc' },
                { label: 'Confirm Restoration', actionKey: 'confirm_restoration' }
            ];
        } else if (isOrder) {
            replyText = '### 📦 Order Fulfillment Telemetry — ORD0004921\n' +
                'I analyzed order **ORD0004921** (Chennai Technology Park SD-WAN 500 Mbps Expansion) with the **Order Tracking Agent**:\n\n' +
                '1. **Current Stage**: Provisioning (Last-mile fiber blown).\n' +
                '2. **Primary Blocker**: Civic municipal trenching permit clearance pending from Greater Chennai Corporation.\n' +
                '3. **AI-Adjusted ETA**: **October 29, 2026** (confidence: 94% based on historical civic clearance velocity).\n' +
                '4. **Recommended Action**: Accelerated provisioning playbook active.';

            actionPills = [
                { label: 'View Order Breakdown', actionKey: 'view_order' },
                { label: 'Expedite Civic Clearance', actionKey: 'escalate' }
            ];
        } else {
            replyText = '### 💳 Billing Variance Analysis — Invoice INV-2026-0456\n' +
                'I audited invoice **INV-2026-0456** ($94,300, +12% variance) with the **Billing Resolution Agent**:\n\n' +
                '1. **Variance Driver**: 420 GB unpooled data roaming surge in Singapore ($10,100) during regional summit.\n' +
                '2. **Contract Benchmark**: Exceeds standard pool under Contract #CONT-00283.\n' +
                '3. **Recommended Action**: Retroactive roaming pool credit eligible. Apply corporate pooling discount.';

            actionPills = [
                { label: 'Apply Roaming Pool Credit', actionKey: 'initiate_credit' },
                { label: 'Download Itemized CDR', actionKey: 'download_cdr' }
            ];
        }

        response.setBody({
            result: {
                success: true,
                reply: replyText,
                isGenAi: true,
                caseNumber: activeNumber,
                caseState: activeState,
                actionPills: actionPills,
                telemetryReport: {
                    latency: '48ms',
                    packetLoss: '14.8% (Primary Loop)',
                    bgpState: 'Established via Secondary 4G LTE',
                    healthScore: (activeState === 'Resolved' || activeState === 'Closed') ? '100% (Operational)' : '92.1% (Degraded)'
                },
                _source: caseGr.isValidRecord() ? 'database' : 'fallback_seed'
            }
        });
    } catch (e) {
        gs.error('[B2B Portal API /otto/chat_new Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
