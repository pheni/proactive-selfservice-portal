var AuthHelpersSNC = Class.create();
AuthHelpersSNC.JWT_PROVIDER_ID = gs.getProperty('sn_cti_core.default_jwt_provider_id','42d6c040b7b0001048e5f4dfbe11a9f7');
AuthHelpersSNC.JWT_HEADER = {"alg":"HS256","typ":"JWT"};

AuthHelpersSNC.prototype = {
    initialize: function() {
    },
	generateJWT: function(claims) {
		if(typeof claims !== 'object') {
			gs.warn("Claims must be a valid JSON object");
			throw "claims must be an object";
		}
		
		var jwtAPI = new sn_auth.GlideJWTAPI();
		var jwtToken = jwtAPI.generateJWT(sn_cti_core.AuthHelpersSNC.JWT_PROVIDER_ID, JSON.stringify(sn_cti_core.AuthHelpersSNC.JWT_HEADER), JSON.stringify(claims));
		return jwtToken;
	},
	validateJWTSignature: function(token) {
		var key = this._getJWTProviderKey();
		var base64key = gs.base64Encode(key);
 
		if(!token) {
			gs.warn("CTI: Token is required for validating token");
			throw "A token is required";
		}
		
		var parts = token.split('.');
		if (parts.length !==3) {
			gs.warn("CTI: Invalid JWT token sent for validation");
		}
				
		var tokenContent = parts[0]+"."+parts[1];
		var tokenSignature = parts[2];
		var ce = new CertificateEncryption;
		var validationSignature = ce.generateMac(base64key, "HmacSHA256", tokenContent);
		return validationSignature && this._convertToBase64UrlSignature(validationSignature)===tokenSignature;
	},
	getClaims: function(token) {
		if(!token) {
			gs.warn("CTI: Token is required for getting claims");
			throw "A token is required";
		}
		
		var parts = token.split('.');
		if (parts.length !==3) {
			gs.warn("CTI: Invalid JWT token for getting claims");
		}
		
		var tokenBody = parts[1];
		var decoded = gs.base64Decode(tokenBody);
		return JSON.parse(decoded);
	},
	hasExpired: function(token) {
		var claims = this.getClaims(token);
		var expTime = claims.exp * 1000;
		var curTime = new GlideDateTime().getNumericValue();
		
		return curTime > expTime;
	},
	_convertToBase64UrlSignature: function(signature) {
		return signature.split('=')[0].replace(/\//g, "_").replace(/\+/g, "-");
	},
	_getJWTProviderKey: function() {
		var gr = new GlideRecord('jwt_provider');
		if(!gr.get(sn_cti_core.AuthHelpersSNC.JWT_PROVIDER_ID)) {
			gs.error("CTI: JWT Provider not found with ID: "+sn_cti_core.AuthHelpersSNC.JWT_PROVIDER_ID);
			throw "JWT provider not found";
		}
		
		var keyElement = gr.jwt_keystore_alias.signing_key_password;
		return keyElement.getDecryptedValue();
	},
    type: 'AuthHelpersSNC'
};
