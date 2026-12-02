var TelecomCustomer360Constants = {
    TABLES: {
        // Customer related tables
        ACCOUNT: 'customer_account',
        CONSUMER: 'csm_consumer',

        // Case tables
        CASE: 'sn_customerservice_case',
        SERVICE_PROBLEM_CASE: 'sn_sprb_mgmt_case',

        // Interaction tables
        INTERACTION: 'interaction',
        JOURNAL_FIELD: 'sys_journal_field',

        // Sentiment tables
        SENTIMENT_DETAIL: 'sys_sentiment_details',
        TASK: 'task'
    },

    /**
     * Common field names
     */
    FIELDS: {
        // System fields
        SYS_ID: 'sys_id',
        SYS_CREATED_ON: 'sys_created_on',
        SYS_UPDATED_ON: 'sys_updated_on',
        OPENED_AT: 'opened_at',
        STATE: 'state',
        ACTIVE: 'active',
        NUMBER: 'number',
        NAME: 'name',
        DESCRIPTION: 'description',
        SHORT_DESCRIPTION: 'short_description',
        PRIORITY: 'priority',
        CATEGORY: 'category',
        SUBCATEGORY: 'subcategory',

        // Relationship fields
        ACCOUNT: 'account',
        CONSUMER: 'consumer',
        ASSIGNED_TO: 'assigned_to',
        ASSIGNMENT_GROUP: 'assignment_group',
        OPENED_BY: 'opened_by',

        // Consumer and Account specific
        EMAIL: 'email',

        // Interaction specific
        TRANSCRIPT: 'transcript',
        INTERACTION_TYPE: 'type',
        CHANNEL: 'channel',
        DURATION: 'duration',
        ELEMENT_ID: 'element_id',

        // Sentiment specific
        RECORD: 'record',
        SENTIMENT: 'sentiment',
        SENTIMENT_TREND: 'sentiment_trend',
        SENTIMENT_SCORE: 'sentiment_score',
        SENTIMENT_HISTORY: 'sentiment_history'
    },

    /**
     * Default filter values
     */
    DEFAULTS: {
        DAYS_BACK: 10,
        CASE_STATE: 'open',
        CASE_LIMIT: 10,
        SERVICE_PROBLEM_LIMIT: 10,
        INTERACTION_LIMIT: 5,
        WORK_NOTES_LIMIT: 10,
        SENTIMENT_DAYS_BACK: 30,
        CLOSED_CASES_DAYS_BACK: 30,
        CLOSED_CASES_LIMIT: 10,
        TEXT_TRUNCATE_LENGTH: {
            DESCRIPTION: 1000,
            TRANSCRIPT: 5000
        }
    },

    /**
     * Single source of truth for the two Customer 360 insights skills' query filters.
     * Both the resource_attribute_mapping scripts and TelecomC360InsightsFingerprintUtil
     * read from this object so they can't drift apart.
     */
    INSIGHTS_FILTERS: {
        TOP_ISSUES: {
            days_back: 10,
            case_state: 'open',
            case_limit: 5,
            service_problem_limit: 5,
            interaction_limit: 5,
            work_notes_limit: 5
        },
        HEALTH: {
            days_back: 10,
            cases_limit: 5,
            work_notes_limit: 5
        }
    },

    /**
     * Data source types
     */
    DATA_SOURCES: {
        CASE: 'case',
        SERVICE_PROBLEM_CASE: 'service_problem_case',
        INTERACTION: 'interaction',
        SENTIMENT: 'sentiment'
    },

    /**
     * Scope types
     */
    SCOPE_TYPES: {
        ACCOUNT: 'account',
        CONSUMER: 'consumer'
    },

    type: 'TelecomCustomer360Constants'
};
