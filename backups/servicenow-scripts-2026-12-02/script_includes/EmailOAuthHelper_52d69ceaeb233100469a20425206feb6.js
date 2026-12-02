var EmailOAuthHelper = Class.create();

EmailOAuthHelper.prototype = {
    initialize: function() {},

    needsUserAuthorizationSoon: function(grAccount, withinDays) {
        if (!grAccount)
            return false;
        if (grAccount.getValue("authentication") != "oauth2")
            return false;
        if (!grAccount.getValue("oauth_profile"))
            return false;

        var token = this.getToken(grAccount.getUniqueValue(), grAccount.getValue("oauth_profile"));
        if (token) {
            var thirtyDaysInSecs = withinDays * 86400;
            if (token.getRefreshToken() && !this.isExpired(token.getRefreshTokenExpiresIn(), thirtyDaysInSecs))
                return false;
        }
        return true;
    },

    isExpired: function(expiresIn, withinSeconds) {
        if (expiresIn > withinSeconds)
            return false;
        return true;
    },

    getToken: function(requestorId, oauthProfileId) {
        if (!requestorId || !oauthProfileId)
            return null;
        var client = new sn_auth.GlideOAuthClient();
        return client.getToken(requestorId, oauthProfileId);
    },

    refreshAccessToken: function(requestorId, oauthProfileId, token) {
        if (!(token && requestorId && oauthProfileId))
            return;

        var tokenRequest = new sn_auth.GlideOAuthClientRequest();
        tokenRequest.setGrantType("refresh_token");
        tokenRequest.setRefreshToken(token.getRefreshToken());
        tokenRequest.setParameter('oauth_requestor_context', 'email');
        tokenRequest.setParameter('oauth_requestor', requestorId);
        tokenRequest.setParameter('oauth_provider_profile', oauthProfileId);

        var oAuthClient = new sn_auth.GlideOAuthClient();
        var tokenResponse = oAuthClient.requestTokenByRequest(null, tokenRequest);
        var error = tokenResponse.getErrorMessage();
        if (error)
            gs.warn("Error:" + tokenResponse.getErrorMessage());
    },

    invokeClientCredentials: function(requestor, oauth_provider_profile) {
        var requestor_context = "email";
        var tokenRequest = new sn_auth.GlideOAuthClientRequest();

        tokenRequest.setParameter('oauth_requestor_context', requestor_context);
        tokenRequest.setParameter('oauth_requestor', requestor);
        tokenRequest.setParameter('oauth_provider_profile', oauth_provider_profile);

        var oAuthClient = new sn_auth.GlideOAuthClient();
        var tokenResponse = oAuthClient.requestTokenByRequest(null, tokenRequest);

        var errorMsg = tokenResponse.getErrorMessage();

        if (errorMsg) {
            gs.log('OAuth authentication failed for ' + requestor );
        }
    },

    checkAndRefreshAccessToken: function(grEmailAccount) {
        if (grEmailAccount.getValue("authentication") != "oauth2")
            return false;

        var accountMsg = grEmailAccount.getValue("name");
        var type = grEmailAccount.getValue("type");
        if (!accountMsg)
            accountMsg = grEmailAccount.getUniqueValue();
        accountMsg = "Account=\"" + accountMsg + "\"";
        var oauth_profile = grEmailAccount.getValue('oauth_profile');
        var token = this.getToken(grEmailAccount.getUniqueValue(), oauth_profile);
        if (!token) {
            gs.error("Access token is not fetched for email_account=" + grEmailAccount.getUniqueValue());
            return;
        }
        var accessToken = token.getAccessToken();
        if (accessToken) {
            if (!this.isExpired(token.getExpiresIn(), this.getThresholdTimeToRefreshAccessToken()))
                return;
        }

        if (type == 'graph-receive' || type == 'graph-send') {
            this.invokeClientCredentials(grEmailAccount.getUniqueValue(), oauth_profile);
            return;
        }
        
        var oauthEntityGr = new GlideRecord("oauth_entity_profile");
        if (oauthEntityGr.get(oauth_profile) && oauthEntityGr.getValue('grant_type') == 'client_credentials') {
            this.invokeClientCredentials(grEmailAccount.getUniqueValue(), oauth_profile);
            return;
        }

        if (!token.getRefreshToken()) {
            gs.error("No OAuth refresh token for active email account. Manual reauthorization required. " + accountMsg);
            return;
        }

        if (this.isExpired(token.getRefreshTokenExpiresIn(), 0)) {
            gs.error("OAuth refresh token for active email account is expired. Manual reauthorization required. " + accountMsg);
            return;
        }

        gs.info("Refreshing oauth access token for email. " + accountMsg);
        this.refreshAccessToken(grEmailAccount.getUniqueValue(), grEmailAccount.getValue('oauth_profile'), token);
    },
	getThresholdTimeToRefreshAccessToken: function() {
		var defaultTimeInSeconds = 300;
		var attemptTimeBeforeExpiry = parseInt(gs.getProperty("glide.mail.oauth2.access_token.refresh_before_expiry", "" + defaultTimeInSeconds), 10);
		attemptTimeBeforeExpiry = isNaN(attemptTimeBeforeExpiry) ? defaultTimeInSeconds : attemptTimeBeforeExpiry;
		return attemptTimeBeforeExpiry;
	},
    type: 'EmailOAuthHelper'
};
