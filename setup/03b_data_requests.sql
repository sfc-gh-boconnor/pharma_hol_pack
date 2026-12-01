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
GRANT SELECT ON FUTURE DYNAMIC TABLES IN SCHEMA PHARMA_HOL.PARTNER_PRODUCTS TO ROLE HOL_PARTICIPANT;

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
DELETE FROM PHARMA_HOL.LAB.REQUEST_RULES;
INSERT INTO PHARMA_HOL.LAB.REQUEST_RULES
SELECT 'PARTNER_READER', 'Partner A (analytics partner)',
       ARRAY_CONSTRUCT('subjects', 'ae_events', 'ae_subjects', 'mean_alt', 'consented_samples'),
       ARRAY_CONSTRUCT('STUDY_ID', 'ARM', 'SEX', 'AGE_BAND', 'AESEV', 'VISIT'), 5, 30
UNION ALL
SELECT 'PARTNER_COLLAB', 'Partner B (research collaborator)',
       ARRAY_CONSTRUCT('subjects', 'ae_events', 'ae_subjects', 'mean_alt', 'consented_samples'),
       ARRAY_CONSTRUCT('STUDY_ID', 'ARM', 'SEX', 'AGE_BAND', 'SITE_ID', 'AESEV', 'VISIT'), 5, 30;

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
GRANT SELECT ON TABLE PHARMA_HOL.LAB.DATA_REQUESTS TO ROLE HOL_PARTICIPANT;
GRANT SELECT ON TABLE PHARMA_HOL.LAB.REQUEST_RULES TO ROLE HOL_PARTICIPANT;

-- Submit and evaluate: question -> spec (AI) -> rules and coarsening -> preview. Returns the request as JSON.
-- A steward can also revise a request: pass the request id and a spec chosen from the catalogue (no AI), and the
-- same rules run again on that request.
DROP PROCEDURE IF EXISTS PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(VARCHAR, VARCHAR, VARCHAR);
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(PARTNER_ROLE VARCHAR, CHANNEL VARCHAR, QUESTION VARCHAR,
    SPEC VARIANT DEFAULT NULL, REVISE_ID NUMBER DEFAULT NULL)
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

MODEL = "claude-sonnet-4-5"
MEASURES = {
    # measure: (source join, value expression, value column)
    "subjects":          ("", "COUNT(DISTINCT s.USUBJID)", "SUBJECTS"),
    "ae_events":         ("JOIN PHARMA_HOL.RAW_DATA.AE f ON f.USUBJID = s.USUBJID", "COUNT(*)", "AE_EVENTS"),
    "ae_subjects":       ("JOIN PHARMA_HOL.RAW_DATA.AE f ON f.USUBJID = s.USUBJID", "COUNT(DISTINCT s.USUBJID)", "SUBJECTS_WITH_AE"),
    "mean_alt":          ("JOIN PHARMA_HOL.RAW_DATA.LB f ON f.USUBJID = s.USUBJID AND f.LBTESTCD = 'ALT'", "ROUND(AVG(f.LBSTRESN), 1)", "MEAN_ALT"),
    "consented_samples": ("JOIN PHARMA_HOL.RAW_DATA.BIOSAMPLE f ON f.USUBJID = s.USUBJID AND f.CONSENT_EXTERNAL_SHARING", "COUNT(*)", "CONSENTED_SAMPLES"),
}
MEASURE_TEXT = {
    "subjects": "number of subjects", "ae_events": "number of adverse events",
    "ae_subjects": "number of subjects with at least one adverse event", "mean_alt": "mean ALT (liver enzyme) lab value",
    "consented_samples": "number of biosamples consented for external sharing",
}
# breakdowns that only make sense with a measure's source
ONLY_WITH = {"AESEV": {"ae_events", "ae_subjects"}, "VISIT": {"mean_alt"}}
WIDE = "CASE WHEN s.DECADE < 30 THEN 'under 30' WHEN s.DECADE >= 60 THEN '60 and over' ELSE s.DECADE::VARCHAR || 's' END"
SUBJECTS = ("WITH s AS (SELECT USUBJID, STUDY_ID, SITE_ID, ARM, SEX, "
            "FLOOR(DATEDIFF('year', BIRTH_DATE, RFSTDTC) / 10) * 10 AS DECADE FROM PHARMA_HOL.RAW_DATA.DM)")
ORDER = ["STUDY_ID", "ARM", "SEX", "AGE_BAND", "SITE_ID", "AESEV", "VISIT"]


def dim_sql(d, age_level):
    if d == "AGE_BAND":
        return (WIDE if age_level == "wide" else "s.DECADE::VARCHAR || 's'") + " AS AGE_BAND"
    if d in ("AESEV", "VISIT"):
        return f"f.{d} AS {d}"
    return f"s.{d} AS {d}"


def group_sql(d, age_level):
    return dim_sql(d, age_level).rsplit(" AS ", 1)[0]


def build(measure, dims, age_level, study, min_group, with_value=True):
    join, value, col = MEASURES[measure]
    select = [dim_sql(d, age_level) for d in dims]
    select.append(f"{value} AS {col}" if with_value else "COUNT(DISTINCT s.USUBJID) AS K")
    where = f"WHERE s.STUDY_ID = '{study}'" if study != "ALL" else ""
    group = ("GROUP BY " + ", ".join(group_sql(d, age_level) for d in dims)) if dims else ""
    having = f"HAVING COUNT(DISTINCT s.USUBJID) >= {int(min_group)}" if with_value else ""
    order = ("ORDER BY " + ", ".join(d for d in dims)) if (dims and with_value) else ""
    return " ".join(p for p in [SUBJECTS, "SELECT", ", ".join(select), "FROM s", join, where, group, having, order] if p)


def submit(session, partner_role, channel, question, steward_spec=None, revise_id=None):
    rules = session.sql("SELECT PARTNER_LABEL, ALLOWED_MEASURES, ALLOWED_BREAKDOWNS, MIN_GROUP FROM PHARMA_HOL.LAB.REQUEST_RULES "
                        "WHERE PARTNER_ROLE = ?", params=[partner_role]).collect()
    if not rules:
        return {"error": f"No request rules for {partner_role}"}
    if revise_id is not None:
        old = session.sql("SELECT QUESTION, CHANNEL, STATUS FROM PHARMA_HOL.LAB.DATA_REQUESTS WHERE REQUEST_ID = ? AND PARTNER_ROLE = ?",
                          params=[int(revise_id), partner_role]).collect()
        if not old:
            return {"error": f"No request {revise_id} for {partner_role}"}
        if old[0]["STATUS"] not in ("PENDING_APPROVAL", "CANNOT_ANSWER"):
            return {"error": f"Request {revise_id} is {old[0]['STATUS']}; only open requests can be revised"}
        if steward_spec is None:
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
    min_group = int(r["MIN_GROUP"])
    studies = [row["STUDY_ID"] for row in session.sql("SELECT STUDY_ID FROM PHARMA_HOL.RAW_DATA.STUDY ORDER BY 1").collect()]
    trace = []   # one entry per rule check: {step, result: pass|change|stop, detail}

    if steward_spec is not None:
        # 1. a steward chose the spec from the catalogue; no AI
        spec = json.loads(steward_spec) if isinstance(steward_spec, str) else dict(steward_spec)
        spec.setdefault("purpose", "Revised by the data steward")
        trace.append({"step": "understand", "result": "change", "detail": "Spec chosen by the data steward from the catalogue."})
    else:
        # 1. what the AI understood, chosen from the catalogue only
        catalogue = "; ".join(f"{k} = {v}" for k, v in MEASURE_TEXT.items())
        prompt = ("You turn a research partner's question about clinical trial data into a request spec. "
                  f"Measures: {catalogue}. If the question asks for anything else (individual records, names, dates, "
                  "free-text fields), use measure 'unsupported'. Breakdowns: STUDY_ID, ARM (treatment arm), SEX, AGE_BAND, "
                  "SITE_ID (trial site), AESEV (adverse event severity), VISIT (lab visit). "
                  f"Studies: {', '.join(studies)}, or ALL if no study is named. purpose: one short sentence. "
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

    notes, status, dims, age_level, smallest, groups, preview, sql = [], "PENDING_APPROVAL", [], "none", None, 0, [], None
    if measure not in MEASURES or study not in studies + ["ALL"]:
        status = "CANNOT_ANSWER"
        notes.append("The question asks for something outside the request catalogue (counts and means by approved breakdowns only).")
        trace.append({"step": "catalogue", "result": "stop", "detail": "Not a catalogue measure: no row-level data, names or dates."})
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
            elif d in ONLY_WITH and measure not in ONLY_WITH[d]:
                dropped_fit.append(d); notes.append(f"{d} removed: it doesn't apply to {MEASURE_TEXT[measure]}.")
            else:
                dims.append(d)
        trace.append({"step": "breakdowns", "result": "change" if dropped_partner else "pass",
                      "detail": f"Removed {', '.join(dropped_partner)}." if dropped_partner else "All asked breakdowns are allowed."})
        trace.append({"step": "fit", "result": "change" if dropped_fit else "pass",
                      "detail": f"Removed {', '.join(dropped_fit)}." if dropped_fit else "Every breakdown applies to the measure."})
        age_level = "decade" if "AGE_BAND" in dims else "none"
        # 3. coarsen until every group holds at least min_group subjects
        coarsened = []
        while True:
            check = build(measure, dims, age_level, study, min_group, with_value=False)
            stats = session.sql(f"SELECT MIN(K) AS MN, COUNT_IF(K < {min_group}) AS SMALL, COUNT(*) AS N FROM ({check})").collect()[0]
            smallest, small, groups = stats["MN"], stats["SMALL"], stats["N"]
            if smallest is not None and smallest >= min_group:
                break
            if "AGE_BAND" in dims and age_level == "decade":
                age_level = "wide"; msg = "Age band widened to under 30, 30s, 40s, 50s, 60 and over"
            elif "SITE_ID" in dims:
                dims.remove("SITE_ID"); msg = "Site removed"
            elif "VISIT" in dims:
                dims.remove("VISIT"); msg = "Visit removed"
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
                notes.append(f"Even the total covers fewer than {min_group} subjects, so it can't be shared safely.")
                trace.append({"step": "small", "result": "stop", "detail": f"Even the total has fewer than {min_group} subjects."})
                break
            notes.append(f"{msg}: {small} groups had fewer than {min_group} subjects.")
            coarsened.append(f"{msg} ({small} small groups)")
        if status == "PENDING_APPROVAL":
            trace.append({"step": "small", "result": "change" if coarsened else "pass",
                          "detail": "; ".join(coarsened) if coarsened else f"Every group holds at least {min_group} subjects."})
            if not notes:
                notes.append(f"No changes needed: every group holds at least {min_group} subjects.")
            sql = build(measure, dims, age_level, study, min_group)
            preview = [r.as_dict() for r in session.sql(f"SELECT * FROM ({sql}) LIMIT 20").collect()]
            trace.append({"step": "approval", "result": "pass", "detail": f"{groups} groups, smallest {smallest}. Waiting for a steward."})

    vals = [json.dumps(spec), json.dumps(dims), age_level, json.dumps(notes), "" if smallest is None else str(smallest), groups,
            json.dumps(preview, default=str), sql, status, json.dumps(trace)]
    if revise_id is not None:
        rid = int(revise_id)
        session.sql(
            "UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET SPEC = PARSE_JSON(?), FINAL_BREAKDOWNS = PARSE_JSON(?), AGE_LEVEL = ?, "
            "RULE_NOTES = PARSE_JSON(?), SMALLEST_GROUP = TRY_TO_NUMBER(?), GROUPS_RETURNED = ?, PREVIEW = PARSE_JSON(?), "
            "BUILD_SQL = ?, STATUS = ?, RULE_TRACE = PARSE_JSON(?), REVISED_BY = CURRENT_USER() WHERE REQUEST_ID = ?",
            params=vals + [rid]).collect()
    else:
        # readable ids (1, 2, 3) for the lab; a sequence caches ahead and jumps by 100
        rid = session.sql("SELECT COALESCE(MAX(REQUEST_ID), 0) + 1 AS ID FROM PHARMA_HOL.LAB.DATA_REQUESTS").collect()[0]["ID"]
        session.sql(
            "INSERT INTO PHARMA_HOL.LAB.DATA_REQUESTS (REQUEST_ID, PARTNER_ROLE, CHANNEL, QUESTION, LOGGED_BY, SUBMITTED_AT, SPEC, "
            "FINAL_BREAKDOWNS, AGE_LEVEL, RULE_NOTES, SMALLEST_GROUP, GROUPS_RETURNED, PREVIEW, BUILD_SQL, STATUS, RULE_TRACE) "
            "SELECT ?, ?, ?, ?, CURRENT_USER(), CURRENT_TIMESTAMP(), PARSE_JSON(?), PARSE_JSON(?), ?, PARSE_JSON(?), "
            "TRY_TO_NUMBER(?), ?, PARSE_JSON(?), ?, ?, PARSE_JSON(?)",
            params=[rid, partner_role, channel, question] + vals).collect()
    return {"request_id": rid, "status": status, "spec": spec, "breakdowns": dims, "age_level": age_level,
            "notes": notes, "smallest_group": smallest, "groups": groups, "preview": preview[:5], "trace": trace}
$$;

-- Approve (creates the dynamic Iceberg table and grants it to the partner role), reject, or revoke a request.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(REQUEST_ID NUMBER, ACTION VARCHAR, DAYS NUMBER, REASON VARCHAR)
RETURNS VARIANT
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'decide'
COMMENT = 'Partner data requests: approve (create the expiring dynamic Iceberg table for the partner), reject or revoke'
EXECUTE AS OWNER
AS
$$
import re

def decide(session, request_id, action, days, reason):
    rows = session.sql("SELECT r.*, q.MAX_DAYS FROM PHARMA_HOL.LAB.DATA_REQUESTS r JOIN PHARMA_HOL.LAB.REQUEST_RULES q "
                       "ON q.PARTNER_ROLE = r.PARTNER_ROLE WHERE r.REQUEST_ID = ?", params=[int(request_id)]).collect()
    if not rows:
        return {"error": f"No request {request_id}"}
    r = rows[0]
    action = (action or "").lower()
    role = r["PARTNER_ROLE"]
    if not re.fullmatch(r"[A-Z_]+", role):
        return {"error": "Unexpected partner role"}
    if action == "approve":
        if r["STATUS"] != "PENDING_APPROVAL":
            return {"error": f"Request {request_id} is {r['STATUS']}, not waiting for approval"}
        days = max(1, min(int(days or 7), int(r["MAX_DAYS"])))
        table = f"PHARMA_HOL.PARTNER_PRODUCTS.REQ_{int(request_id):04d}"
        session.sql(f"CREATE OR REPLACE DYNAMIC ICEBERG TABLE {table} TARGET_LAG = '1 hour' WAREHOUSE = PHARMA_WH "
                    f"CATALOG = 'SNOWFLAKE' COMMENT = 'Partner data request {int(request_id)} for {role}, expires in {days} days' "
                    f"AS {r['BUILD_SQL']}").collect()
        session.sql(f"GRANT SELECT ON DYNAMIC TABLE {table} TO ROLE {role}").collect()
        session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET STATUS = 'APPROVED', TABLE_NAME = ?, DECIDED_BY = CURRENT_USER(), "
                    "DECIDED_AT = CURRENT_TIMESTAMP(), DECISION_REASON = ?, DAYS = ?, EXPIRES_AT = DATEADD(day, ?, CURRENT_TIMESTAMP()) "
                    "WHERE REQUEST_ID = ?", params=[table, reason or "", days, days, int(request_id)]).collect()
        return {"request_id": request_id, "status": "APPROVED", "table": table, "days": days}
    if action == "reject":
        if r["STATUS"] not in ("PENDING_APPROVAL", "CANNOT_ANSWER"):
            return {"error": f"Request {request_id} is {r['STATUS']}"}
        if not (reason or "").strip():
            return {"error": "Give a reason, so the partner knows why"}
        session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET STATUS = 'REJECTED', DECIDED_BY = CURRENT_USER(), "
                    "DECIDED_AT = CURRENT_TIMESTAMP(), DECISION_REASON = ? WHERE REQUEST_ID = ?", params=[reason, int(request_id)]).collect()
        return {"request_id": request_id, "status": "REJECTED"}
    if action in ("revoke", "expire"):
        if r["STATUS"] != "APPROVED":
            return {"error": f"Request {request_id} is {r['STATUS']}, not approved"}
        if r["TABLE_NAME"]:
            session.sql(f"DROP DYNAMIC TABLE IF EXISTS {r['TABLE_NAME']}").collect()
        status = "REVOKED" if action == "revoke" else "EXPIRED"
        session.sql("UPDATE PHARMA_HOL.LAB.DATA_REQUESTS SET STATUS = ?, DECISION_REASON = COALESCE(NULLIF(?, ''), DECISION_REASON) "
                    "WHERE REQUEST_ID = ?", params=[status, reason or "", int(request_id)]).collect()
        return {"request_id": request_id, "status": status}
    return {"error": "Action must be approve, reject or revoke"}
$$;

-- Drop the tables of approved requests past their end date. The hourly task calls it.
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
BEGIN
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
    DELETE FROM PHARMA_HOL.LAB.DATA_REQUESTS;
    RETURN 'Dropped ' || n || ' request table(s) and cleared the request log';
END;
$$;

-- In the lab the attendee plays the data steward, so HOL_PARTICIPANT may submit, log, approve, reject and revoke.
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.SUBMIT_DATA_REQUEST(VARCHAR, VARCHAR, VARCHAR, VARIANT, NUMBER) TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.DECIDE_DATA_REQUEST(NUMBER, VARCHAR, NUMBER, VARCHAR) TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON PROCEDURE PHARMA_HOL.LAB.EXPIRE_DATA_REQUESTS() TO ROLE HOL_PARTICIPANT;
