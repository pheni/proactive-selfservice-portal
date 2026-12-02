// All the ServiceActionUtil Should extend TelecomBaseActionUtilOOB
var TelecomBaseActionUtilOOB = Class.create();

TelecomBaseActionUtilOOB.prototype = {
    initialize: function(telecomBase /*Any Telecom Service*/ ) {
		this.telecomBase = telecomBase;
	},
	
	save: function() {
		return this.telecomBase.save();
	},
	
	update: function() {
		return this.telecomBase.update();
	},
	
	saveOrUpdate: function() {
		return this.telecomBase.saveOrUpdate();
	},
	
    type: 'TelecomBaseActionUtilOOB'
};
