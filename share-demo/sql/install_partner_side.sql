-- The partner side of research sharing, installed from inside the account: no laptop, Docker or local scripts.
-- Creates PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE, which runs the share-demo SQL files from the lab repository
-- with this account's host and region filled in, copies the images from GitHub Container Registry (00_copy_images.sql),
-- issues the partner tokens, starts the partner engine and JupyterLab, and records JupyterLab's address for the
-- Lab Companion (PARTNER_NOTEBOOK_URL). Run as ACCOUNTADMIN once the base lab is READY; safe to run again:
--   CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE();            -- tokens for 14 days, kept if still valid
--   CALL PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE(30, TRUE);    -- new 30-day tokens
CREATE SCHEMA IF NOT EXISTS PHARMA_HOL.SHARE_APPS;

CREATE OR REPLACE PROCEDURE PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE(DAYS NUMBER DEFAULT 14, ROTATE BOOLEAN DEFAULT FALSE)
RETURNS VARCHAR
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'run'
COMMENT = 'Install the partner side of research sharing from the lab repository: identities, tokens, images, engine, JupyterLab'
EXECUTE AS CALLER
AS
$$
import datetime
import time
import uuid

REPO = "@PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/share-demo/sql/"
APPS = "PHARMA_HOL.SHARE_APPS"
IMAGES = {"partner-engine": "v11", "lab-notebook": "v1"}
GHCR = "ghcr.io/sfc-gh-boconnor"
# The Lab Companion's setup progress shows these (LAB.DATA_LOAD_LOG, SCOPE PARTNER, part "Partner side")
STEPS = ["Partner identities, pool and network", "Copy the partner images from GitHub", "Partner tokens and the Spark engine",
         "Partner B", "Partner JupyterLab and notebooks", "Start the partner services", "Test the partner engine"]
LOG = "PHARMA_HOL.LAB.DATA_LOAD_LOG"
PARTNERS = {  # partner: (user, role, secret, status table)
    "a": ("PARTNER_SVC", "PARTNER_READER", "PARTNER_PAT", "PARTNER_PAT_STATUS"),
    "b": ("PARTNER_COLLAB_SVC", "PARTNER_COLLAB", "PARTNER_COLLAB_PAT", "PARTNER_COLLAB_PAT_STATUS"),
}


def plan(session, steps):
    """A new progress run with every step PENDING; replaces the 'scheduled' row install_partner_side_task.sql adds."""
    run_id = "PARTNER_" + uuid.uuid4().hex[:12]
    session.sql(f"DELETE FROM {LOG} WHERE SCOPE = 'PARTNER' AND RUN_ID = 'PARTNER_SCHEDULED'").collect()
    for i, name in enumerate(steps, 1):
        session.sql(f"INSERT INTO {LOG} (RUN_ID, SCOPE, STEP_NO, STEP_TOTAL, STEP_NAME, STATUS) VALUES (?, 'PARTNER', ?, ?, ?, 'PENDING')",
                    params=[run_id, i, len(steps), name]).collect()
    return run_id


def mark(session, run_id, step_no, status, error=None):
    timing = "STARTED_AT = CURRENT_TIMESTAMP()" if status == "RUNNING" else "FINISHED_AT = CURRENT_TIMESTAMP()"
    session.sql(f"UPDATE {LOG} SET STATUS = ?, {timing}, ERROR_MESSAGE = ? WHERE RUN_ID = ? AND STEP_NO = ?",
                params=[status, (error or None) and str(error)[:1000], run_id, step_no]).collect()


def run(session, days, rotate):
    log = []
    say = lambda m: log.append(f"{datetime.datetime.utcnow():%H:%M:%S} {m}")
    one = lambda sql: (session.sql(sql).collect() or [[None]])[0][0]
    days = int(days)
    if not 1 <= days <= 365:
        raise ValueError("DAYS must be between 1 and 365")
    if one("SELECT IS_ROLE_IN_SESSION('ACCOUNTADMIN')") is not True:
        raise RuntimeError("Run INSTALL_PARTNER_SIDE as ACCOUNTADMIN")
    status = one("SELECT STATUS FROM PHARMA_HOL.LAB.SETUP_SUMMARY")
    if status != "READY":
        raise RuntimeError(f"The base lab isn't ready (status {status}); run this once SETUP_SUMMARY shows READY")
    region = one("SELECT CURRENT_REGION()")
    if not region.startswith("AWS_"):
        run_id = plan(session, ["Partner side: not available here (it needs an AWS account)"])
        mark(session, run_id, 1, "RUNNING")
        mark(session, run_id, 1, "DONE")
        return f"Skipped: the partner side needs an AWS account (this one is {region})"
    run_id = plan(session, STEPS)
    current = [0]

    def begin(n):
        if current[0]:
            mark(session, run_id, current[0], "DONE")
        current[0] = n
        mark(session, run_id, n, "RUNNING")

    try:
        result = install(session, days, rotate, region, log, one, begin)
        mark(session, run_id, current[0], "DONE")
        return result
    except Exception as e:
        mark(session, run_id, current[0] or 1, "FAILED", e)
        raise


def install(session, days, rotate, region, log, one, begin):
    say = lambda m: log.append(f"{datetime.datetime.utcnow():%H:%M:%S} {m}")
    host = one("SELECT LOWER(REPLACE(CURRENT_ORGANIZATION_NAME() || '-' || CURRENT_ACCOUNT_NAME(), '_', '-'))") + ".snowflakecomputing.com"
    s3 = region[4:].lower().replace("_", "-")
    say(f"account host {host}, S3 region {s3}")

    def file(name, templated=True):
        using = f" USING (HORIZON_HOST => '{host}', S3_REGION => '{s3}')" if templated else ""
        session.sql(f"EXECUTE IMMEDIATE FROM {REPO}{name}{using}").collect()
        session.sql("USE ROLE ACCOUNTADMIN").collect()
        say(f"ran {name}")

    def exists(kind, name):
        return bool(session.sql(f"SHOW {kind} LIKE '{name}' IN SCHEMA {APPS}").collect())

    def spec_has(service, *needles):
        spec = str(one(f"DESCRIBE SERVICE {APPS}.{service} ->> SELECT \"spec\" FROM $1")).lower()
        return all(n.lower() in spec for n in needles)

    def token(who):
        user, role, secret, table = PARTNERS[who]
        session.sql(f"CREATE TABLE IF NOT EXISTS {APPS}.{table} (TOKEN_NAME VARCHAR, DAYS NUMBER, ISSUED_AT TIMESTAMP_NTZ, EXPIRES_AT TIMESTAMP_NTZ)").collect()
        valid = one(f"SELECT COUNT(*) FROM {APPS}.{table} WHERE EXPIRES_AT > DATEADD(day, 1, CURRENT_TIMESTAMP())")
        if valid and not rotate and exists("SECRETS", secret):
            say(f"partner {who.upper()} already has a token valid for more than a day")
            return False
        name = f"PLAYGROUND_{datetime.datetime.utcnow():%Y%m%d%H%M%S}"
        row = session.sql(f"ALTER USER {user} ADD PAT {name} ROLE_RESTRICTION = '{role}' DAYS_TO_EXPIRY = {days} "
                          f"COMMENT = 'Research playground, {days} days'").collect()[0].as_dict()
        pat = next((v for k, v in row.items() if k.lower() == "token_secret"), None)
        if not pat or "'" in pat:
            raise RuntimeError(f"No usable token came back for {user}; nothing stored")
        session.sql(f"CREATE OR REPLACE SECRET {APPS}.{secret} TYPE = PASSWORD USERNAME = '{user}' PASSWORD = '{pat}' "
                    f"COMMENT = 'Research playground PAT, {days} days'").collect()
        session.sql(f"DELETE FROM {APPS}.{table}").collect()
        session.sql(f"INSERT INTO {APPS}.{table} VALUES ('{name}', {days}, CURRENT_TIMESTAMP(), DATEADD(day, {days}, CURRENT_TIMESTAMP()))").collect()
        session.sql(f"GRANT READ ON SECRET {APPS}.{secret} TO ROLE HOL_ADMIN").collect()
        session.sql(f"GRANT SELECT ON TABLE {APPS}.{table} TO ROLE HOL_ADMIN").collect()
        say(f"issued {name} for partner {who.upper()} ({days} days)")
        return True

    # 1. Identities, pool, network policy and egress
    begin(1)
    session.sql("ALTER GIT REPOSITORY PHARMA_HOL_SETUP.PUBLIC.HOL_REPO FETCH").collect()
    file("01_governance.sql")
    file("02_network_pool_egress.sql")

    # 2. Images from GitHub, only the tags not already here
    begin(2)
    file("00_copy_images.sql", templated=False)
    try:
        have = {(r["image_name"], r["tags"]) for r in session.sql(f"SHOW IMAGES IN IMAGE REPOSITORY {APPS}.PARTNER_IMAGES").collect()}
    except Exception:  # a task's session can't list images (registry login 401); copying again is quick and harmless
        have = set()
    missing = [f"{GHCR}/{name}:{tag}" for name, tag in IMAGES.items() if (name, tag) not in have]
    if missing:
        copied = one("CALL " + APPS + ".COPY_LAB_IMAGES(ARRAY_CONSTRUCT(" + ", ".join(f"'{m}'" for m in missing) + "))")
        say(copied.replace("\n", "; ") if copied else "copied " + ", ".join(missing))
    else:
        say("images already in PARTNER_IMAGES")

    # 3. Tokens and the engine (partner A, then partner B)
    begin(3)
    new_a = token("a")
    if not exists("SERVICES", "PARTNER_ENGINE"):
        file("03_services.sql")
        file("03b_engine_catalog.sql")
    begin(4)
    file("06_partner_b.sql")
    new_b = token("b")
    engine_tag = f"partner-engine:{IMAGES['partner-engine']}"
    if spec_has("PARTNER_ENGINE", "partner_collab_pat", engine_tag):
        if new_a or new_b:  # the engine reads its tokens when it starts
            session.sql(f"ALTER SERVICE {APPS}.PARTNER_ENGINE SUSPEND").collect()
            session.sql(f"ALTER SERVICE {APPS}.PARTNER_ENGINE RESUME").collect()
            say("restarted the engine for the new tokens")
    else:
        file("06b_engine_partner_b.sql")
    file("07_engine_partner_data.sql")

    # 4. JupyterLab with the lab's notebooks
    begin(5)
    notebook_new = not exists("SERVICES", "PARTNER_NOTEBOOK")
    file("08_partner_notebook.sql")
    file("09_partner_services.sql", templated=False)
    if not notebook_new and new_a:
        session.sql(f"ALTER SERVICE {APPS}.PARTNER_NOTEBOOK SUSPEND").collect()
        session.sql(f"ALTER SERVICE {APPS}.PARTNER_NOTEBOOK RESUME").collect()
        say("restarted JupyterLab for the new token")

    # 5. Wait for both services and JupyterLab's address, then record it for the Lab Companion
    begin(6)
    url = None
    for _ in range(90):
        states = {r["name"]: r["status"] for r in session.sql(f"SHOW SERVICES IN SCHEMA {APPS}").collect()}
        if states.get("PARTNER_ENGINE") == "RUNNING" and states.get("PARTNER_NOTEBOOK") == "RUNNING":
            ingress = next((r["ingress_url"] for r in session.sql(f"SHOW ENDPOINTS IN SERVICE {APPS}.PARTNER_NOTEBOOK").collect()
                            if r["name"] == "lab"), "")
            if ingress and "." in ingress and " " not in ingress:
                url = "https://" + ingress
                break
        time.sleep(10)
    if not url:
        raise RuntimeError(f"The partner services did not start within 15 minutes ({states}). "
                           f"Check SHOW SERVICE CONTAINERS IN SERVICE {APPS}.PARTNER_ENGINE and PARTNER_NOTEBOOK")
    session.sql("DELETE FROM PHARMA_HOL.LAB.SETUP_CONFIG WHERE KEY IN ('PARTNER_NOTEBOOK_URL', 'PARTNER_CONSOLE_URL')").collect()
    session.sql("INSERT INTO PHARMA_HOL.LAB.SETUP_CONFIG (KEY, VALUE) SELECT 'PARTNER_NOTEBOOK_URL', ?", params=[url]).collect()
    say(f"partner JupyterLab: {url}")

    begin(7)
    catalog = one(f"SELECT {APPS}.ENGINE_CATALOG('config', ''):status::VARCHAR")
    say(f"engine catalogue test: HTTP {catalog}")
    # The engine suspends after an idle hour and wakes on the next call (about 15 seconds). JupyterLab can't:
    # Snowflake doesn't auto-suspend services with a public endpoint, so the lab schedule suspends it (SLEEP_LAB).
    session.sql(f"ALTER SERVICE {APPS}.PARTNER_ENGINE SET AUTO_SUSPEND_SECS = 3600").collect()
    say("engine auto-suspend: 1 hour idle")
    return "Partner side ready\n" + "\n".join(log)
$$;
