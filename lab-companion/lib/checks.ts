// "Check my work" definitions. Each check is ONE SQL statement returning a single
// row with OK (boolean) and DETAIL (string). Checks run with the app's own
// rights (HOL_ADMIN, which inherits HOL_PARTICIPANT), so they can see every
// object an attendee builds. Keep them read-only and fast.
//
// Template: add one entry per module code below. See docs/BUILD_A_PACK.md.

export type Check = {
  id: string
  label: string
  sql: string
  hint: string
  /** Run with the attendee's own rights, for objects in their personal USER$ database. */
  asCaller?: boolean
  /**
   * The SQL has one ? for the attendee's user name. For query-history checks: run as the app, because a
   * caller's-rights session only sees the app's own queries, not what the attendee ran in Cortex Code.
   */
  byUser?: boolean
}

const exists = (schema: string, name: string, extra = "") =>
  `SELECT COUNT(*) > 0 AS OK, COALESCE(MAX(TABLE_TYPE || IFF(IS_DYNAMIC = 'YES', ' (dynamic)', '') || IFF(IS_ICEBERG = 'YES', ' (iceberg)', '')), 'not found') AS DETAIL
   FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = '${schema}' AND TABLE_NAME = '${name}' ${extra}`

const rows = (fqn: string, min = 1) =>
  `SELECT COUNT(*) >= ${min} AS OK, COUNT(*) || ' rows' AS DETAIL FROM ${fqn}`

const show = (showSql: string, what: string) =>
  `${showSql} ->> SELECT COUNT(*) > 0 AS OK, IFF(COUNT(*) > 0, '${what} found', '${what} not found') AS DETAIL FROM $1`

// P0's result: the engine exchanges partner A's token and gets the catalogue config, the token has time left, and
// the partner's JupyterLab address is recorded. The function fails if the engine was never installed, which counts as not ready.
const PARTNER_READY_SQL = `SELECT PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG('config', ''):status::INT = 200
         AND (SELECT MAX(EXPIRES_AT) FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS) > CURRENT_TIMESTAMP()
         AND (SELECT COUNT(*) FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'PARTNER_NOTEBOOK_URL') = 1 AS OK,
       'catalogue ' || PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG('config', ''):status::VARCHAR || ', token expires '
         || COALESCE((SELECT TO_VARCHAR(MAX(EXPIRES_AT), 'YYYY-MM-DD') FROM PHARMA_HOL.SHARE_APPS.PARTNER_PAT_STATUS), 'never issued') AS DETAIL`

export const CHECKS: Record<string, Check[]> = {
  P0: [
    {
      id: "p0_partner_ready",
      label: "The partner engine reaches the catalogue with a valid token",
      sql: PARTNER_READY_SQL,
      hint: "Run `/pharma-partner-setup` in Cortex Code Desktop and wait for \"Partner side ready\", then check again.",
    },
  ],
  C0: [
    {
      id: "c0_sources_published",
      label: "The source tables are published as Iceberg",
      sql: `SELECT COUNT_IF(IS_ICEBERG = 'YES') >= 1 AS OK, COUNT_IF(IS_ICEBERG = 'YES') || ' Iceberg tables' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'RAW_DATA'`,
      hint: "Ask the facilitator: setup/02_publish_iceberg.sql has not been run in this account.",
    },
  ],
  GOV1: [
    {
      id: "gov1_sources",
      label: "Research Iceberg sources are available",
      sql: `SELECT COUNT(*) >= 2 AS OK, COUNT(*) || ' research tables' AS DETAIL FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'RAW_DATA' AND IS_ICEBERG = 'YES'`,
      hint: "Ask the facilitator to run the research data setup.",
    },
    {
      id: "gov1_deidentified_view",
      label: "The de-identified subjects are a dynamic Iceberg table with an age band and no birth date",
      sql: `SELECT COUNT_IF(c.COLUMN_NAME = 'AGE_BAND') = 1 AND COUNT_IF(c.COLUMN_NAME IN ('BIRTH_DATE', 'RFSTDTC')) = 0
                   AND MAX(t.IS_DYNAMIC) = 'YES' AND MAX(t.IS_ICEBERG) = 'YES' AS OK,
                   COALESCE(MAX(IFF(t.IS_DYNAMIC = 'YES' AND t.IS_ICEBERG = 'YES', 'dynamic Iceberg table', t.TABLE_TYPE)), 'not found') || ', ' || COUNT(c.COLUMN_NAME) || ' columns' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES t
            LEFT JOIN PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS c ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
            WHERE t.TABLE_SCHEMA = 'GOVERNANCE' AND t.TABLE_NAME = 'DM_DEIDENTIFIED'`,
      hint: "Create PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED as a dynamic Iceberg table (drop the old view first), with an AGE_BAND column and no BIRTH_DATE or RFSTDTC.",
    },
    {
      id: "gov1_small_cells",
      label: "Every study, age band and sex group holds at least 5 subjects, and the site is gone",
      sql: `SELECT MIN(N) >= 5 AND (SELECT COUNT(*) FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'DM_DEIDENTIFIED' AND COLUMN_NAME = 'SITE_ID') = 0 AS OK,
                   'smallest group ' || MIN(N) || ', ' || COUNT_IF(N < 5) || ' groups under 5' AS DETAIL
            FROM (SELECT COUNT(*) AS N FROM PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED GROUP BY STUDY_ID, AGE_BAND, SEX)`,
      hint: "Recreate DM_DEIDENTIFIED without SITE_ID and with age bands under 40, 40 to 59, 60 to 69 and 70 and over.",
    },
    {
      id: "gov1_pseudonymised",
      label: "No direct identifiers, and every subject ID is a study code",
      sql: `SELECT (SELECT COUNT(*) FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'DM_DEIDENTIFIED'
                     AND COLUMN_NAME IN ('BIRTH_DATE', 'RFSTDTC', 'SITE_ID', 'NAME', 'INITIALS')) = 0
                   AND COUNT_IF(NOT RLIKE(USUBJID, 'SUBJ-[0-9]{5}')) = 0 AND COUNT(*) = 600 AS OK,
                   COUNT(*) || ' subjects, ' || COUNT_IF(NOT RLIKE(USUBJID, 'SUBJ-[0-9]{5}')) || ' IDs that are not study codes' AS DETAIL
            FROM PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED`,
      hint: "Remove any birth date, visit date, site or name column from DM_DEIDENTIFIED, and keep USUBJID as the study code.",
    },
  ],
  GOV2: [
    {
      id: "gov2_partner_summary",
      label: "The partner summary has no subject identifier",
      sql: `SELECT COUNT(*) >= 5 AND COUNT_IF(COLUMN_NAME = 'USUBJID') = 0 AS OK, COUNT(*) || ' columns' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'PARTNER_AE_SUMMARY'`,
      hint: "Create PHARMA_HOL.GOVERNANCE.PARTNER_AE_SUMMARY with study, arm, severity, events and subjects affected, and without USUBJID.",
    },
  ],
  GOV3: [
    {
      id: "gov3_request_delivered",
      label: "An approved request is shared as a dynamic Iceberg table the partner can read",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' approved request table(s) in PARTNER_PRODUCTS' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS r
            JOIN PHARMA_HOL.INFORMATION_SCHEMA.TABLES t
              ON 'PHARMA_HOL.' || t.TABLE_SCHEMA || '.' || t.TABLE_NAME = r.TABLE_NAME AND t.IS_DYNAMIC = 'YES' AND t.IS_ICEBERG = 'YES'
            WHERE r.STATUS = 'APPROVED' AND COALESCE(r.KIND, 'answer') = 'answer' AND r.DECIDED_BY = ?`,
      hint: "On the **Requests** page, open a request that is waiting for you and press **Approve and share**.",
      byUser: true,
    },
    {
      id: "gov3_request_rejected",
      label: "A phone request was rejected with a reason",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' rejected phone request(s)' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE CHANNEL = 'phone' AND STATUS = 'REJECTED' AND TRIM(COALESCE(DECISION_REASON, '')) <> '' AND DECIDED_BY = ?`,
      hint: "Log a phone request on the **Requests** page, then press **Reject** with a reason.",
      byUser: true,
    },
    {
      id: "gov3_product_approved",
      label: "A partner's request for an existing data product was approved",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' approved data product request(s)' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE KIND = 'product' AND STATUS IN ('APPROVED', 'REVOKED', 'EXPIRED') AND DECIDED_BY = ?`,
      hint: "In the partner console, open **APIs**, press **Request access** on a data product, then press **Approve access** on the **Requests** page.",
      byUser: true,
    },
  ],
  DE1: [
    {
      id: "de1_arm_counts",
      label: "The expected subject counts are recorded by study and arm",
      sql: `SELECT COUNT(*) = 9 AND SUM(SUBJECTS) = 600 AS OK, COUNT(*) || ' study-arm rows, ' || COALESCE(SUM(SUBJECTS), 0) || ' subjects' AS DETAIL FROM PHARMA_HOL.ANALYTICS.ARM_COUNTS`,
      hint: "Create PHARMA_HOL.ANALYTICS.ARM_COUNTS with one row per study and arm and a SUBJECTS column.",
    },
  ],
  DE2: [
    {
      id: "de2_connection_sheet",
      label: "The Spark connection sheet lists the partner's settings",
      sql: `SELECT COUNT(*) = 8 AND COUNT_IF(VALUE LIKE '%/polaris/api/catalog%') >= 2 AS OK, COUNT(*) || ' settings' AS DETAIL FROM PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET`,
      hint: "Create PHARMA_HOL.ANALYTICS.SPARK_CONNECTION_SHEET with eight settings, including the catalogue address and the token endpoint.",
    },
    {
      id: "de2_partner_ready",
      label: "The partner role can read the research tables",
      sql: `SELECT COUNT(*) >= 7 AS OK, COUNT(*) || ' tables readable by PARTNER_READER' AS DETAIL FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLE_PRIVILEGES WHERE GRANTEE = 'PARTNER_READER' AND PRIVILEGE_TYPE = 'SELECT' AND TABLE_SCHEMA = 'RAW_DATA'`,
      hint: "Ask the facilitator to run the research data setup, which grants the partner role read access.",
    },
  ],
  DA1: [
    {
      id: "da1_alt_signal",
      label: "Mean ALT is compared by treatment arm and visit",
      sql: `SELECT COUNT(*) = 12 AS OK, COUNT(*) || ' arm-visit rows' AS DETAIL FROM PHARMA_HOL.ANALYTICS.ALT_BY_ARM_VISIT`,
      hint: "Create PHARMA_HOL.ANALYTICS.ALT_BY_ARM_VISIT with one row per arm and visit.",
    },
    {
      id: "da1_ae_severity",
      label: "Adverse events are counted by severity",
      sql: `SELECT COUNT(*) = 3 AS OK, COUNT(*) || ' severities' AS DETAIL FROM PHARMA_HOL.ANALYTICS.AE_BY_SEVERITY`,
      hint: "Create PHARMA_HOL.ANALYTICS.AE_BY_SEVERITY with one row per severity.",
    },
  ],
  DA2: [
    {
      id: "da2_semantic_view",
      label: "The research semantic view exists with its metrics",
      sql: `SELECT COUNT(*) >= 6 AS OK, COUNT(*) || ' metrics in RESEARCH_SV' AS DETAIL
            FROM PHARMA_HOL.INFORMATION_SCHEMA.SEMANTIC_METRICS WHERE SEMANTIC_VIEW_SCHEMA = 'ANALYTICS' AND SEMANTIC_VIEW_NAME = 'RESEARCH_SV'`,
      hint: "Create PHARMA_HOL.ANALYTICS.RESEARCH_SV, or press Fast-forward to build it from the ontology.",
    },
    {
      id: "da2_analyst_answer",
      label: "The semantic view answers \"heart problems\" by study",
      sql: `SELECT COUNT(*) = 3 AND MAX(SUBJECTS_WITH_COMORBIDITY) = 147 AS OK,
                   LISTAGG(STUDY_ID || ' ' || SUBJECTS_WITH_COMORBIDITY, ', ') WITHIN GROUP (ORDER BY STUDY_ID) AS DETAIL
            FROM SEMANTIC_VIEW(PHARMA_HOL.ANALYTICS.RESEARCH_SV METRICS medical_history.subjects_with_comorbidity
                 DIMENSIONS study.study_id WHERE medical_history.body_system = 'Heart and circulation')`,
      hint: "RESEARCH_SV needs a medical_history.body_system dimension built from PHARMA_HOL.ONTOLOGY.BODY_SYSTEM and a subjects_with_comorbidity metric.",
    },
    {
      id: "da2_synonym_added",
      label: "You added a synonym to the research ontology",
      sql: `SELECT COUNT(*) > 0 AS OK, COALESCE(NULLIF(LISTAGG(SYNONYM || ' = ' || NAME, ', '), ''), 'no synonyms added by you') AS DETAIL
            FROM PHARMA_HOL.ONTOLOGY.SYNONYM WHERE ADDED_BY = ?`,
      hint: "Insert a row into PHARMA_HOL.ONTOLOGY.SYNONYM with DOMAIN, NAME and SYNONYM; ADDED_BY fills itself in.",
      byUser: true,
    },
  ],
  FIN1: [
    {
      id: "fin1_semantic_view",
      label: "The product costing semantic view answers May's variance by plant",
      sql: `SELECT COUNT(*) = 5 AND MAX(AVG_VARIANCE_PCT) > 12 AS OK,
              LISTAGG(PLANT_NAME || ' ' || ROUND(AVG_VARIANCE_PCT, 1) || '%', ', ') WITHIN GROUP (ORDER BY AVG_VARIANCE_PCT DESC) AS DETAIL
            FROM SEMANTIC_VIEW(PHARMA_COSTING.ANALYTICS.PRODUCT_COSTING_SV METRICS cost.avg_variance_pct DIMENSIONS cost.plant_name
              WHERE cost.fiscal_year = 2026 AND cost.period = '005' AND cost.material_type = 'FERT')`,
      hint: "Build the product costing app with the pharma-lab-build skill; it creates PRODUCT_COSTING_SV.",
    },
    {
      id: "fin1_compound_view",
      label: "Cost variance is joined to the clinical portfolio by compound",
      sql: `SELECT COUNT(*) = 8 AND COUNT_IF(ACTIVE_STUDIES ILIKE '%NOVA-202%') = 1 AS OK,
              COUNT(*) || ' compounds; highest ' || MAX_BY(GENERIC_NAME, MAY_VARIANCE_PCT) AS DETAIL
            FROM PHARMA_HOL.ANALYTICS.COMPOUND_COST_VARIANCE`,
      hint: "Create PHARMA_HOL.ANALYTICS.COMPOUND_COST_VARIANCE with COMPOUND_ID, GENERIC_NAME, MAY_VARIANCE_PCT and ACTIVE_STUDIES.",
    },
  ],
  CLN1: [
    {
      id: "cln1_site_performance",
      label: "NOVA-202 is in the clinical trials app's trial data",
      sql: `SELECT COUNT(*) = 11 AS OK, COUNT(*) || ' NOVA-202 sites, ' || SUM(ACTUAL_ENROLLMENT_TOTAL) || ' enrolled' AS DETAIL
            FROM CLINICAL_TRIAL_DATA.COMBINED.FCT_SITE_PERFORMANCE WHERE STUDY_ID = 'NOVA-202'`,
      hint: "Build the clinical trials app with the pharma-lab-build skill; it loads CLINICAL_TRIAL_DATA.",
    },
    {
      id: "cln1_study_view",
      label: "The study is lined up across research, clinical and finance",
      sql: `SELECT COUNT_IF(STUDY_ID = 'NOVA-202' AND SUBJECTS_SHARED = 200 AND APP_SITES = 11 AND PRODUCTS_COSTED = 2) = 1 AS OK,
              COALESCE(MAX(IFF(STUDY_ID = 'NOVA-202', SUBJECTS_SHARED || ' shared, ' || APP_SITES || ' app sites, ' || ENROLLED || ' enrolled', NULL)), 'no NOVA-202 row') AS DETAIL
            FROM PHARMA_HOL.ANALYTICS.STUDY_ACROSS_THE_BUSINESS`,
      hint: "Create PHARMA_HOL.ANALYTICS.STUDY_ACROSS_THE_BUSINESS with SUBJECTS_SHARED, APP_SITES, ENROLLED and PRODUCTS_COSTED per active study.",
    },
  ],
  REG1: [
    {
      id: "reg1_equity_table",
      label: "The recruitment equity table has six groups and holds back every count under 10",
      sql: `SELECT COUNT(*) = 6 AND COUNT_IF(SUPPRESSED) >= 1 AND COUNT_IF(RECRUITED < 10) = 0
                   AND COUNT_IF(SUPPRESSED AND (RECRUITED IS NOT NULL OR RECRUITED_PCT IS NOT NULL)) = 0 AS OK,
                   COUNT(*) || ' groups, ' || COUNT_IF(SUPPRESSED) || ' held back' AS DETAIL
            FROM PHARMA_HOL.GOVERNANCE.RECRUITMENT_EQUITY`,
      hint: "Create PHARMA_HOL.GOVERNANCE.RECRUITMENT_EQUITY with one row per deprivation group and ethnicity, RECRUITED and RECRUITED_PCT set to NULL below 10, and a SUPPRESSED column.",
    },
  ],
  GOV4: [
    {
      id: "gov4_feasibility_table",
      label: "The feasibility table has no identifiers and every group holds at least 10 people",
      sql: `SELECT MIN(PEOPLE) >= 10 AND (SELECT COUNT(*) FROM PHARMA_HOL.INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'GOVERNANCE' AND TABLE_NAME = 'REGISTRY_FEASIBILITY'
                     AND COLUMN_NAME IN ('PERSON_ID', 'FIRST_NAME', 'LAST_NAME', 'EMAIL', 'PHONE', 'DATE_OF_BIRTH', 'ADDRESS_LINE_1', 'POSTCODE', 'POSTCODE_DISTRICT')) = 0 AS OK,
                   COUNT(*) || ' groups, smallest ' || COALESCE(MIN(PEOPLE)::VARCHAR, 'none') AS DETAIL
            FROM PHARMA_HOL.GOVERNANCE.REGISTRY_FEASIBILITY`,
      hint: "Create PHARMA_HOL.GOVERNANCE.REGISTRY_FEASIBILITY from REGISTRY_ANALYST with NEAREST_SITE_ID, AGE_DECADE, SEX and PEOPLE, keeping groups of at least 10.",
    },
    {
      id: "gov4_feasibility_tagged",
      label: "Tagging the feasibility table attached the registry's masking to it",
      sql: `SELECT COUNT(DISTINCT REF_COLUMN_NAME) >= 2 AS OK, COUNT(DISTINCT REF_COLUMN_NAME) || ' column(s) masked through PERSONAL_DATA' AS DETAIL
            FROM TABLE(PHARMA_HOL.INFORMATION_SCHEMA.POLICY_REFERENCES(REF_ENTITY_NAME => 'PHARMA_HOL.GOVERNANCE.REGISTRY_FEASIBILITY', REF_ENTITY_DOMAIN => 'TABLE'))
            WHERE TAG_NAME = 'PERSONAL_DATA'`,
      hint: "Set the tag PHARMA_HOL.POLICIES.PERSONAL_DATA = 'QUASI_IDENTIFIER' on AGE_DECADE and SEX in REGISTRY_FEASIBILITY.",
    },
    {
      id: "gov4_health_protected",
      label: "The medical history is tagged as special category and only the lab team can read it",
      sql: `SELECT (SELECT COUNT(*) FROM TABLE(PHARMA_HOL.INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS('PHARMA_HOL.RAW_DATA.MH', 'table')) WHERE TAG_VALUE = 'SPECIAL_CATEGORY') >= 2
                   AND COUNT_IF(POLICY_KIND = 'ROW_ACCESS_POLICY') = 1 AS OK,
                   COUNT_IF(POLICY_KIND = 'MASKING_POLICY') || ' masked column(s), ' || COUNT_IF(POLICY_KIND = 'ROW_ACCESS_POLICY') || ' row access policy' AS DETAIL
            FROM TABLE(PHARMA_HOL.INFORMATION_SCHEMA.POLICY_REFERENCES(REF_ENTITY_NAME => 'PHARMA_HOL.RAW_DATA.MH', REF_ENTITY_DOMAIN => 'TABLE'))`,
      hint: "Ask your facilitator to rerun the research sharing setup: RAW_DATA.MH should carry the PERSONAL_DATA tags and RAP_LAB_ONLY.",
    },
  ],
  GOV5: [
    {
      id: "gov5_equity_approved",
      label: "A recruitment answer by ethnic group was approved with a recorded reason",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' approved equity answer(s) with a reason' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS
            WHERE SPEC:measure::VARCHAR = 'recruited_vs_eligible' AND STATUS IN ('APPROVED', 'REVOKED', 'EXPIRED')
              AND ARRAY_CONTAINS('ETHNIC_GROUP'::VARIANT, FINAL_BREAKDOWNS) AND TRIM(COALESCE(DECISION_REASON, '')) <> '' AND DECIDED_BY = ?`,
      hint: "Log partner B's question about recruitment by ethnic group and deprivation on the **Requests** page, then approve it with a reason.",
      byUser: true,
    },
    {
      id: "gov5_differencing_caught",
      label: "A request flagged by the differencing check was rejected",
      sql: `SELECT COUNT(DISTINCT r.REQUEST_ID) > 0 AS OK, COUNT(DISTINCT r.REQUEST_ID) || ' rejected request(s) with a differencing warning' AS DETAIL
            FROM PHARMA_HOL.LAB.DATA_REQUESTS r, LATERAL FLATTEN(input => r.RULE_TRACE) t
            WHERE r.STATUS = 'REJECTED' AND t.value:step::VARCHAR = 'differencing' AND t.value:result::VARCHAR = 'change' AND r.DECIDED_BY = ?`,
      hint: "After approving the equity answer, log partner B's question for eligible people by ethnic group and deprivation, then reject it with a reason.",
      byUser: true,
    },
  ],
  APP2: [
    {
      id: "app2_content_explored",
      label: "You explored the lab content tables",
      sql: `SELECT COUNT_IF(QUERY_TEXT ILIKE '%CONTENT.MODULES%' OR QUERY_TEXT ILIKE '%CONTENT.STEPS%') > 0 AND COUNT_IF(QUERY_TEXT ILIKE '%LOAD_CONTENT%') > 0 AS OK,
                   COUNT_IF(QUERY_TEXT ILIKE '%PHARMA_HOL.CONTENT%') || ' of your recent queries read PHARMA_HOL.CONTENT' AS DETAIL
            FROM TABLE(PHARMA_HOL.INFORMATION_SCHEMA.QUERY_HISTORY_BY_USER(USER_NAME => ?, RESULT_LIMIT => 1000))
            WHERE EXECUTION_STATUS = 'SUCCESS' AND START_TIME > DATEADD('day', -2, CURRENT_TIMESTAMP())`,
      hint: "Run the Find what the lab is made of prompt and Allow the queries, so Cortex Code reads CONTENT.MODULES and STEPS and the LOAD_CONTENT definition.",
      byUser: true,
    },
    {
      id: "app2_search_service",
      label: "Your search service APPS.LAB_GUIDE_SEARCH exists",
      sql: show("SHOW CORTEX SEARCH SERVICES LIKE 'LAB_GUIDE_SEARCH' IN SCHEMA PHARMA_HOL.APPS", "LAB_GUIDE_SEARCH"),
      hint: "Run the Build your own lab search prompt, so Cortex Code creates PHARMA_HOL.APPS.LAB_GUIDE_SEARCH over APPS.LAB_GUIDE_CHUNKS.",
    },
    {
      id: "app2_note_indexed",
      label: "Your own tip comes back from LAB_GUIDE_SEARCH",
      sql: `SELECT ARRAY_SIZE(PARSE_JSON(SNOWFLAKE.CORTEX.SEARCH_PREVIEW('PHARMA_HOL.APPS.LAB_GUIDE_SEARCH',
                   '{"query": "tip", "columns": ["CHUNK_ID"], "filter": {"@eq": {"SOURCE_TYPE": "note"}}, "limit": 5}')):results) > 0 AS OK,
                   ARRAY_SIZE(PARSE_JSON(SNOWFLAKE.CORTEX.SEARCH_PREVIEW('PHARMA_HOL.APPS.LAB_GUIDE_SEARCH',
                   '{"query": "tip", "columns": ["CHUNK_ID"], "filter": {"@eq": {"SOURCE_TYPE": "note"}}, "limit": 5}')):results) || ' tip(s) in the search index' AS DETAIL`,
      hint: "Run the Add a tip and find it prompt: the row needs SOURCE_TYPE 'note', then refresh the service.",
    },
    {
      id: "app2_agent",
      label: "Agent AGENTS.LAB_GUIDE_AGENT exists",
      sql: show("SHOW AGENTS LIKE 'LAB_GUIDE_AGENT' IN SCHEMA PHARMA_HOL.AGENTS", "Agent"),
      hint: "Run the Give the lab an assistant prompt, using the exact name PHARMA_HOL.AGENTS.LAB_GUIDE_AGENT.",
    },
  ],
}

export const ALL_CHECK_IDS = Object.values(CHECKS).flat().map((c) => c.id)

// A module that builds on an earlier one lists the checks that prove the earlier output exists.
// Each needs a Fast-forward catch-up (setup/catchup/, skill hol-catchup).
const deidentifiedReady = (id: string): Check => ({
  id,
  label: "The de-identified subject table is ready",
  sql: `SELECT COUNT(*) = 600 AS OK, COUNT(*) || ' subjects' AS DETAIL FROM PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED`,
  hint: "Press **Fast-forward** on this page to build the de-identified subject table, then check again.",
})

const partnerReady = (id: string): Check => ({
  id,
  label: "The partner side is set up (P0)",
  sql: PARTNER_READY_SQL,
  hint: "Run the partner setup (P0) first: `/pharma-partner-setup` in Cortex Code Desktop.",
})

// an app built with the pharma-lab-build skill, which attendees can read once setup/18b_pack_access.sql has run
const packReady = (id: string, database: string, app: string): Check => ({
  id,
  label: `The ${app} app is built in this account`,
  sql: `SELECT COUNT(*) = 1 AS OK, IFF(COUNT(*) = 1, '${database} is readable', '${database} is not built or not readable') AS DETAIL
        FROM SNOWFLAKE.INFORMATION_SCHEMA.DATABASES WHERE DATABASE_NAME = '${database}'`,
  hint: `Ask the facilitator to build the ${app} app with the pharma-lab-build skill (it also lets attendees read it).`,
})

export const PREREQS: Record<string, Check[]> = {
  C1: [CHECKS.C0[0]],
  GOV2: [deidentifiedReady("gov2_prerequisite"), partnerReady("gov2_partner_prerequisite")],
  DE1: [deidentifiedReady("de1_prerequisite"), partnerReady("de1_partner_prerequisite")],
  DE2: [partnerReady("de2_partner_prerequisite")],
  GOV3: [deidentifiedReady("gov3_prerequisite"), partnerReady("gov3_partner_prerequisite")],
  DA1: [deidentifiedReady("da1_prerequisite")],
  FIN1: [packReady("fin1_prerequisite", "PHARMA_COSTING", "product costing")],
  CLN1: [packReady("cln1_prerequisite", "CLINICAL_TRIAL_DATA", "clinical trials")],
  APP2: [
    {
      id: "pre_lab_content",
      label: "The lab content is loaded into PHARMA_HOL.CONTENT",
      sql: `SELECT COUNT(*) > 0 AS OK, COUNT(*) || ' modules in PHARMA_HOL.CONTENT.MODULES' AS DETAIL FROM PHARMA_HOL.CONTENT.MODULES`,
      hint: "Ask the facilitator to press Reload lab content on the Facilitator page, or to run setup/16_content.sql.",
    },
    {
      id: "pre_lab_content_search",
      label: "The lab search service LAB_CONTENT_SEARCH exists",
      sql: show("SHOW CORTEX SEARCH SERVICES LIKE 'LAB_CONTENT_SEARCH' IN SCHEMA PHARMA_HOL.CONTENT", "LAB_CONTENT_SEARCH"),
      hint: "Created by setup/16_content.sql. If it's missing, Cortex Search isn't enabled in this account: you can still do the first eight steps.",
    },
  ],
}
