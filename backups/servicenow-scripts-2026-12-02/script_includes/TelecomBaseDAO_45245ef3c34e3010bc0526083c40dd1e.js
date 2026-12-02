// All the ServiceDAO Should extend TelecomBaseDAO
var TelecomBaseDAO = Class.create();

TelecomBaseDAO.prototype = Object.extendsObject(sn_tmt_core.BaseDAO, {
    initialize: function(obj, serviceTableName, isSecure) {
        if (gs.nil(serviceTableName))
            serviceTableName = Constants.ORDER_TASK;
        sn_tmt_core.BaseDAO.prototype.initialize.call(this, obj, serviceTableName, isSecure);
    },

    isActive: function() {
        if (this.getValue('active') == 0 || this.getValue('active') == false)
            return false;
        return true;
    },

    isAssignedTo: function(userSysId) {
        if (this.getValue('assigned_to') == userSysId)
            return true;
        return false;
    },

    postComments: function(comments) {
        var gr = this.getGlideRecord();
        gr.comments = comments;
        return this.update();
    },

    postWorkNotes: function(workNotes) {
        var gr = this.getGlideRecord();
        gr.work_notes = workNotes;
        return this.update();
    },

    postCommentsAndWorkNotes: function(commentsAndWorkNotes) {
        var gr = this.getGlideRecord();
        gr.comments_and_work_notes = commentsAndWorkNotes;
        return this.update();
    },

    updateResult: function(result) {
        var gr = this.getGlideRecord();
        gr.result = result;
        return this.update();
    },

    isValidField: function(fieldName){
		var gr = this.getGlideRecord();
		return gr.isValidField(fieldName);
	},


    type: 'TelecomBaseDAO'
});
