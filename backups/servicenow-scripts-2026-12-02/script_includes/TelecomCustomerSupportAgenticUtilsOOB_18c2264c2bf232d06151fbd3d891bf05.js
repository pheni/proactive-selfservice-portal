var TelecomCustomerSupportAgenticUtilsOOB = Class.create();
TelecomCustomerSupportAgenticUtilsOOB.prototype = {

    initialize: function() {
        this.consumerDAO = new sn_tmt_core.ConsumerDAO();
        this.SCORE_THRESHOLD = 0.72;
        this.MAX_RESULTS = 5;
        this.SEARCH_MODE = 'DEFAULT'; // KEYWORD or DEFAULT
    },

    validateConsumerForCustomerSupportVoice: function(userId) {
        if (gs.nil(userId)) {
            return {};
        }
        var encodedConsumerQuery = "user=" + userId;
        var consumerGr = this.consumerDAO.getGlideRecordsWithEncodedQuery(encodedConsumerQuery, true);
        if (!consumerGr.next()) {
            return {};
        }
        return {
            consumerDetails: {
                consumerSysId: consumerGr.getUniqueValue(),
                consumerName: consumerGr.getValue(TelecomCustomerSupportAgenticConstants.FIELD_NAME),
                contactNumber: consumerGr.getValue(TelecomCustomerSupportAgenticConstants.FIELD_MOBILE_PHONE),
                email: consumerGr.getValue(TelecomCustomerSupportAgenticConstants.FIELD_EMAIL)
            }
        };
    },

    /**
     * Performs a RAG (Retrieval-Augmented Generation) search on product inventory
     * @param {string} prodOfferingName - The product offering name to search for
     * @param {string} locationName - The location name to search for
     * @param {string} consumerSysID - The consumer sys ID to filter results
     * @return {Array} Array of matching product inventory records
     */

    productInvRagSearch: function(prodOfferingName, locationName, consumerSysID) {
        // Validate required parameters
        if (gs.nil(consumerSysID)) {
            gs.error('TelecomCustomerSupportAgenticUtilsOOB.productInvRagSearch: consumerSysID is required');
            return [];
        }
        try {
            var api = new sn_search.RAGRetrievalAPI();
            var request = this._createSearchRequest(prodOfferingName, locationName, consumerSysID);
            var response = api.retrieve(request);
            // Validate response
            if (gs.nil(response)) {
                gs.warn('TelecomCustomerSupportAgenticUtilsOOB.productInvRagSearch: No response from RAG API');
                return [];
            }

            var records = this._getRecordsFromRAGResults(response);
            return records;

        } catch (e) {
            gs.error('TelecomCustomerSupportAgenticUtilsOOB.productInvRagSearch: Error during RAG search - ' + e.message);
            return [];
        }
    },

    /**
     * Creates a RAG retrieval request with search profile and semantic configuration
     * @param {string} prodOfferingName - The product offering name
     * @param {string} locationName - The location name
     * @param {string} consumerSysID - The consumer sys ID for filtering
     * @return {sn_search.RAGRetrievalRequest} Configured RAG retrieval request
     */

    _createSearchRequest: function(prodOfferingName, locationName, consumerSysID) {
        var searchTerm = this._buildSearchTerm(prodOfferingName, locationName);
        var request = new sn_search.RAGRetrievalRequest()
            .searchProfile('sn_tmt_agentic_ai_tmt_product_inventory')
            .query(searchTerm)
            .offset(0)
            .limit(9)
            .disableSpellCheck(false)
            .locale('en')
            .debug(true)
            .sortField('.score')
            .sortAscending(true);

        request.sources([new sn_search.RAGRetrievalSource()
            .sourceTableName('sn_prd_invt_product_inventory')
            .fields(['prd_offering', 'sn_prd_invt_location'])
            .condition('consumerISNOTEMPTY^consumer=' + consumerSysID)
        ]);
        request.semanticConfiguration(new sn_search.RAGRetrievalSemanticConfiguration()
            .mode('KEYWORD')
            .documentMatchCount(3)
            .documentMatchThreshold(0.75)
            .embeddingModelId('E5FT')
            .groupBy('ALL')
            .semanticIndexNames(['title', 'body'])
            .chunkingFormat(new sn_search.RAGRetrievalChunkingFormat()
                .mode('INDEXED')
                .maxPassagesPerDoc(-1)
            ));

        return request;
    },

    /**
     * Builds a search term by combining product offering and location names
     * @param {string} prodOfferingName - The product offering name
     * @param {string} locationName - The location name
     * @return {string} Combined search term with AND operator if both values exist
     */

    _buildSearchTerm: function(prodOfferingName, locationName) {
        var offering = (prodOfferingName || '').trim();
        var location = (locationName || '').trim();
        if (offering && location) {
            return offering + ' AND ' + location;
        }

        return offering || location || '';
    },

    /**
     * Extracts and formats records from RAG search results
     * @param {Object} ragResponse - The RAG API response object
     * @return {Array} Array of formatted record objects with name, product offering, and location
     */

    _getRecordsFromRAGResults: function(ragResponse) {
        var records = [];

        // Validate response and results
        if (gs.nil(ragResponse)) {
            gs.warn('TelecomCustomerSupportAgenticUtilsOOB._getRecordsFromRAGResults: ragResponse is null or undefined');
            return records;
        }

        var results = ragResponse.getSearchResults();
        if (gs.nil(results)) {
            gs.debug('TelecomCustomerSupportAgenticUtilsOOB._getRecordsFromRAGResults: No search results found');
            return records;
        }

        results.forEach(function(result) {
            try {
                // Validate result object
                if (gs.nil(result) || gs.nil(result.getTable()) || gs.nil(result.getSysId())) {
                    gs.debug('TelecomCustomerSupportAgenticUtilsOOB._getRecordsFromRAGResults: Invalid result object');
                    return;
                }

                // Query the actual record
                var gr = new GlideRecordSecure(result.getTable());
                if (gr.get(result.getSysId())) {
                    var recordData = {};
                    recordData.name = gr.getValue("name") || '';
                    recordData.sys_id = gr.getUniqueValue();
                    // Safely get reference field values
                    var prdOfferingElement = gr.getElement('prd_offering');
                    recordData.prd_offering = prdOfferingElement && !gs.nil(prdOfferingElement) ?
                        gr.getDisplayValue('prd_offering') :
                        '';

                    var locationElement = gr.getElement('sn_prd_invt_location');
                    recordData.location = locationElement && !gs.nil(locationElement) ?
                        gr.getDisplayValue('sn_prd_invt_location') :
                        '';
                    var parent = gr.getElement('parent_sold_product');
                    recordData.parent_sold_product = parent && !gs.nil(parent) ?
                        gr.getDisplayValue('parent_sold_product') :
                        '';

                    records.push(recordData);
                }
            } catch (e) {
                gs.error('TelecomCustomerSupportAgenticUtilsOOB._getRecordsFromRAGResults: Error processing result - ' + e.message);
            }
        });
        return {
            "consumer_services": records
        };
    },

    /**
     * Callable by Voice AI. Returns hybrid object (Active Flag + Spoken Message).
     * 
     * @param {string} productInventorySysId - The sys_id of the sold product
     * @return {Object} { active: boolean, message: string }
     */
    checkContractTermination: function(productInventorySysId) {
        var isActive = this.isSoldProductWithinContractTerm(productInventorySysId);
        // The 'message' field ensures the AI speaks the correct legal/policy warning.
        if (isActive) {
            return {
                "active": true,
                "message": gs.getMessage("Your contract is still active. Canceling now may result in early termination charges.")
            };
        } else {
            return {
                "active": false,
                "message": gs.getMessage("Your contract term has ended. Early termination charges do not apply.")
            };
        }
    },

    isSoldProductWithinContractTerm: function(soldProductSysId) {
        if (gs.nil(soldProductSysId))
            return false;

        var nowGdt = new GlideDateTime();

        var m2m = new GlideRecordSecure('sn_install_base_m2m_contract_sold_product');
        m2m.addQuery('sold_product', soldProductSysId);
        m2m.addNotNullQuery('contract');
        m2m.query();

        while (m2m.next()) {
            var contractSysId = m2m.getValue('contract');
            if (gs.nil(contractSysId))
                continue;

            var contractGr = new GlideRecordSecure('ast_contract');
            if (!contractGr.get(contractSysId))
                continue;

            var startStr = contractGr.getValue('starts');
            var endStr = contractGr.getValue('ends');

            if (gs.nil(startStr) || gs.nil(endStr))
                continue;

            var startGdt = new GlideDateTime(startStr);
            var endGdt = new GlideDateTime(endStr);

            if (endGdt.before(startGdt))
                continue;

            // Inclusive: start <= now <= end
            if (!nowGdt.before(startGdt) && !nowGdt.after(endGdt))
                return true;
        }

        return false;
    },

    /**
	 * Performs a search query on a specified data source using a predefined search profile 
	 * and returns the requested fields.
	 *
	 * @param {String} query          	The search term or keywords used to filter results.
	 * @param {String} searchProfile   	AI Search Profile Name
	 * @param {String} sourceTableName 	The name of the table or dataset where the search will be executed.
	 * @param {LIST} fields          	A list of specific fields/columns to retrieve in the search results.
	 * @return                			A list of search results, where each result contains the specified fields from the source table.
	 * @example
	 * 	var SEARCH_PROFILE = 'quick_action_kb_search_profile';
		var FIELDS = ["number", "short_description", "sys_id"];
		var results = new TSMAISearchUtil().searchAIS('Broadband not working', SEARCH_PROFILE, 'kb_knowledge', FIELDS);
		results.forEach(function(eachRecord) {
			var columns = eachRecord.getColumns();
			var keys = Object.keys(columns);
			keys.forEach(function(key) {
				gs.info(key + '=' + columns[key]);
			});
		});
 	*/
    searchAIS: function(query, searchProfile, sourceTableName, fields) {

        var api = new sn_search.RAGRetrievalAPI();
        var request = new sn_search.RAGRetrievalRequest()
            .searchProfile(searchProfile) // use the existing global search profile
            .query(query) // query for password criteria
            .offset(0) // start from the begining
            .limit(5) // limit to 5 results
            .disableSpellCheck(false); // allow spell correction

        request.sources([new sn_search.RAGRetrievalSource().sourceTableName(sourceTableName).fields(fields)]);
        request.semanticConfiguration(new sn_search.RAGRetrievalSemanticConfiguration()
            .mode(this.SEARCH_MODE) // do a hybrid of semantic and keyword search
            .documentMatchThreshold(this.SCORE_THRESHOLD) // only show semantic results with at least 0.72 semantic match score
            .embeddingModelId('E5FT') // query the E5FT embedding model
            .semanticIndexNames(['body']) // query over the body semantic index
            .chunkingFormat(new sn_search.RAGRetrievalChunkingFormat()
                .mode('FIXED_SIZE') // return chunks (passages) or fixed sizes
                .chunkSize(250) // limit the chunk size to 250 of the units
                .chunkUnit('WORDS') // set the units to words
                .maxPassagesPerDoc(3) // only show a maximum of 3 chunks (passages)
            ));
        try {
            var response = api.retrieve(request);
            return response.getSearchResults();
        } catch (error) {
            gs.error('Error parsing search results: ' + error);
            return [];
        }
    },

    /**
     * Searches the knowledge base (KB) using the specified query and returns relevant results with metadata.
     *
     * @param searchQuery The search term or keywords used to query the knowledge base.
     * @return A list of objects containing sys_id, description, short_description, and text.
     */
    searchKBWithMetadata: function(searchQuery) {
        var SEARCH_PROFILE = 'quick_action_kb_search_profile';
        var FIELDS = ["sys_id", "description", "short_description", "text"];
        var TABLE_NAME = 'kb_knowledge';
        var kbResults = [];
        var results = this.searchAIS(searchQuery, SEARCH_PROFILE, TABLE_NAME, FIELDS);
        results.forEach(function(eachRecord) {
            var columns = eachRecord.getColumns();
            kbResults.push({
                sys_id: columns['sys_id'],
                description: columns['description'],
                short_description: columns['short_description'],
                text: columns['text']
            });
        });
        return kbResults;
    },

    type: 'TelecomCustomerSupportAgenticUtilsOOB'
};
