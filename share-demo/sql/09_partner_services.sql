-- The partner services' status and a start / suspend switch, for the facilitator (Lab Companion: Facilitator > Admin >
-- Compute) and for SQL. Owned by ACCOUNTADMIN, which owns the services; HOL_ADMIN may call it.
--   CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('STATUS');    -- each service's status, and the partner pool's
--   CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('RESUME');    -- start the engine and JupyterLab (about 2 minutes)
--   CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('SUSPEND');   -- suspend both; the pool suspends 15 minutes later
--   CALL PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES('RESUME', 'PARTNER_NOTEBOOK');  -- or 'SUSPEND'; TARGET is one service: PARTNER_ENGINE or PARTNER_NOTEBOOK
-- The engine also suspends after an idle hour and wakes on its next call; JupyterLab can't auto-suspend (public
-- endpoint), so it runs until this, or SLEEP_LAB after a session (setup/05_wake_schedule.sql), suspends it.
DROP PROCEDURE IF EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES(VARCHAR);
CREATE OR REPLACE PROCEDURE PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES(ACTION VARCHAR DEFAULT 'STATUS', TARGET VARCHAR DEFAULT 'ALL')
RETURNS VARIANT
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'run'
COMMENT = 'Status of the partner engine and JupyterLab, or suspend or resume both'
EXECUTE AS OWNER
AS
$$
SERVICES = [("PARTNER_ENGINE", "Spark engine"), ("PARTNER_NOTEBOOK", "Partner JupyterLab")]


def run(session, action, target):
    action = (action or "STATUS").upper()
    target = (target or "ALL").upper()
    if action not in ("STATUS", "SUSPEND", "RESUME"):
        return {"error": "ACTION must be STATUS, SUSPEND or RESUME"}
    if target != "ALL" and target not in [name for name, _ in SERVICES]:
        return {"error": "TARGET must be ALL, PARTNER_ENGINE or PARTNER_NOTEBOOK"}
    rows = {r["name"]: r for r in session.sql("SHOW SERVICES IN SCHEMA PHARMA_HOL.SHARE_APPS").collect()}
    changed, failed = [], []
    if action != "STATUS":
        for name, _ in SERVICES:
            if target not in ("ALL", name):
                continue
            status = str(rows[name]["status"]).upper() if name in rows else None
            if status is None or (action == "SUSPEND") == (status in ("SUSPENDED", "SUSPENDING")):
                continue
            try:
                session.sql(f"ALTER SERVICE PHARMA_HOL.SHARE_APPS.{name} {action}").collect()
                changed.append(name)
            except Exception as e:
                failed.append({"service": name, "error": str(e)[:150]})
        rows = {r["name"]: r for r in session.sql("SHOW SERVICES IN SCHEMA PHARMA_HOL.SHARE_APPS").collect()}
    services = [{"name": name, "label": label, "status": str(rows[name]["status"]).upper(),
                 "autoSuspendSecs": int(rows[name]["auto_suspend_secs"] or 0)}
                for name, label in SERVICES if name in rows]
    pool = session.sql("SHOW COMPUTE POOLS LIKE 'PHARMA_PARTNER_POOL'").collect()
    return {"action": action, "installed": bool(services), "services": services,
            "pool": {"name": "PHARMA_PARTNER_POOL", "state": str(pool[0]["state"]), "family": str(pool[0]["instance_family"])} if pool else None,
            "changed": changed, "failed": failed}
$$;
GRANT USAGE ON PROCEDURE PHARMA_HOL.SHARE_APPS.PARTNER_SERVICES(VARCHAR, VARCHAR) TO ROLE HOL_ADMIN;
