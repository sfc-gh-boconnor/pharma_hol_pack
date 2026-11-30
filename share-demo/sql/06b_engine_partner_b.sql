-- Engine v8: partner B's identity (a second token, mounted as CUSTOM_PAT_B) and ENGINE_QUERY_AS.
-- Run as ACCOUNTADMIN after sql/06_partner_b.sql and `rotate_partner_pat.sh <days> <connection> b`, because the secret must exist.
-- This spec replaces the engine spec in 03_services.sql and 03b_engine_catalog.sql: re-running either of those drops partner B.
USE ROLE ACCOUNTADMIN;
ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE
  FROM SPECIFICATION $$
spec:
  containers:
  - name: engine
    image: /pharma_hol/share_apps/partner_images/partner-engine:v8
    env:
      HORIZON_HOST: sfsehol-test-pharma-iceberg-share-wmdlgi.snowflakecomputing.com
    secrets:
    - snowflakeSecret: pharma_hol.share_apps.partner_pat
      secretKeyRef: username
      envVarName: CUSTOM_USER
    - snowflakeSecret: pharma_hol.share_apps.partner_pat
      secretKeyRef: password
      envVarName: CUSTOM_PAT
    - snowflakeSecret: pharma_hol.share_apps.partner_collab_pat
      secretKeyRef: password
      envVarName: CUSTOM_PAT_B
    resources:
      requests: {cpu: 2, memory: 10Gi}
      limits: {cpu: 4, memory: 16Gi}
    readinessProbe: {port: 8000, path: /health}
  endpoints:
  - name: api
    port: 8000
    public: false
capabilities:
  securityContext:
    enableCustomCredentials: true
$$;

-- who is 'a' (the first partner) or 'b' (partner B); the same read-only guard and row limit as ENGINE_QUERY.
CREATE OR REPLACE FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_QUERY_AS(who VARCHAR, sql VARCHAR) RETURNS VARIANT
  SERVICE = PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ENDPOINT = api AS '/udf/query_as';
GRANT USAGE ON FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_QUERY_AS(VARCHAR, VARCHAR) TO ROLE HOL_ADMIN;
