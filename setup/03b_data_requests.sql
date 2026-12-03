-- INDUSTRY LAYER: partner data requests, a clean-room-like way to answer a partner's question.
-- A partner asks in plain English (the partner console, or a phone call the steward logs). AI_COMPLETE turns the question
-- into a spec chosen from a fixed catalogue; the rules pick the finest grouping in which every group holds at least
-- MIN_GROUP subjects; a steward approves; approval creates a dynamic Iceberg table in PARTNER_PRODUCTS that only that
-- partner's role can read through the catalogue, until it expires. The question text never becomes SQL: the SQL is
-- built only from the catalogue fragments below and checked values.
-- Runs as HOL_ADMIN (called by LOAD_LAB_DATA); PARTNER_READER comes from setup/03a_research_sharing_admin.sql.
USE ROLE HOL_ADMIN;
USE WAREHOUSE PHARMA_WH;

CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.PARTNER_PRODUCTS COMMENT = 'Answers to approved partner data requests: one dynamic Iceberg table per request';
GRANT USAGE ON SCHEMA PHARMA_HOL.PARTNER_PRODUCTS TO ROLE PARTNER_READER;
-- partner B's role only exists once the partner side is installed (share-demo/sql/06_partner_b.sql grants it there)
GRANT USAGE ON SCHEMA PHARMA_HOL.PARTNER_PRODUCTS TO ROLE HOL_PARTICIPANT;
-- the future grant on its dynamic tables needs MANAGE GRANTS, so setup/03a_research_sharing_admin.sql makes it

-- What a partner can ask for, per partner role. SITE_ID is the breakdown most likely to identify someone, so only the
-- research collaborator may ask for it, and even then the small-group rule usually removes it.
CREATE TABLE IF NOT EXISTS PHARMA_HOL.LAB.REQUEST_RULES (
    PARTNER_ROLE        VARCHAR,
    PARTNER_LABEL       VARCHAR,
    ALLOWED_MEASURES    ARRAY,
    ALLOWED_BREAKDOWNS  ARRAY,
    MIN_GROUP           NUMBER,
    MAX_DAYS            NUMBER
);
-- registry answers (feasibility, recruitment) need bigger groups; MAX_QUASI caps the quasi-identifiers in one answer
EXECUTE IMMEDIATE $$ BEGIN ALTER TABLE PHARMA_HOL.LAB.REQUEST_RULES ADD COLUMN REGISTRY_MIN_GROUP NUMBER; EXCEPTION WHEN OTHER THEN NULL; END; $$;
EXECUTE IMMEDIATE $$ BEGIN ALTER TABLE PHARMA_HOL.LAB.REQUEST_RULES ADD COLUMN MAX_QUASI NUMBER; EXCEPTION WHEN OTHER THEN NULL; END; $$;
DELETE FROM PHARMA_HOL.LAB.REQUEST_RULES;
INSERT INTO PHARMA_HOL.LAB.REQUEST_RULES (PARTNER_ROLE, PARTNER_LABEL, ALLOWED_MEASURES, ALLOWED_BREAKDOWNS, MIN_GROUP, MAX_DAYS, REGISTRY_MIN_GROUP, MAX_QUASI)
SELECT 'PARTNER_READER', 'Partner A (analytics partner)',
       ARRAY_CONSTRUCT('subjects', 'ae_events', 'ae_subjects', 'mean_alt', 'consented_samples', 'eligible_people', 'subjects_with_condition'),
       ARRAY_CONSTRUCT('STUDY_ID', 'ARM', 'SEX', 'AGE_BAND', 'AESEV', 'VISIT', 'REGION', 'IMD_QUINTILE'), 5, 30, 10, 3
UNION ALL
SELECT 'PARTNER_COLLAB', 'Partner B (research collaborator)',
       ARRAY_CONSTRUCT('subjects', 'ae_events', 'ae_subjects', 'mean_alt', 'consented_samples', 'eligible_people', 'recruited_vs_eligible', 'subjects_with_condition'),
       ARRAY_CONSTRUCT('STUDY_ID', 'ARM', 'SEX', 'AGE_BAND', 'SITE_ID', 'AESEV', 'VISIT', 'REGION', 'IMD_QUINTILE', 'ETHNIC_GROUP', 'COMORBIDITY'), 5, 30, 10, 3;

CREATE SEQUENCE IF NOT EXISTS PHARMA_HOL.LAB.DATA_REQUEST_SEQ START = 1;
CREATE TABLE IF NOT EXISTS PHARMA_HOL.LAB.DATA_REQUESTS (
    REQUEST_ID       NUMBER,
    PARTNER_ROLE     VARCHAR,
    CHANNEL          VARCHAR,       -- portal (the partner console) or phone (logged by the steward)
    QUESTION         VARCHAR,
    LOGGED_BY        VARCHAR,
    SUBMITTED_AT     TIMESTAMP_LTZ,
    SPEC             VARIANT,       -- what the AI understood: measure, breakdowns, study, purpose
    FINAL_BREAKDOWNS ARRAY,         -- what the rules allow
    AGE_LEVEL        VARCHAR,       -- decade, wide or none
    RULE_NOTES       ARRAY,         -- what the rules changed, and why
    SMALLEST_GROUP   NUMBER,
    GROUPS_RETURNED  NUMBER,
    PREVIEW          VARIANT,
    BUILD_SQL        VARCHAR,
    STATUS           VARCHAR,       -- PENDING_APPROVAL, CANNOT_ANSWER, APPROVED, REJECTED, REVOKED, EXPIRED
    TABLE_NAME       VARCHAR,
    DECIDED_BY       VARCHAR,
    DECIDED_AT       TIMESTAMP_LTZ,
    DECISION_REASON  VARCHAR,
    DAYS             NUMBER,
    EXPIRES_AT       TIMESTAMP_LTZ
);
-- each rule check the request passed through, in order (the Requests page draws it as a path through the rules)
EXECUTE IMMEDIATE $$ BEGIN ALTER TABLE PHARMA_HOL.LAB.DATA_REQUESTS ADD COLUMN RULE_TRACE VARIANT; EXCEPTION WHEN OTHER THEN NULL; END; $$;
EXECUTE IMMEDIATE $$ BEGIN ALTER TABLE PHARMA_HOL.LAB.DATA_REQUESTS ADD COLUMN REVISED_BY VARCHAR; EXCEPTION WHEN OTHER THEN NULL; END; $$;
-- KIND: NULL or 'answer' is a built answer, 'product' is access to an existing table. GRANTED_HERE: this request made the grant it holds.
EXECUTE IMMEDIATE $$ BEGIN ALTER TABLE PHARMA_HOL.LAB.DATA_REQUESTS ADD COLUMN KIND VARCHAR; EXCEPTION WHEN OTHER THEN NULL; END; $$;
EXECUTE IMMEDIATE $$ BEGIN ALTER TABLE PHARMA_HOL.LAB.DATA_REQUESTS ADD COLUMN GRANTED_HERE BOOLEAN; EXCEPTION WHEN OTHER THEN NULL; END; $$;
UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET GRANTED_HERE = TRUE WHERE STATUS = 'APPROVED' AND GRANTED_HERE IS NULL AND COALESCE(KIND, 'answer') = 'answer';

-- The answer tables that exist. One answer can serve several partners: SPEC_KEY is a hash of the final build SQL, so a
-- request whose rules produce the same SQL reuses the table instead of building another.
CREATE TABLE IF NOT EXISTS PHARMA_HOL.LAB.ANSWER_TABLES (
    TABLE_NAME  VARCHAR,
    SPEC_KEY    VARCHAR,
    BUILD_SQL   VARCHAR,
    CREATED_AT  TIMESTAMP_LTZ
);
INSERT INTO PHARMA_HOL.LAB.ANSWER_TABLES (TABLE_NAME, SPEC_KEY, BUILD_SQL, CREATED_AT)
SELECT TABLE_NAME, SHA2(BUILD_SQL, 256), BUILD_SQL, MIN(COALESCE(DECIDED_AT, SUBMITTED_AT))
FROM PHARMA_HOL.LAB.DATA_REQUESTS
WHERE STATUS = 'APPROVED' AND TABLE_NAME IS NOT NULL AND BUILD_SQL IS NOT NULL AND COALESCE(KIND, 'answer') = 'answer'
  AND TABLE_NAME NOT IN (SELECT TABLE_NAME FROM PHARMA_HOL.LAB.ANSWER_TABLES)
GROUP BY TABLE_NAME, BUILD_SQL;

-- Existing governed tables a partner can ask for access to, with no table built. Only listed once the table exists.
CREATE TABLE IF NOT EXISTS PHARMA_HOL.LAB.SHAREABLE_PRODUCTS (
    PRODUCT_NAME   VARCHAR,
    TABLE_NAME     VARCHAR,
    DESCRIPTION    VARCHAR,
    PARTNER_ROLES  ARRAY
);
DELETE FROM PHARMA_HOL.LAB.SHAREABLE_PRODUCTS;
INSERT INTO PHARMA_HOL.LAB.SHAREABLE_PRODUCTS
SELECT 'De-identified subjects', 'PHARMA_HOL.GOVERNANCE.DM_DEIDENTIFIED',
       'The subject table with direct identifiers removed', ARRAY_CONSTRUCT('PARTNER_READER', 'PARTNER_COLLAB')
UNION ALL
SELECT 'Adverse event summary', 'PHARMA_HOL.GOVERNANCE.PARTNER_AE_SUMMARY',
       'Adverse events by study, arm and severity, with no subject identifiers', ARRAY_CONSTRUCT('PARTNER_READER', 'PARTNER_COLLAB');
GRANT SELECT ON TABLE PHARMA_HOL.LAB.ANSWER_TABLES TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON TABLE PHARMA_HOL.LAB.SHAREABLE_PRODUCTS TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON TABLE PHARMA_HOL.LAB.DATA_REQUESTS TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON TABLE PHARMA_HOL.LAB.REQUEST_RULES TO ROLE HOL_PARTICIPANT;

-- The approved-API catalogue: one API per measure a partner may ask for, seeded from REQUEST_RULES.
-- Retired APIs stay in the table for history, but partners don't see them.
CREATE TABLE IF NOT EXISTS PHARMA_HOL.LAB.PARTNER_APIS (
    API_NAME      VARCHAR,
    PARTNER_ROLE  VARCHAR,
    MEASURE       VARCHAR,
    DESCRIPTION   VARCHAR,
    BREAKDOWNS    ARRAY,
    STATUS        VARCHAR,       -- approved or retired
    UPDATED_AT    TIMESTAMP_LTZ
);
DELETE FROM PHARMA_HOL.LAB.PARTNER_APIS;
INSERT INTO PHARMA_HOL.LAB.PARTNER_APIS (API_NAME, PARTNER_ROLE, MEASURE, DESCRIPTION, BREAKDOWNS, STATUS, UPDATED_AT)
SELECT 'research.' || m.VALUE::VARCHAR, r.PARTNER_ROLE, m.VALUE::VARCHAR,
       CASE m.VALUE::VARCHAR
           WHEN 'subjects' THEN 'Number of subjects'
           WHEN 'ae_events' THEN 'Number of adverse events'
           WHEN 'ae_subjects' THEN 'Number of subjects with at least one adverse event'
           WHEN 'mean_alt' THEN 'Mean ALT (liver enzyme) lab value'
           WHEN 'consented_samples' THEN 'Number of biosamples consented for external sharing'
           WHEN 'eligible_people' THEN 'Registry people eligible for a trial (feasibility)'
           WHEN 'recruited_vs_eligible' THEN 'Share of eligible registry people recruited (recruitment equity)'
           WHEN 'subjects_with_condition' THEN 'Number of subjects with a comorbidity at screening'
       END,
       r.ALLOWED_BREAKDOWNS, 'approved', CURRENT_TIMESTAMP()
FROM PHARMA_HOL.LAB.REQUEST_RULES r, LATERAL FLATTEN(input => r.ALLOWED_MEASURES) m;
GRANT SELECT ON TABLE PHARMA_HOL.LAB.PARTNER_APIS TO ROLE HOL_PARTICIPANT;

-- Submit and evaluate: question -> spec (AI) -> rules and coarsening -> preview. Returns the request as JSON.
-- A steward can also revise a request: pass the request id and a spec chosen from the catalogue (no AI), and the
-- same rules run again on that request.
DROP PROCEDURE IF EXISTS PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(VARCHAR, VARCHAR, VARCHAR);
DROP PROCEDURE IF EXISTS PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(VARCHAR, VARCHAR, VARCHAR, VARIANT, NUMBER);
-- STEWARD: who is working the request. The Lab Companion passes its signed-in user (its own session is the app's
-- service user); SQL callers leave it out and are recorded as CURRENT_USER().
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(PARTNER_ROLE VARCHAR, CHANNEL VARCHAR, QUESTION VARCHAR,
    SPEC VARIANT DEFAULT NULL, REVISE_ID NUMBER DEFAULT NULL, STEWARD VARCHAR DEFAULT NULL)
RETURNS VARIANT
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'submit'
COMMENT = 'Partner data requests: turn a question into a spec, apply the request rules, store the request for approval'
EXECUTE AS OWNER
AS
$$
import json
import re

MODEL = "claude-sonnet-4-5"
MEASURES = {
    # measure: (source join, value expression, value column)
    "subjects":          ("", "COUNT(DISTINCT s.USUBJID)", "SUBJECTS"),
    "ae_events":         ("JOIN PHARMA_HOL.RAW_DATA.AE f ON f.USUBJID = s.USUBJID", "COUNT(*)", "AE_EVENTS"),
    "ae_subjects":       ("JOIN PHARMA_HOL.RAW_DATA.AE f ON f.USUBJID = s.USUBJID", "COUNT(DISTINCT s.USUBJID)", "SUBJECTS_WITH_AE"),
    "mean_alt":          ("JOIN PHARMA_HOL.RAW_DATA.LB f ON f.USUBJID = s.USUBJID AND f.LBTESTCD = 'ALT'", "ROUND(AVG(f.LBSTRESN), 1)", "MEAN_ALT"),
    "consented_samples": ("JOIN PHARMA_HOL.RAW_DATA.BIOSAMPLE f ON f.USUBJID = s.USUBJID AND f.CONSENT_EXTERNAL_SHARING", "COUNT(*)", "CONSENTED_SAMPLES"),
    "subjects_with_condition": ("JOIN PHARMA_HOL.RAW_DATA.MH f ON f.USUBJID = s.USUBJID AND f.MHCAT = 'COMORBIDITY'", "COUNT(DISTINCT s.USUBJID)", "SUBJECTS_WITH_CONDITION"),
    # registry measures count people in the recruitment pool (eligible, consented to sharing), not trial subjects
    "eligible_people":       ("", "COUNT(DISTINCT s.USUBJID)", "ELIGIBLE_PEOPLE"),
    "recruited_vs_eligible": ("", "ROUND(100 * COUNT_IF(s.RECRUITED) / COUNT(*), 1)", "RECRUITED_PCT"),
}
MEASURE_TEXT = {
    "subjects": "number of subjects", "ae_events": "number of adverse events",
    "ae_subjects": "number of subjects with at least one adverse event", "mean_alt": "mean ALT (liver enzyme) lab value",
    "consented_samples": "number of biosamples consented for external sharing",
    "subjects_with_condition": "number of subjects with a comorbidity (a long-term condition other than the study's own) at screening",
    "eligible_people": "number of registry people eligible for a trial (feasibility)",
    "recruited_vs_eligible": "percentage of eligible registry people recruited into a trial (recruitment equity)",
}
REGISTRY_MEASURES = {"eligible_people", "recruited_vs_eligible"}
# breakdowns that only make sense with a measure's source
ONLY_WITH = {"AESEV": {"ae_events", "ae_subjects"}, "VISIT": {"mean_alt"}, "COMORBIDITY": {"subjects_with_condition"}}
NOT_FOR_REGISTRY = {"ARM", "AESEV", "VISIT", "COMORBIDITY"}
REGISTRY_DIMS = {"REGION", "IMD_QUINTILE", "ETHNIC_GROUP"}
# quasi-identifiers: together they can single a person out. Past the cap they are dropped in this order (most identifying first).
QUASI = ["SITE_ID", "REGION", "COMORBIDITY", "ETHNIC_GROUP", "AGE_BAND", "IMD_QUINTILE", "SEX"]
SPECIAL = {"ETHNIC_GROUP": "ethnic group", "COMORBIDITY": "health conditions"}   # UK GDPR Article 9 special category data
# comorbidities merged into body systems when single conditions leave groups too small. The grouping is the
# research ontology's IS_A edges (PHARMA_HOL.ONTOLOGY.BODY_SYSTEM, setup/03c_ontology.sql), read once per call.
BODY_SYSTEM = "'Other'"
SYSTEMS = set()


def load_body_system(session):
    global BODY_SYSTEM, SYSTEMS
    rows = session.sql("SELECT CONDITION, BODY_SYSTEM FROM PHARMA_HOL.ONTOLOGY.BODY_SYSTEM ORDER BY BODY_SYSTEM, CONDITION").collect()
    q = lambda v: "'" + v.replace("'", "''") + "'"
    groups = {}
    for row in rows:
        groups.setdefault(row["BODY_SYSTEM"], []).append(q(row["CONDITION"]))
    SYSTEMS = set(groups)
    BODY_SYSTEM = ("CASE " + " ".join(f"WHEN f.MHDECOD IN ({', '.join(c)}) THEN {q(b)}" for b, c in groups.items())
                   + " ELSE 'Other' END") if groups else "'Other'"


def understood_terms(session, question, steward):
    """Ontology words in the question (longest first, whole words), each with the concept it names. In a multi-user
    lab: the ontology's own words plus the ones this steward added, so one attendee's synonym doesn't change another's."""
    mine = " WHERE ADDED_BY = 'ontology' OR ADDED_BY = ?" if multi_user(session) else ""
    rows = session.sql("SELECT TERM, NAME, KIND, REQUEST_KEY, BODY_SYSTEM FROM PHARMA_HOL.ONTOLOGY.TERM_LOOKUP" + mine +
                       " ORDER BY LENGTH(TERM) DESC", params=[steward] if mine else []).collect()
    found, seen, text = [], set(), " " + re.sub(r"[^a-z0-9]+", " ", question.lower()) + " "
    for row in rows:
        term = " " + re.sub(r"[^a-z0-9]+", " ", row["TERM"]).strip() + " "
        if term.strip() and term in text:
            text = text.replace(term, " | ")
            if row["NAME"] not in seen:
                seen.add(row["NAME"]); found.append(row)
    return found
WIDE = "CASE WHEN s.DECADE < 30 THEN 'under 30' WHEN s.DECADE >= 60 THEN '60 and over' ELSE s.DECADE::VARCHAR || 's' END"
TRIAL = ("WITH s AS (SELECT USUBJID, STUDY_ID, SITE_ID, ARM, SEX, "
         "FLOOR(DATEDIFF('year', BIRTH_DATE, RFSTDTC) / 10) * 10 AS DECADE FROM PHARMA_HOL.RAW_DATA.DM)")
# the same subjects with registry demographics through the private linkage, only for people who agreed to sharing
TRIAL_REGISTRY = ("WITH s AS (SELECT d.USUBJID, d.STUDY_ID, d.SITE_ID, d.ARM, d.SEX, "
                  "FLOOR(DATEDIFF('year', d.BIRTH_DATE, d.RFSTDTC) / 10) * 10 AS DECADE, "
                  "IFF(p.CONSENT_DATA_SHARING, p.COUNTRY_NAME, NULL) AS COUNTRY_NAME, "
                  "IFF(p.CONSENT_DATA_SHARING, COALESCE(p.REGION_NAME, p.COUNTRY_NAME), NULL) AS REGION_NAME, "
                  "IFF(p.CONSENT_DATA_SHARING, CEIL(p.IMD_DECILE / 2), NULL) AS IMD_Q, "
                  "IFF(p.CONSENT_DATA_SHARING, p.ETHNIC_GROUP, NULL) AS ETH "
                  "FROM PHARMA_HOL.RAW_DATA.DM d LEFT JOIN PHARMA_HOL.REGISTRY.LINKAGE l ON l.USUBJID = d.USUBJID "
                  "LEFT JOIN PHARMA_HOL.REGISTRY.REGISTRY_PERSON p ON p.PERSON_ID = l.PERSON_ID)")
REGISTRY = ("WITH s AS (SELECT POOL_ID AS USUBJID, STUDY_ID, SITE_ID, SEX, AGE_BAND AS AGE_TXT, RECRUITED, COUNTRY_NAME, "
            "COALESCE(REGION_NAME, COUNTRY_NAME) AS REGION_NAME, CEIL(IMD_DECILE / 2) AS IMD_Q, ETHNIC_GROUP AS ETH "
            "FROM PHARMA_HOL.REGISTRY.RECRUITMENT_POOL)")
ORDER = ["STUDY_ID", "ARM", "SEX", "AGE_BAND", "SITE_ID", "REGION", "IMD_QUINTILE", "ETHNIC_GROUP", "COMORBIDITY", "AESEV", "VISIT"]


def dim_sql(d, age_level, levels, registry):
    if d == "AGE_BAND":
        if registry:
            return "s.AGE_TXT AS AGE_BAND"
        return (WIDE if age_level == "wide" else "s.DECADE::VARCHAR || 's'") + " AS AGE_BAND"
    if d == "REGION":
        col = "s.COUNTRY_NAME" if levels.get("REGION") == "country" else "s.REGION_NAME"
        return f"COALESCE({col}, 'Not shared') AS REGION"
    if d == "IMD_QUINTILE":
        if levels.get("IMD_QUINTILE") == "two":
            return ("CASE WHEN s.IMD_Q IS NULL THEN 'Not available' WHEN s.IMD_Q <= 2 THEN 'Most deprived 40%' "
                    "ELSE 'Least deprived 60%' END AS IMD_QUINTILE")
        return "IFF(s.IMD_Q IS NULL, 'Not available', 'Q' || s.IMD_Q::VARCHAR) AS IMD_QUINTILE"
    if d == "ETHNIC_GROUP":
        if levels.get("ETHNIC_GROUP") == "two":
            return ("CASE WHEN s.ETH IS NULL THEN 'Not available' WHEN s.ETH = 'WHITE' THEN 'White' "
                    "ELSE 'Ethnic minority groups' END AS ETHNIC_GROUP")
        return "COALESCE(INITCAP(s.ETH), 'Not available') AS ETHNIC_GROUP"
    if d == "COMORBIDITY":
        return (BODY_SYSTEM if levels.get("COMORBIDITY") == "system" else "f.MHDECOD") + " AS COMORBIDITY"
    if d in ("AESEV", "VISIT"):
        return f"f.{d} AS {d}"
    return f"s.{d} AS {d}"


def group_sql(d, age_level, levels, registry):
    return dim_sql(d, age_level, levels, registry).rsplit(" AS ", 1)[0]


def build(measure, dims, age_level, levels, study, min_group, with_value=True):
    join, value, col = MEASURES[measure]
    registry = measure in REGISTRY_MEASURES
    # the trial base is unchanged unless a registry breakdown is asked for, so earlier answers keep their reuse key
    base = REGISTRY if registry else (TRIAL_REGISTRY if REGISTRY_DIMS & set(dims) else TRIAL)
    select = [dim_sql(d, age_level, levels, registry) for d in dims]
    # with_value: True gives the measure, False the distinct people per group, a string that count expression, as K
    select.append(f"{value} AS {col}" if with_value is True else
                  f"{with_value} AS K" if isinstance(with_value, str) else "COUNT(DISTINCT s.USUBJID) AS K")
    where = f"WHERE s.STUDY_ID = '{study}'" if study != "ALL" else ""
    group = ("GROUP BY " + ", ".join(group_sql(d, age_level, levels, registry) for d in dims)) if dims else ""
    having = f"HAVING COUNT(DISTINCT s.USUBJID) >= {int(min_group)}" if with_value is True else ""
    order = ("ORDER BY " + ", ".join(d for d in dims)) if (dims and with_value is True) else ""
    return " ".join(p for p in [base, "SELECT", ", ".join(select), "FROM s", join, where, group, having, order] if p)


def as_obj(v, default):
    if v is None:
        return default
    return json.loads(v) if isinstance(v, str) else v


# measure pairs a partner can combine: subjects minus subjects with an adverse event leaves those without one, and a
# recruitment rate times the eligible count gives the number recruited
PAIRS = {frozenset({"subjects", "ae_subjects"}): "subjects minus subjects with an adverse event",
         frozenset({"subjects", "subjects_with_condition"}): "subjects minus subjects with a comorbidity",
         frozenset({"eligible_people", "recruited_vs_eligible"}): "the recruitment rate times the eligible count"}


def differencing(session, partner_role, revise_id, measure, dims, age_level, levels, study, min_group, steward):
    """Earlier approved answers for this partner that, combined with this one, isolate a group smaller than min_group:
    the same answer for all studies and for one study, or a measure pair in PAIRS, with the same breakdowns.
    In a multi-user lab each attendee is a steward practising on the same two partners, so only the answers this
    steward approved count: another attendee's approvals don't change what this attendee sees."""
    mine = " AND DECIDED_BY = ?" if multi_user(session) else ""
    rows = session.sql("SELECT REQUEST_ID, SPEC, FINAL_BREAKDOWNS, AGE_LEVEL FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE PARTNER_ROLE = ? "
                       "AND STATUS = 'APPROVED' AND COALESCE(KIND, 'answer') = 'answer' AND REQUEST_ID <> ?" + mine,
                       params=[partner_role, int(revise_id or -1)] + ([steward] if mine else [])).collect()
    used = {k: v for k, v in levels.items() if k in dims}
    on = " AND ".join(f"a.{d} = b.{d}" for d in dims) or "TRUE"
    small = f"BETWEEN 1 AND {int(min_group) - 1}"
    found = []
    for p in rows:
        ps, pdims = as_obj(p["SPEC"], {}), as_obj(p["FINAL_BREAKDOWNS"], [])
        pm, p_study = ps.get("measure"), ps.get("study_id", "ALL")
        if sorted(pdims) != sorted(dims) or (p["AGE_LEVEL"] or "none") != age_level or (ps.get("levels") or {}) != used:
            continue
        pair = PAIRS.get(frozenset({pm, measure}))
        if pm == measure and measure not in REGISTRY_MEASURES and p_study != study and "ALL" in (p_study, study):
            one = study if study != "ALL" else p_study
            x = build(measure, dims, age_level, levels, "ALL", min_group, with_value=False)
            y = build(measure, dims, age_level, levels, one, min_group, with_value=False)
            q, how = f"SELECT COUNT_IF(a.K - COALESCE(b.K, 0) {small}) AS N FROM ({x}) a LEFT JOIN ({y}) b ON {on}", "all studies minus one study"
        elif pair and ({"ae_subjects", "subjects_with_condition"} & {pm, measure}) and p_study == study:
            other = "ae_subjects" if "ae_subjects" in (pm, measure) else "subjects_with_condition"
            x = build("subjects", dims, age_level, levels, study, min_group, with_value=False)
            y = build(other, dims, age_level, levels, study, min_group, with_value=False)
            q, how = f"SELECT COUNT_IF(a.K - COALESCE(b.K, 0) {small}) AS N FROM ({x}) a LEFT JOIN ({y}) b ON {on}", pair
        elif pair and "recruited_vs_eligible" in (pm, measure):
            x = build("eligible_people", dims, age_level, levels, "ALL", min_group, with_value="COUNT_IF(s.RECRUITED)")
            q, how = f"SELECT COUNT_IF(a.K {small}) AS N FROM ({x}) a", pair
        else:
            continue
        n = session.sql(q).collect()[0]["N"]
        if n:
            found.append((p["REQUEST_ID"], n, how))
    return found


def who(session, steward):
    """The person working the request: the Lab Companion's signed-in user, or whoever called."""
    return (steward or "").strip().upper()[:255] or session.sql("SELECT CURRENT_USER() AS U").collect()[0]["U"]


def multi_user(session):
    rows = session.sql("SELECT MAX(VALUE) AS V FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY = 'LAB_MODE'").collect()
    return bool(rows) and rows[0]["V"] == "MULTI"


def submit(session, partner_role, channel, question, steward_spec=None, revise_id=None, steward=None):
    steward = who(session, steward)
    rules = session.sql("SELECT PARTNER_LABEL, ALLOWED_MEASURES, ALLOWED_BREAKDOWNS, MIN_GROUP, REGISTRY_MIN_GROUP, MAX_QUASI "
                        "FROM PHARMA_HOL.LAB.REQUEST_RULES WHERE PARTNER_ROLE = ?", params=[partner_role]).collect()
    if not rules:
        return {"error": f"No request rules for {partner_role}"}
    if revise_id is not None:
        old = session.sql("SELECT QUESTION, CHANNEL, STATUS, KIND FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE REQUEST_ID = ? AND PARTNER_ROLE = ?",
                          params=[int(revise_id), partner_role]).collect()
        if not old:
            return {"error": f"No request {revise_id} for {partner_role}"}
        if old[0]["KIND"] == "product":
            return {"error": "A data product request can't be revised: approve or reject it"}
        if old[0]["STATUS"] not in ("PENDING_APPROVAL", "CANNOT_ANSWER"):
            return {"error": f"Request {revise_id} is {old[0]['STATUS']}; only open requests can be revised"}
        if not isinstance(steward_spec, (dict, str)):
            return {"error": "A revision needs a spec"}
        question, channel = old[0]["QUESTION"], old[0]["CHANNEL"]
    if channel not in ("portal", "phone"):
        return {"error": "Channel must be portal or phone"}
    question = (question or "").strip()[:1000]
    if len(question) < 8:
        return {"error": "Ask a question in a sentence or two"}
    r = rules[0]
    allowed_m = json.loads(r["ALLOWED_MEASURES"])
    allowed_d = json.loads(r["ALLOWED_BREAKDOWNS"])
    max_quasi = int(r["MAX_QUASI"] or 3)
    studies = [row["STUDY_ID"] for row in session.sql("SELECT STUDY_ID FROM PHARMA_HOL.RAW_DATA.STUDY ORDER BY 1").collect()]
    trace = []   # one entry per rule check: {step, result: pass|change|stop, detail}
    load_body_system(session)

    # 0. words the research ontology knows, so "heart problems" reaches the AI as the body system it means
    terms, hints = understood_terms(session, question, steward), []
    for t in terms:
        if t["NAME"] in SYSTEMS:
            hints.append(f"'{t['TERM']}' means the body system {t['NAME']}: measure subjects_with_condition, breakdown COMORBIDITY")
        elif t["BODY_SYSTEM"]:
            hints.append(f"'{t['TERM']}' means the condition {t['NAME']} ({t['BODY_SYSTEM']}): breakdown COMORBIDITY")
        elif t["REQUEST_KEY"]:
            hints.append(f"'{t['TERM']}' means {t['NAME']}: {t['REQUEST_KEY']}")
        else:
            hints.append(f"'{t['TERM']}' means {t['NAME']} ({t['KIND']})")
    trace.append({"step": "terms", "result": "pass", "detail": ("Ontology terms: " + "; ".join(hints) + ".") if hints
                  else "No ontology terms in the question."})

    if isinstance(steward_spec, (dict, str)):
        # 1. a steward chose the spec from the catalogue; no AI
        spec = json.loads(steward_spec) if isinstance(steward_spec, str) else dict(steward_spec)
        spec.setdefault("purpose", "Revised by the data steward")
        trace.append({"step": "understand", "result": "change", "detail": "Spec chosen by the data steward from the catalogue."})
    else:
        # 1. what the AI understood, chosen from the catalogue only
        catalogue = "; ".join(f"{k} = {v}" for k, v in MEASURE_TEXT.items())
        prompt = ("You turn a research partner's question about clinical trial data or the research registry into a request spec. "
                  f"Measures: {catalogue}. If the question asks for anything else (individual records, names, dates, "
                  "contact details, postcodes, free-text fields), use measure 'unsupported'. Breakdowns: STUDY_ID, ARM (treatment arm), "
                  "SEX, AGE_BAND, SITE_ID (trial site), REGION (region of residence), IMD_QUINTILE (area deprivation), "
                  "ETHNIC_GROUP (ethnic group), COMORBIDITY (which long-term condition), AESEV (adverse event severity), VISIT (lab visit). "
                  f"Studies: {', '.join(studies)}, or ALL if no study is named. purpose: one short sentence. "
                  + ("What the research ontology says the question's words mean: " + "; ".join(hints) + ". " if hints else "") +
                  f"Question: {question}")
        schema = {"type": "object", "properties": {
            "measure": {"type": "string", "enum": list(MEASURES) + ["unsupported"]},
            "breakdowns": {"type": "array", "items": {"type": "string", "enum": ORDER}},
            "study_id": {"type": "string", "enum": studies + ["ALL"]},
            "purpose": {"type": "string"}},
            "required": ["measure", "breakdowns", "study_id", "purpose"]}
        raw = session.sql("SELECT AI_COMPLETE(model => ?, prompt => ?, response_format => PARSE_JSON(?)) AS R",
                          params=[MODEL, prompt, json.dumps({"type": "json", "schema": schema})]).collect()[0]["R"]
        spec = json.loads(raw) if isinstance(raw, str) else raw
        trace.append({"step": "understand", "result": "pass", "detail": f"AI read the question as {spec.get('measure')}."})
    measure, study = spec.get("measure"), spec.get("study_id", "ALL")
    asked = [d for d in ORDER if d in (spec.get("breakdowns") or [])]
    registry = measure in REGISTRY_MEASURES
    min_group = int((r["REGISTRY_MIN_GROUP"] or 10) if registry else r["MIN_GROUP"])

    notes, status, dims, age_level, smallest, groups, preview, sql = [], "PENDING_APPROVAL", [], "none", None, 0, [], None
    levels = {"REGION": "region", "IMD_QUINTILE": "quintile", "ETHNIC_GROUP": "group", "COMORBIDITY": "condition"}
    if any(t["NAME"] in SYSTEMS for t in terms):
        levels["COMORBIDITY"] = "system"   # the partner asked in body systems, so answer in them
    needs_reason = []
    if measure not in MEASURES or study not in studies + ["ALL"]:
        status = "CANNOT_ANSWER"
        notes.append("The question asks for something outside the request catalogue (counts and means by approved breakdowns only).")
        trace.append({"step": "catalogue", "result": "stop", "detail": "Not a catalogue measure: no row-level data, names, dates or contact details."})
    elif measure not in allowed_m:
        status = "CANNOT_ANSWER"
        notes.append(f"{MEASURE_TEXT[measure]} is not allowed for this partner.")
        trace.append({"step": "catalogue", "result": "pass", "detail": MEASURE_TEXT[measure]})
        trace.append({"step": "measure", "result": "stop", "detail": f"{measure} is not in this partner's allowed measures."})
    else:
        trace.append({"step": "catalogue", "result": "pass", "detail": MEASURE_TEXT[measure]})
        trace.append({"step": "measure", "result": "pass", "detail": f"{measure} is allowed for this partner."})
        # 2. the rules: drop what this partner or this measure can't have
        dropped_partner, dropped_fit = [], []
        for d in asked:
            if d not in allowed_d:
                dropped_partner.append(d); notes.append(f"{d} removed: not allowed for this partner.")
            elif (d in ONLY_WITH and measure not in ONLY_WITH[d]) or (registry and d in NOT_FOR_REGISTRY):
                dropped_fit.append(d); notes.append(f"{d} removed: it doesn't apply to {MEASURE_TEXT[measure]}.")
            else:
                dims.append(d)
        trace.append({"step": "breakdowns", "result": "change" if dropped_partner else "pass",
                      "detail": f"Removed {', '.join(dropped_partner)}." if dropped_partner else "All asked breakdowns are allowed."})
        trace.append({"step": "fit", "result": "change" if dropped_fit else "pass",
                      "detail": f"Removed {', '.join(dropped_fit)}." if dropped_fit else "Every breakdown applies to the measure."})
        # 3. at most max_quasi quasi-identifiers in one answer: drop the most identifying first
        dropped_q = []
        while sum(d in QUASI for d in dims) > max_quasi:
            d = next(q for q in QUASI if q in dims)
            dims.remove(d); dropped_q.append(d)
        if dropped_q:
            notes.append(f"{', '.join(dropped_q)} removed: at most {max_quasi} breakdowns that describe people (sex, age, place, deprivation, ethnic group) in one answer.")
        trace.append({"step": "quasi", "result": "change" if dropped_q else "pass",
                      "detail": f"Removed {', '.join(dropped_q)}: over the limit of {max_quasi}." if dropped_q
                      else f"{sum(d in QUASI for d in dims)} of at most {max_quasi} breakdowns describe people."})
        age_level = "decade" if "AGE_BAND" in dims else "none"
        # registry demographics (region, deprivation, ethnic group) need the registry's bigger groups, on trial answers too
        if REGISTRY_DIMS & set(dims) and not registry:
            min_group = max(min_group, int(r["REGISTRY_MIN_GROUP"] or 10))
            notes.append(f"Registry breakdowns need at least {min_group} people in every group.")
        # 4. coarsen until every group holds at least min_group people
        coarsened = []
        while True:
            check = build(measure, dims, age_level, levels, study, min_group, with_value=False)
            stats = session.sql(f"SELECT MIN(K) AS MN, COUNT_IF(K < {min_group}) AS SMALL, COUNT(*) AS N FROM ({check})").collect()[0]
            smallest, small, groups = stats["MN"], stats["SMALL"], stats["N"]
            if smallest is not None and smallest >= min_group:
                break
            if "AGE_BAND" in dims and age_level == "decade" and not registry:
                age_level = "wide"; msg = "Age band widened to under 30, 30s, 40s, 50s, 60 and over"
            elif "ETHNIC_GROUP" in dims and levels["ETHNIC_GROUP"] == "group":
                levels["ETHNIC_GROUP"] = "two"; msg = "Ethnic group merged into White and ethnic minority groups"
            elif "COMORBIDITY" in dims and levels["COMORBIDITY"] == "condition":
                levels["COMORBIDITY"] = "system"; msg = "Conditions merged into body systems"
            elif "REGION" in dims and levels["REGION"] == "region":
                levels["REGION"] = "country"; msg = "Region widened to country"
            elif "IMD_QUINTILE" in dims and levels["IMD_QUINTILE"] == "quintile":
                levels["IMD_QUINTILE"] = "two"; msg = "Deprivation merged into the most deprived 40% and the rest"
            elif "SITE_ID" in dims:
                dims.remove("SITE_ID"); msg = "Site removed"
            elif "VISIT" in dims:
                dims.remove("VISIT"); msg = "Visit removed"
            elif "ETHNIC_GROUP" in dims:
                dims.remove("ETHNIC_GROUP"); msg = "Ethnic group removed"
            elif "COMORBIDITY" in dims:
                dims.remove("COMORBIDITY"); msg = "Condition breakdown removed"
            elif "REGION" in dims:
                dims.remove("REGION"); msg = "Region removed"
            elif "IMD_QUINTILE" in dims:
                dims.remove("IMD_QUINTILE"); msg = "Deprivation removed"
            elif "AGE_BAND" in dims:
                dims.remove("AGE_BAND"); age_level = "none"; msg = "Age band removed"
            elif "SEX" in dims:
                dims.remove("SEX"); msg = "Sex removed"
            elif "AESEV" in dims:
                dims.remove("AESEV"); msg = "Severity removed"
            elif "ARM" in dims:
                dims.remove("ARM"); msg = "Arm removed"
            elif "STUDY_ID" in dims:
                dims.remove("STUDY_ID"); msg = "Study breakdown removed"
            else:
                status = "CANNOT_ANSWER"
                notes.append(f"Even the total covers fewer than {min_group} people, so it can't be shared safely.")
                trace.append({"step": "small", "result": "stop", "detail": f"Even the total has fewer than {min_group} people."})
                break
            notes.append(f"{msg}: {small} groups had fewer than {min_group} people.")
            coarsened.append(f"{msg} ({small} small groups)")
        if status == "PENDING_APPROVAL":
            trace.append({"step": "small", "result": "change" if coarsened else "pass",
                          "detail": "; ".join(coarsened) if coarsened else f"Every group holds at least {min_group} people."})
            # 5. special category data: allowed, but a steward must record why
            special = [SPECIAL[d] for d in dims if d in SPECIAL]
            if special:
                needs_reason.append("special category data (" + ", ".join(special) + ")")
                notes.append("This answer includes special category data (" + ", ".join(special) + "): the steward must record a reason to approve.")
            trace.append({"step": "special", "result": "change" if special else "pass",
                          "detail": "Includes " + " and ".join(special) + ", special category data: approval needs a recorded reason." if special
                          else "No special category breakdowns."})
            # 6. differencing: does this answer, with one the partner already holds, expose a small group?
            risky = differencing(session, partner_role, revise_id, measure, dims, age_level, levels, study, min_group, steward)
            if risky:
                needs_reason.append("a differencing risk")
                for rid_, n, how in risky:
                    notes.append(f"With request {rid_} ({how}), {n} groups come to fewer than {min_group} people.")
            trace.append({"step": "differencing", "result": "change" if risky else "pass",
                          "detail": ("; ".join(f"With request {x} ({how}), {n} groups come to fewer than {min_group} people" for x, n, how in risky)
                                     + ". Approval needs a recorded reason.")
                          if risky else "No answer this partner already holds combines with this one to expose a small group."})
            if not notes:
                notes.append(f"No changes needed: every group holds at least {min_group} people.")
            sql = build(measure, dims, age_level, levels, study, min_group)
            preview = [row.as_dict() for row in session.sql(f"SELECT * FROM ({sql}) LIMIT 20").collect()]
            trace.append({"step": "approval", "result": "pass", "detail": f"{groups} groups, smallest {smallest}. Waiting for a steward."})
    spec["levels"] = {k: v for k, v in levels.items() if k in dims}
    spec["needs_reason"] = needs_reason

    vals = [json.dumps(spec), json.dumps(dims), age_level, json.dumps(notes), "" if smallest is None else str(smallest), groups,
            json.dumps(preview, default=str), sql, status, json.dumps(trace)]
    if revise_id is not None:
        rid = int(revise_id)
        session.sql(
            "UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET SPEC = PARSE_JSON(?), FINAL_BREAKDOWNS = PARSE_JSON(?), AGE_LEVEL = ?, "
            "RULE_NOTES = PARSE_JSON(?), SMALLEST_GROUP = TRY_TO_NUMBER(?), GROUPS_RETURNED = ?, PREVIEW = PARSE_JSON(?), "
            "BUILD_SQL = ?, STATUS = ?, RULE_TRACE = PARSE_JSON(?), REVISED_BY = ? WHERE REQUEST_ID = ?",
            params=vals + [steward, rid]).collect()
    else:
        # readable ids (1, 2, 3) for the lab; a sequence caches ahead and jumps by 100
        rid = session.sql("SELECT COALESCE(MAX(REQUEST_ID), 0) + 1 AS ID FROM PHARMA_HOL.LAB.DATA_REQUESTS").collect()[0]["ID"]
        session.sql(
            "INSERT INTO PHARMA_HOL.LAB.DATA_REQUESTS (REQUEST_ID, PARTNER_ROLE, CHANNEL, QUESTION, LOGGED_BY, SUBMITTED_AT, SPEC, "
            "FINAL_BREAKDOWNS, AGE_LEVEL, RULE_NOTES, SMALLEST_GROUP, GROUPS_RETURNED, PREVIEW, BUILD_SQL, STATUS, RULE_TRACE) "
            "SELECT ?, ?, ?, ?, ?, CURRENT_TIMESTAMP(), PARSE_JSON(?), PARSE_JSON(?), ?, PARSE_JSON(?), "
            "TRY_TO_NUMBER(?), ?, PARSE_JSON(?), ?, ?, PARSE_JSON(?)",
            params=[rid, partner_role, channel, question, steward] + vals).collect()
    return {"request_id": rid, "status": status, "spec": spec, "breakdowns": dims, "age_level": age_level,
            "notes": notes, "smallest_group": smallest, "groups": groups, "preview": preview[:5], "trace": trace}
$$;

-- Approve, reject or revoke a request. An answer request reuses a matching answer table or builds one; a product request
-- grants an existing table. Revoke and expire take the grant back and leave the table for the clean-up task.
DROP PROCEDURE IF EXISTS PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(NUMBER, VARCHAR, NUMBER, VARCHAR);
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(REQUEST_ID NUMBER, ACTION VARCHAR, DAYS NUMBER, REASON VARCHAR,
    STEWARD VARCHAR DEFAULT NULL)
RETURNS VARIANT
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'decide'
COMMENT = 'Partner data requests: approve (reuse or build an answer table, or grant an existing product), reject or revoke'
EXECUTE AS OWNER
AS
$$
import hashlib
import json
import re

FQN = re.compile(r"[A-Z0-9_]+\.[A-Z0-9_]+\.[A-Z0-9_]+")


def table_kind(session, fqn):
    """The GRANT object type for a table, or None when it doesn't exist."""
    db, schema, name = fqn.split(".")
    rows = session.sql(f"SELECT IS_DYNAMIC, IS_ICEBERG FROM {db}.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
                       params=[schema, name]).collect()
    if not rows:
        return None
    if rows[0]["IS_DYNAMIC"] == "YES":
        return "DYNAMIC TABLE"
    return "ICEBERG TABLE" if rows[0]["IS_ICEBERG"] == "YES" else "TABLE"


def give(session, fqn, kind, role):
    """Grant SELECT. True when this call made the grant, False when the role already held it."""
    held = session.sql(f"SHOW GRANTS ON {kind} {fqn}").collect()
    if any(g["grantee_name"] == role and g["privilege"] == "SELECT" for g in held):
        return False
    session.sql(f"GRANT SELECT ON {kind} {fqn} TO ROLE {role}").collect()
    return True


def take_back(session, request_id, r):
    """Release the grant this request holds. It is revoked only if this request made it and no other approved request for the
    same role and table still needs it; if one does, ownership of the grant passes to that request."""
    fqn, role = r["TABLE_NAME"], r["PARTNER_ROLE"]
    if not fqn or not FQN.fullmatch(fqn):
        return
    others = session.sql("SELECT REQUEST_ID FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE STATUS = 'APPROVED' AND TABLE_NAME = ? "
                         "AND PARTNER_ROLE = ? AND REQUEST_ID <> ? ORDER BY REQUEST_ID", params=[fqn, role, int(request_id)]).collect()
    if others:
        if r["GRANTED_HERE"]:
            session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET GRANTED_HERE = TRUE WHERE REQUEST_ID = ?",
                        params=[int(others[0]["REQUEST_ID"])]).collect()
        return
    kind = table_kind(session, fqn)
    if kind and r["GRANTED_HERE"]:
        session.sql(f"REVOKE SELECT ON {kind} {fqn} FROM ROLE {role}").collect()
    if kind == "DYNAMIC TABLE" and (r["KIND"] or "answer") == "answer":
        # nobody holds this answer now: stop refreshing it until it is shared again or cleaned up
        still_used = session.sql("SELECT 1 FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE STATUS = 'APPROVED' AND TABLE_NAME = ? AND REQUEST_ID <> ?",
                                 params=[fqn, int(request_id)]).collect()
        if not still_used:
            try:
                session.sql(f"ALTER DYNAMIC TABLE {fqn} SUSPEND").collect()
            except Exception:
                pass


def decide(session, request_id, action, days, reason, steward=None):
    steward = (steward or "").strip().upper()[:255] or session.sql("SELECT CURRENT_USER() AS U").collect()[0]["U"]
    rows = session.sql("SELECT r.*, q.MAX_DAYS FROM PHARMA_HOL.LAB.DATA_REQUESTS r JOIN PHARMA_HOL.LAB.REQUEST_RULES q "
                       "ON q.PARTNER_ROLE = r.PARTNER_ROLE WHERE r.REQUEST_ID = ?", params=[int(request_id)]).collect()
    if not rows:
        return {"error": f"No request {request_id}"}
    r = rows[0]
    action = (action or "").lower()
    role = r["PARTNER_ROLE"]
    kind = r["KIND"] or "answer"
    if not re.fullmatch(r"[A-Z_]+", role):
        return {"error": "Unexpected partner role"}
    if action == "approve":
        if r["STATUS"] != "PENDING_APPROVAL":
            return {"error": f"Request {request_id} is {r['STATUS']}, not waiting for approval"}
        spec = r["SPEC"]
        spec = json.loads(spec) if isinstance(spec, str) else (spec or {})
        if spec.get("needs_reason") and not (reason or "").strip():
            return {"error": "This answer includes " + " and ".join(spec["needs_reason"]) + ": give a reason to approve it"}
        days = max(1, min(int(days or 7), int(r["MAX_DAYS"])))
        reused = False
        if kind == "product":
            table = r["TABLE_NAME"]
            allowed = session.sql("SELECT COUNT(*) AS N FROM PHARMA_HOL.LAB.SHAREABLE_PRODUCTS WHERE TABLE_NAME = ? "
                                  "AND ARRAY_CONTAINS(TO_VARIANT(?), PARTNER_ROLES)", params=[table, role]).collect()[0]["N"]
            gkind = table_kind(session, table) if table and FQN.fullmatch(table) else None
            if not allowed or not gkind:
                return {"error": "That data product isn't available to this partner"}
            made = give(session, table, gkind, role)
        else:
            key = hashlib.sha256(r["BUILD_SQL"].encode()).hexdigest()
            reg = session.sql("SELECT TABLE_NAME FROM PHARMA_HOL.LAB.ANSWER_TABLES WHERE SPEC_KEY = ?", params=[key]).collect()
            table = reg[0]["TABLE_NAME"] if reg and FQN.fullmatch(reg[0]["TABLE_NAME"]) and table_kind(session, reg[0]["TABLE_NAME"]) else None
            reused = table is not None
            if reused:
                try:
                    session.sql(f"ALTER DYNAMIC TABLE {table} RESUME").collect()
                except Exception:
                    pass
            else:
                table = f"PHARMA_HOL.PARTNER_PRODUCTS.REQ_{int(request_id):04d}"
                session.sql(f"CREATE OR REPLACE DYNAMIC ICEBERG TABLE {table} TARGET_LAG = '1 hour' WAREHOUSE = PHARMA_WH "
                            f"CATALOG = 'SNOWFLAKE' COMMENT = 'Partner data request {int(request_id)} for {role}' "
                            f"AS {r['BUILD_SQL']}").collect()
                session.sql("DELETE FROM PHARMA_HOL.LAB.ANSWER_TABLES WHERE TABLE_NAME = ? OR SPEC_KEY = ?", params=[table, key]).collect()
                session.sql("INSERT INTO PHARMA_HOL.LAB.ANSWER_TABLES (TABLE_NAME, SPEC_KEY, BUILD_SQL, CREATED_AT) "
                            "SELECT ?, ?, ?, CURRENT_TIMESTAMP()", params=[table, key, r["BUILD_SQL"]]).collect()
            made = give(session, table, "DYNAMIC TABLE", role)
        session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET STATUS = 'APPROVED', TABLE_NAME = ?, GRANTED_HERE = ?, DECIDED_BY = ?, "
                    "DECIDED_AT = CURRENT_TIMESTAMP(), DECISION_REASON = ?, DAYS = ?, EXPIRES_AT = DATEADD(day, ?, CURRENT_TIMESTAMP()) "
                    "WHERE REQUEST_ID = ?", params=[table, made, steward, reason or "", days, days, int(request_id)]).collect()
        return {"request_id": request_id, "status": "APPROVED", "table": table, "days": days, "reused": reused, "kind": kind}
    if action == "reject":
        if r["STATUS"] not in ("PENDING_APPROVAL", "CANNOT_ANSWER"):
            return {"error": f"Request {request_id} is {r['STATUS']}"}
        if not (reason or "").strip():
            return {"error": "Give a reason, so the partner knows why"}
        session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET STATUS = 'REJECTED', DECIDED_BY = ?, "
                    "DECIDED_AT = CURRENT_TIMESTAMP(), DECISION_REASON = ? WHERE REQUEST_ID = ?", params=[steward, reason, int(request_id)]).collect()
        return {"request_id": request_id, "status": "REJECTED"}
    if action in ("revoke", "expire"):
        if r["STATUS"] != "APPROVED":
            return {"error": f"Request {request_id} is {r['STATUS']}, not approved"}
        take_back(session, request_id, r)
        status = "REVOKED" if action == "revoke" else "EXPIRED"
        session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET STATUS = ?, DECISION_REASON = COALESCE(NULLIF(?, ''), DECISION_REASON) "
                    "WHERE REQUEST_ID = ?", params=[status, reason or "", int(request_id)]).collect()
        return {"request_id": request_id, "status": status}
    return {"error": "Action must be approve, reject or revoke"}
$$;

-- End the approved requests past their end date. An answer's grant is taken back and its table is left for the clean-up task.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.EXPIRE_DATA_REQUESTS()
RETURNS VARCHAR
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    n INTEGER DEFAULT 0;
    c CURSOR FOR SELECT REQUEST_ID FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE STATUS = 'APPROVED' AND EXPIRES_AT <= CURRENT_TIMESTAMP();
BEGIN
    FOR r IN c DO
        LET rid NUMBER := r.REQUEST_ID;
        CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(:rid, 'expire', NULL, 'Expired');
        n := n + 1;
    END FOR;
    RETURN 'Expired ' || n || ' request(s)';
END;
$$;

CREATE OR REPLACE TASK PHARMA_HOL.LAB.EXPIRE_DATA_REQUESTS_TASK
  WAREHOUSE = PHARMA_WH SCHEDULE = '60 MINUTE'
  COMMENT = 'Drops the tables of partner data requests past their end date'
AS CALL PHARMA_HOL.LAB.EXPIRE_DATA_REQUESTS();
ALTER TASK PHARMA_HOL.LAB.EXPIRE_DATA_REQUESTS_TASK RESUME;

-- The partner console asks as partner A, through the console's own service session; it can only submit and list.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.PARTNER_SUBMIT_REQUEST(QUESTION VARCHAR)
RETURNS VARIANT
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    res VARIANT;
BEGIN
    CALL PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST('PARTNER_READER', 'portal', :QUESTION) INTO :res;
    RETURN res;
END;
$$;
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.PARTNER_MY_REQUESTS()
RETURNS TABLE (REQUEST_ID NUMBER, SUBMITTED_AT VARCHAR, CHANNEL VARCHAR, QUESTION VARCHAR, STATUS VARCHAR, TABLE_NAME VARCHAR,
               EXPIRES_AT VARCHAR, DECISION_REASON VARCHAR, RULE_NOTES VARIANT)
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    res RESULTSET DEFAULT (SELECT REQUEST_ID, TO_VARCHAR(SUBMITTED_AT, 'YYYY-MM-DD HH24:MI'), CHANNEL, QUESTION, STATUS,
                                  REPLACE(TABLE_NAME, 'PHARMA_HOL.', ''), TO_VARCHAR(EXPIRES_AT, 'YYYY-MM-DD'), DECISION_REASON, RULE_NOTES
                           FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE PARTNER_ROLE = 'PARTNER_READER' ORDER BY REQUEST_ID DESC LIMIT 20);
BEGIN
    RETURN TABLE(res);
END;
$$;

-- The partner console's APIs tab: the approved APIs for partner A, with the breakdowns each one allows.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.PARTNER_LIST_APIS()
RETURNS TABLE (API_NAME VARCHAR, DESCRIPTION VARCHAR, MEASURE VARCHAR, BREAKDOWNS ARRAY)
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    res RESULTSET DEFAULT (SELECT API_NAME, DESCRIPTION, MEASURE, BREAKDOWNS FROM PHARMA_HOL.LAB.PARTNER_APIS
                           WHERE PARTNER_ROLE = 'PARTNER_READER' AND STATUS = 'approved' ORDER BY API_NAME);
BEGIN
    RETURN TABLE(res);
END;
$$;

-- The partner console's Data products section: existing governed tables partner A can ask for access to, with the latest request.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.PARTNER_LIST_PRODUCTS()
RETURNS TABLE (PRODUCT_NAME VARCHAR, DESCRIPTION VARCHAR, TABLE_NAME VARCHAR, STATUS VARCHAR, EXPIRES_AT VARCHAR)
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    res RESULTSET DEFAULT (
        SELECT p.PRODUCT_NAME, p.DESCRIPTION, REPLACE(p.TABLE_NAME, 'PHARMA_HOL.', '') AS TABLE_NAME,
               COALESCE(l.STATUS, 'AVAILABLE') AS STATUS, TO_VARCHAR(l.EXPIRES_AT, 'YYYY-MM-DD') AS EXPIRES_AT
        FROM PHARMA_HOL.LAB.SHAREABLE_PRODUCTS p
        JOIN PHARMA_HOL.INFORMATION_SCHEMA.TABLES t ON 'PHARMA_HOL.' || t.TABLE_SCHEMA || '.' || t.TABLE_NAME = p.TABLE_NAME
        LEFT JOIN (SELECT SPEC:product::VARCHAR AS PRODUCT_NAME, STATUS, EXPIRES_AT FROM PHARMA_HOL.LAB.DATA_REQUESTS
                   WHERE KIND = 'product' AND PARTNER_ROLE = 'PARTNER_READER'
                   QUALIFY ROW_NUMBER() OVER (PARTITION BY SPEC:product::VARCHAR ORDER BY REQUEST_ID DESC) = 1) l
               ON l.PRODUCT_NAME = p.PRODUCT_NAME
        WHERE ARRAY_CONTAINS('PARTNER_READER'::VARIANT, p.PARTNER_ROLES)
        ORDER BY p.PRODUCT_NAME);
BEGIN
    RETURN TABLE(res);
END;
$$;

-- Partner A asks for access to an existing product. A steward approves it on the Requests page; nothing is built.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.PARTNER_REQUEST_PRODUCT(PRODUCT_NAME VARCHAR)
RETURNS VARIANT
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    n_ok NUMBER DEFAULT 0;
    n_open NUMBER DEFAULT 0;
    rid NUMBER DEFAULT 0;
BEGIN
    SELECT COUNT(*) INTO :n_ok FROM PHARMA_HOL.LAB.SHAREABLE_PRODUCTS p
      JOIN PHARMA_HOL.INFORMATION_SCHEMA.TABLES t ON 'PHARMA_HOL.' || t.TABLE_SCHEMA || '.' || t.TABLE_NAME = p.TABLE_NAME
      WHERE p.PRODUCT_NAME = :PRODUCT_NAME AND ARRAY_CONTAINS('PARTNER_READER'::VARIANT, p.PARTNER_ROLES);
    IF (n_ok = 0) THEN
        RETURN OBJECT_CONSTRUCT('error', 'That data product is not available to you');
    END IF;
    SELECT COUNT(*) INTO :n_open FROM PHARMA_HOL.LAB.DATA_REQUESTS
      WHERE KIND = 'product' AND PARTNER_ROLE = 'PARTNER_READER' AND SPEC:product::VARCHAR = :PRODUCT_NAME
        AND STATUS IN ('PENDING_APPROVAL', 'APPROVED');
    IF (n_open > 0) THEN
        RETURN OBJECT_CONSTRUCT('error', 'You already have this product, or a request for it is waiting');
    END IF;
    SELECT COALESCE(MAX(REQUEST_ID), 0) + 1 INTO :rid FROM PHARMA_HOL.LAB.DATA_REQUESTS;
    INSERT INTO PHARMA_HOL.LAB.DATA_REQUESTS (REQUEST_ID, PARTNER_ROLE, CHANNEL, QUESTION, LOGGED_BY, SUBMITTED_AT, SPEC, STATUS, TABLE_NAME, KIND)
      SELECT :rid, 'PARTNER_READER', 'portal', 'Access to the data product ' || :PRODUCT_NAME, CURRENT_USER(), CURRENT_TIMESTAMP(),
             OBJECT_CONSTRUCT('product', :PRODUCT_NAME), 'PENDING_APPROVAL', p.TABLE_NAME, 'product'
      FROM PHARMA_HOL.LAB.SHAREABLE_PRODUCTS p WHERE p.PRODUCT_NAME = :PRODUCT_NAME;
    RETURN OBJECT_CONSTRUCT('request_id', :rid, 'status', 'PENDING_APPROVAL');
END;
$$;

-- Drop answer tables nobody uses: no approved request holds the table, it is older than IDLE_DAYS, and no partner has read
-- it in that time. Tables whose reads can't be checked are kept. The daily task calls it.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.CLEAN_UP_ANSWER_TABLES(IDLE_DAYS NUMBER)
RETURNS VARIANT
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'clean'
COMMENT = 'Drops answer tables that no approved request holds and no partner has read for IDLE_DAYS days'
EXECUTE AS OWNER
AS
$$
import re

FQN = re.compile(r"[A-Z0-9_]+\.[A-Z0-9_]+\.[A-Z0-9_]+")


def clean(session, idle_days):
    idle = max(1, int(idle_days or 14))
    candidates = session.sql(
        "SELECT a.TABLE_NAME FROM PHARMA_HOL.LAB.ANSWER_TABLES a WHERE a.CREATED_AT < DATEADD(day, ?, CURRENT_TIMESTAMP()) "
        "AND NOT EXISTS (SELECT 1 FROM PHARMA_HOL.LAB.DATA_REQUESTS r WHERE r.TABLE_NAME = a.TABLE_NAME AND r.STATUS = 'APPROVED')",
        params=[-idle]).collect()
    dropped, kept, skipped = [], 0, []
    for c in candidates:
        name = c["TABLE_NAME"]
        if not FQN.fullmatch(name):
            skipped.append(name)
            continue
        try:
            last = session.sql(
                "SELECT MAX(ah.QUERY_START_TIME) AS T FROM SNOWFLAKE.ACCOUNT_USAGE.ACCESS_HISTORY ah, LATERAL FLATTEN(ah.BASE_OBJECTS_ACCESSED) f "
                "WHERE ah.QUERY_START_TIME > DATEADD(day, ?, CURRENT_TIMESTAMP()) AND f.value:objectName::VARCHAR = ? AND ah.USER_NAME <> 'SYSTEM'",
                params=[-idle, name]).collect()[0]["T"]
        except Exception:
            skipped.append(name)
            continue
        if last is not None:
            kept += 1
            continue
        session.sql(f"DROP DYNAMIC TABLE IF EXISTS {name}").collect()
        session.sql("DELETE FROM PHARMA_HOL.LAB.ANSWER_TABLES WHERE TABLE_NAME = ?", params=[name]).collect()
        dropped.append(name)
    return {"idle_days": idle, "dropped": dropped, "kept_in_use": kept, "skipped": skipped}
$$;

CREATE OR REPLACE TASK PHARMA_HOL.LAB.CLEAN_UP_ANSWER_TABLES_TASK
  WAREHOUSE = PHARMA_WH SCHEDULE = '1440 MINUTE'
  COMMENT = 'Drops answer tables that nobody holds or has read for 14 days'
AS CALL PHARMA_HOL.LAB.CLEAN_UP_ANSWER_TABLES(14);
ALTER TASK PHARMA_HOL.LAB.CLEAN_UP_ANSWER_TABLES_TASK RESUME;

-- The facilitator reset (LOAD_LAB_DATA('RESET')): drop every request table and clear the request log, keeping the rules.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.RESET_DATA_REQUESTS()
RETURNS VARCHAR
LANGUAGE SQL
EXECUTE AS OWNER
AS
$$
DECLARE
    n INTEGER DEFAULT 0;
    c CURSOR FOR SELECT TABLE_NAME FROM PHARMA_HOL.INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = 'PARTNER_PRODUCTS';
    p CURSOR FOR SELECT REQUEST_ID FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE KIND = 'product' AND STATUS = 'APPROVED';
BEGIN
    -- data products are existing tables: give the grants this lab made back, keep the tables
    FOR pr IN p DO
        LET prid NUMBER := pr.REQUEST_ID;
        CALL PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(:prid, 'revoke', NULL, 'Reset');
    END FOR;
    FOR t IN c DO
        LET fqn VARCHAR := 'PHARMA_HOL.PARTNER_PRODUCTS."' || t.TABLE_NAME || '"';
        -- request tables are dynamic tables; DROP TABLE refuses those, so try that first and fall back for anything else
        BEGIN
            EXECUTE IMMEDIATE 'DROP DYNAMIC TABLE IF EXISTS ' || :fqn;
        EXCEPTION
            WHEN OTHER THEN EXECUTE IMMEDIATE 'DROP TABLE IF EXISTS ' || :fqn;
        END;
        n := n + 1;
    END FOR;
    DELETE FROM PHARMA_HOL.LAB.ANSWER_TABLES;
    DELETE FROM PHARMA_HOL.LAB.DATA_REQUESTS;
    RETURN 'Dropped ' || n || ' request table(s) and cleared the request log';
END;
$$;

-- In the lab the attendee plays the data steward, so HOL_PARTICIPANT may submit, log, approve, reject and revoke.
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(VARCHAR, VARCHAR, VARCHAR, VARIANT, NUMBER, VARCHAR) TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(NUMBER, VARCHAR, NUMBER, VARCHAR, VARCHAR) TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.EXPIRE_DATA_REQUESTS() TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.CLEAN_UP_ANSWER_TABLES(NUMBER) TO ROLE HOL_PARTICIPANT;
