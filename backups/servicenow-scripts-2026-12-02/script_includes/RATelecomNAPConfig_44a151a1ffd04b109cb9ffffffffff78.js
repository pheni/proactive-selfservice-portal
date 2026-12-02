var RATelecomNAPConfig = Class.create();
RATelecomNAPConfig.prototype = {
    initialize: function() {},

    /**
     * 	When true, creates a new conversation.
     * @return {boolean}
     */
    forceNewConversation: function() {
        return false;
    },

    /**
     * 	When true, Agent can interact with the human agent in the panel.
     * @return {boolean}
     */
    canInteractWithUser: function() {
        return true;
    },

    /**
     * Retrieves window config overrides property object for the NAP.
     * @return {Object}
     */
    getWindowConfigOverrides: function() {
        return {
            startingState: 'floating',
            reopenAsFloatingWindow: true
        };
    },

    type: 'RATelecomNAPConfig'
};
