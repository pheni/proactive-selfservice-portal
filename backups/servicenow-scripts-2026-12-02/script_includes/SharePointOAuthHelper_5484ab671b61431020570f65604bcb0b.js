var SharePointOAuthHelper = Class.create();
SharePointOAuthHelper.prototype = {
    initialize: function() {},

    getAccessToken: function() {
        var oAuthClient = new sn_auth.GlideOAuthClient();
        var tokenRequest = new sn_auth.GlideOAuthClientRequest();
        tokenRequest.setGrantType('client_credentials');
        tokenRequest.setScope('https://graph.microsoft.com/.default');

        var tokenResponse = oAuthClient.requestTokenByRequest('Sharepoint Graph', tokenRequest);

        if (!tokenResponse) {
            gs.error('ERROR: No token response received');
            return null;
        }

        var errorMsg = tokenResponse.getErrorMessage();
        if (errorMsg) {
            gs.error('ERROR: ' + errorMsg);
            gs.error('Response code: ' + tokenResponse.getResponseCode());
            return null;
        }

        var token = tokenResponse.getToken();
        if (!token) {
            gs.error('ERROR: Token object is null');
            return null;
        }

        return token.getAccessToken();
    },

    type: 'SharePointOAuthHelper'
};
