var B2BAuthHelper = Class.create();
B2BAuthHelper.prototype = {
    initialize: function() {},
    type: 'B2BAuthHelper'
};

B2BAuthHelper.authenticate = function(username, password) {
    if (!username || !password) return false;
    return GlideUser.authenticate(username, password);
};
