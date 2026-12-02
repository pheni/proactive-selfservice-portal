(function processConfirmRestoration(request, response) {
    try {
        var body = request.body.data || {};
        var caseNum = body.case_number;
        var notes = body.resolution_notes || 'Customer confirmed service restoration via Self-Service Portal.';

        if (!caseNum) {
            response.setStatus(400);
            response.setBody({ error: 'Missing required field: case_number' });
            return;
        }

        var caseGr = new GlideRecord('sn_customerservice_case');
        caseGr.addQuery('number', caseNum);
        caseGr.query();
        if (caseGr.next()) {
            var contactDisplay = caseGr.contact ? caseGr.contact.getDisplayValue() : (gs.getUserDisplayName() || 'Customer Contact');
            var engineerDisplay = caseGr.assigned_to ? caseGr.assigned_to.getDisplayValue() : (caseGr.assignment_group ? caseGr.assignment_group.getDisplayValue() : 'Duty Lead NOC Desk');

            caseGr.setValue('state', '6'); // 6 = Resolved
            caseGr.comments = notes;
            caseGr.work_notes = '[Portal Restoration Confirmation] ' + notes + '\nCustomer Contact: ' + contactDisplay + '\nAssigned Queue/Engineer: ' + engineerDisplay;
            caseGr.update();

            response.setBody({
                result: {
                    success: true,
                    case_number: caseNum,
                    status: 'Resolved',
                    message: 'Case ' + caseNum + ' has been marked as Resolved in ServiceNow.',
                    _source: 'database'
                }
            });
        } else {
            response.setStatus(404);
            response.setBody({
                result: {
                    success: false,
                    case_number: caseNum,
                    message: 'Case ' + caseNum + ' was not found in ServiceNow.'
                }
            });
        }
    } catch (e) {
        gs.error('[B2B Portal API /confirm_restoration Error] ' + e.message);
        response.setStatus(500);
        response.setBody({ error: e.message });
    }
})(request, response);
