(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    try {
        var userName = (request.queryParams && request.queryParams.user_name) ? String(request.queryParams.user_name).trim() : (gs.getUserName() !== 'guest' ? gs.getUserName() : '');
        var accountId = '';

        if (userName) {
            var userGr = new GlideRecord('sys_user');
            userGr.addQuery('user_name', userName);
            userGr.addOrCondition('email', userName);
            userGr.setLimit(1);
            userGr.query();
            if (userGr.next()) {
                if (userGr.company) accountId = userGr.getValue('company');
                else {
                    var cGr = new GlideRecord('customer_contact');
                    if (cGr.get(userGr.getUniqueValue()) && cGr.account) {
                        accountId = cGr.getValue('account');
                    }
                }
            }
        }

        // Only return invoices if user belongs to Tata B2B Enterprise Services
        if (!accountId || accountId !== '66c0d2e02bc4935016f8f0aef291bf09') {
            response.setStatus(200);
            response.setContentType('application/json');
            response.setBody({ result: [] });
            return;
        }

        var invoices = [
            {
                sys_id: "inv-2026-0456",
                invoice_number: "INV-2026-0456",
                billing_period: "September 2026",
                issue_date: "01 Oct 2026",
                due_date: "31 Oct 2026",
                total_amount_usd: 94300,
                status: "Pending",
                variance_pct: 12.0,
                variance_direction: "up",
                variance_driver: "International roaming data overage at Singapore APAC Hub",
                ai_explanation: "Invoice exceeds baseline $84,200 MRC by 12% (+$10,100). Detailed CDR analysis indicates 420 GB unbudgeted cellular roaming data during APAC Tech Summit (18-22 Sept).",
                line_items: [
                    { id: "li-1", service_name: "10G Dark Fiber Interconnect", site_name: "Mumbai Global HQ", charge_type: "MRC", amount_usd: 34000 },
                    { id: "li-2", service_name: "1 Gbps Dedicated MPLS Trunk", site_name: "Pune Technical Center", charge_type: "MRC", amount_usd: 18500 },
                    { id: "li-3", service_name: "Managed SD-WAN Network (Dual Hub)", site_name: "Chennai Automotive Plant", charge_type: "MRC", amount_usd: 16200 },
                    { id: "li-4", service_name: "Azure ExpressRoute 10G", site_name: "Bangalore R&D Campus", charge_type: "MRC", amount_usd: 15500 },
                    { id: "li-5", service_name: "APAC Regional Gateway DIA & Roaming", site_name: "Singapore Regional Hub", charge_type: "Usage Overages", amount_usd: 10100 }
                ]
            },
            {
                sys_id: "inv-2026-0391",
                invoice_number: "INV-2026-0391",
                billing_period: "August 2026",
                issue_date: "01 Sep 2026",
                due_date: "30 Sep 2026",
                total_amount_usd: 84200,
                status: "Paid",
                variance_pct: 0.0,
                variance_direction: "flat",
                line_items: [
                    { id: "li-6", service_name: "Core Telecom Portfolio MRC", site_name: "All Corporate Sites", charge_type: "MRC", amount_usd: 84200 }
                ]
            },
            {
                sys_id: "inv-2026-0312",
                invoice_number: "INV-2026-0312",
                billing_period: "July 2026",
                issue_date: "01 Aug 2026",
                due_date: "31 Aug 2026",
                total_amount_usd: 79990,
                status: "Paid",
                variance_pct: 5.0,
                variance_direction: "down",
                variance_driver: "SLA breach credit applied (-$4,210)",
                ai_explanation: "Automatic 5% service credit applied following June scheduled maintenance overrun on primary transit link.",
                line_items: [
                    { id: "li-7", service_name: "Core Telecom Portfolio MRC", site_name: "All Corporate Sites", charge_type: "MRC", amount_usd: 84200 },
                    { id: "li-8", service_name: "SLA Availability Credit", site_name: "Pune Technical Center", charge_type: "SLA Credit", amount_usd: -4210 }
                ]
            }
        ];

        response.setStatus(200);
        response.setContentType('application/json');
        response.setBody({ result: invoices });
    } catch (e) {
        response.setStatus(500);
        response.setBody({ error: String(e.message || e) });
    }
})(request, response);
