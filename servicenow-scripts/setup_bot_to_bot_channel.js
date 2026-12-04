/**
 * ============================================================================
 * ServiceNow Background Script: Fix Synchronous Bot-to-Bot CCCIF Chain
 * File: servicenow-scripts/setup_bot_to_bot_channel.js
 * Instance: https://tataamericaintlcorpdemo3.service-now.com
 *
 * Actions:
 *   1. Audit/Fix "B2B Telecom Sync Bot Channel" (sys_cs_channel, synchronous=true)
 *   2. Audit/Fix "B2B Telecom Sync Bot Provider" (sys_cs_provider) & mirror OOB transformers
 *   3. Audit/Fix "B2B Telecom Sync Provider App" (sys_cs_provider_application)
 *      with inbound_id = "b2b_telecom_sync_portal" & configure message_auth
 *   4. Fallback: If USE_OOB_PROVIDER_FALLBACK = true (or custom channel insert fails),
 *      bind inbound_id = "b2b_telecom_sync_portal" under OOB "VA Bot to Bot Provider"
 *   5. Whitelist channel on target active Telecom/CSM sys_cs_topic & sys_cs_topic_channel
 * ============================================================================
 */
(function fixB2BBotToBotChannel() {
    var TARGET_CHANNEL_NAME  = 'B2B Telecom Sync Bot Channel';
    var TARGET_PROVIDER_NAME = 'B2B Telecom Sync Bot Provider';
    var TARGET_APP_NAME      = 'B2B Telecom Sync Provider App';
    var TARGET_INBOUND_ID    = 'b2b_telecom_sync_portal';

    // Verified live sys_ids on tataamericaintlcorpdemo3
    var VA_API_SCOPE_SYS_ID     = '62c44c6353311010ad77ddeeff7b120c'; // sn_va_as_service
    var OOB_B2B_PROVIDER_SYS_ID = 'd6eadc7a53301010ad77ddeeff7b124a'; // VA Bot to Bot Provider
    var OOB_B2B_APP_SYS_ID      = '37bb58ba53301010ad77ddeeff7b1256'; // VA Bot to Bot Provider Application

    // Set true ONLY if /api/sn_va_as_service/bot/integration rejects the custom channel
    // due to sn_va_as_service scope enforcement (uses ServiceNow-supported OOB provider fallback).
    var USE_OOB_PROVIDER_FALLBACK = false;

    gs.info('[B2B-BotSetup] Starting CCCIF audit & remediation...');

    // ------------------------------------------------------------------------
    // 1. sys_cs_channel ("B2B Telecom Sync Bot Channel", synchronous = true)
    // ------------------------------------------------------------------------
    var channelSysId = '';
    if (!USE_OOB_PROVIDER_FALLBACK) {
        var chGr = new GlideRecord('sys_cs_channel');
        chGr.addQuery('name', TARGET_CHANNEL_NAME);
        chGr.setLimit(1);
        chGr.query();

        if (chGr.next()) {
            channelSysId = chGr.getUniqueValue();
            chGr.setValue('synchronous', true);
            if (chGr.isValidField('active')) chGr.setValue('active', true);
            if (chGr.isValidField('type')) chGr.setValue('type', 'chat');
            if (chGr.isValidField('sys_scope') && chGr.getValue('sys_scope') !== VA_API_SCOPE_SYS_ID) {
                chGr.setValue('sys_scope', VA_API_SCOPE_SYS_ID);
            }
            if (!chGr.update()) {
                gs.warn('[B2B-BotSetup] Channel scope update blocked by platform ACL; keeping existing channel ' + channelSysId);
            } else {
                gs.info('[B2B-BotSetup] Updated channel ' + channelSysId + ' (synchronous=true, scope=sn_va_as_service)');
            }
        } else {
            chGr.initialize();
            chGr.setValue('name', TARGET_CHANNEL_NAME);
            chGr.setValue('synchronous', true);
            if (chGr.isValidField('active')) chGr.setValue('active', true);
            if (chGr.isValidField('type')) chGr.setValue('type', 'chat');
            if (chGr.isValidField('sys_scope')) chGr.setValue('sys_scope', VA_API_SCOPE_SYS_ID);
            channelSysId = chGr.insert();
            if (!channelSysId) {
                gs.warn('[B2B-BotSetup] Insert on sys_cs_channel blocked by sn_va_as_service scope. Switching to OOB VA Bot to Bot Provider fallback.');
                USE_OOB_PROVIDER_FALLBACK = true;
            } else {
                gs.info('[B2B-BotSetup] Created channel: ' + channelSysId);
            }
        }
    }

    // ------------------------------------------------------------------------
    // 2. sys_cs_provider (Custom or OOB "VA Bot to Bot Provider" Fallback)
    // ------------------------------------------------------------------------
    var providerSysId = '';
    if (USE_OOB_PROVIDER_FALLBACK) {
        providerSysId = OOB_B2B_PROVIDER_SYS_ID;
        var oobProv = new GlideRecord('sys_cs_provider');
        if (oobProv.get(providerSysId)) {
            channelSysId = oobProv.getValue('channel');
            gs.info('[B2B-BotSetup] FALLBACK ACTIVE: Using OOB VA Bot to Bot Provider (' + providerSysId + '), channel=' + channelSysId);
        }
    } else {
        var provGr = new GlideRecord('sys_cs_provider');
        provGr.addQuery('name', TARGET_PROVIDER_NAME);
        provGr.setLimit(1);
        provGr.query();
        if (provGr.next()) {
            providerSysId = provGr.getUniqueValue();
            provGr.setValue('channel', channelSysId);
            if (provGr.isValidField('active')) provGr.setValue('active', true);
            provGr.update();
        } else {
            provGr.initialize();
            provGr.setValue('name', TARGET_PROVIDER_NAME);
            provGr.setValue('channel', channelSysId);
            if (provGr.isValidField('active')) provGr.setValue('active', true);
            providerSysId = provGr.insert();
        }

        // Mirror OOB VA Bot to Bot Provider transformer/adapter bindings onto custom provider
        var srcProv = new GlideRecord('sys_cs_provider');
        var dstProv = new GlideRecord('sys_cs_provider');
        if (srcProv.get(OOB_B2B_PROVIDER_SYS_ID) && dstProv.get(providerSysId)) {
            var fieldsToMirror = ['inbound_transformer', 'outbound_transformer', 'trust_boundary', 'scripted_rest_api'];
            var dirty = false;
            for (var f = 0; f < fieldsToMirror.length; f++) {
                var fld = fieldsToMirror[f];
                if (dstProv.isValidField(fld) && srcProv.isValidField(fld) && !dstProv.getValue(fld) && srcProv.getValue(fld)) {
                    dstProv.setValue(fld, srcProv.getValue(fld));
                    dirty = true;
                }
            }
            if (dirty) {
                dstProv.update();
                gs.info('[B2B-BotSetup] Mirrored OOB transformer fields onto provider ' + providerSysId);
            }
        }
    }

    // ------------------------------------------------------------------------
    // 3. sys_cs_provider_application (inbound_id = "b2b_telecom_sync_portal") + message_auth
    // ------------------------------------------------------------------------
    var oobMessageAuth = '';
    var oobAppGr = new GlideRecord('sys_cs_provider_application');
    if (oobAppGr.get(OOB_B2B_APP_SYS_ID) && oobAppGr.isValidField('message_auth')) {
        oobMessageAuth = oobAppGr.getValue('message_auth') || '';
    }

    var appGr = new GlideRecord('sys_cs_provider_application');
    appGr.addQuery('inbound_id', TARGET_INBOUND_ID);
    appGr.setLimit(1);
    appGr.query();
    if (!appGr.next()) {
        appGr.initialize();
        appGr.addQuery('name', TARGET_APP_NAME);
        appGr.setLimit(1);
        appGr.query();
    }

    var appSysId = '';
    if (appGr.isValidRecord()) {
        appSysId = appGr.getUniqueValue();
        appGr.setValue('inbound_id', TARGET_INBOUND_ID);
        appGr.setValue('provider', providerSysId);
        if (appGr.isValidField('message_auth') && oobMessageAuth) {
            appGr.setValue('message_auth', oobMessageAuth);
        }
        if (appGr.isValidField('active')) appGr.setValue('active', true);
        appGr.update();
        gs.info('[B2B-BotSetup] Updated provider app ' + appSysId + ' -> inbound_id=' + TARGET_INBOUND_ID);
    } else {
        appGr.initialize();
        appGr.setValue('name', TARGET_APP_NAME);
        appGr.setValue('provider', providerSysId);
        appGr.setValue('inbound_id', TARGET_INBOUND_ID);
        if (appGr.isValidField('message_auth') && oobMessageAuth) {
            appGr.setValue('message_auth', oobMessageAuth);
        }
        if (appGr.isValidField('active')) appGr.setValue('active', true);
        appSysId = appGr.insert();
        gs.info('[B2B-BotSetup] Created provider app ' + appSysId + ' -> inbound_id=' + TARGET_INBOUND_ID);
    }

    // ------------------------------------------------------------------------
    // 4. Whitelist Channel on Target Active sys_cs_topic & sys_cs_topic_channel
    // ------------------------------------------------------------------------
    if (channelSysId) {
        var keywords = ['telecom', 'selfcare', 'case', 'outage', 'order', 'service', 'live agent', 'greeting', 'fallback', 'survey'];
        var topicGr = new GlideRecord('sys_cs_topic');
        topicGr.addQuery('active', true);
        topicGr.query();
        var mappedCount = 0;

        while (topicGr.next()) {
            var tName = String(topicGr.getValue('name') || '');
            var lowerName = tName.toLowerCase();
            var isTarget = false;
            for (var k = 0; k < keywords.length; k++) {
                if (lowerName.indexOf(keywords[k]) !== -1) { isTarget = true; break; }
            }
            if (!isTarget) continue;

            if (topicGr.isValidField('channels')) {
                var chList = String(topicGr.getValue('channels') || '');
                if (chList && chList.indexOf(channelSysId) === -1) {
                    topicGr.setValue('channels', chList + ',' + channelSysId);
                    topicGr.update();
                    mappedCount++;
                }
            }

            var m2m = new GlideRecord('sys_cs_topic_channel');
            if (m2m.isValid()) {
                m2m.addQuery('topic', topicGr.getUniqueValue());
                m2m.addQuery('channel', channelSysId);
                m2m.setLimit(1);
                m2m.query();
                if (!m2m.next()) {
                    m2m.initialize();
                    m2m.setValue('topic', topicGr.getUniqueValue());
                    m2m.setValue('channel', channelSysId);
                    m2m.insert();
                    mappedCount++;
                }
            }
        }
        gs.info('[B2B-BotSetup] Topic channel whitelisting complete. Records updated/added: ' + mappedCount);
    }

    gs.info('[B2B-BotSetup] COMPLETE => channel=' + channelSysId + ' | provider=' + providerSysId + ' | app=' + appSysId + ' | appInboundId=' + TARGET_INBOUND_ID);
})();
