-- Run after the images are pushed (share-demo/README.md) and the PARTNER_PAT secret exists.
USE ROLE ACCOUNTADMIN;
CREATE SERVICE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE IN COMPUTE POOL PHARMA_PARTNER_POOL
  EXTERNAL_ACCESS_INTEGRATIONS = (PARTNER_EGRESS_EAI) MIN_INSTANCES = 1 MAX_INSTANCES = 1
  FROM SPECIFICATION $$
spec:
  containers:
  - name: engine
    image: /pharma_hol/share_apps/partner_images/partner-engine:v6
    env:
      HORIZON_HOST: sfsehol-test-pharma-iceberg-share-wmdlgi.snowflakecomputing.com
    secrets:
    - snowflakeSecret: pharma_hol.share_apps.partner_pat
      secretKeyRef: username
      envVarName: CUSTOM_USER
    - snowflakeSecret: pharma_hol.share_apps.partner_pat
      secretKeyRef: password
      envVarName: CUSTOM_PAT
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

CREATE OR REPLACE FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_SELFTEST() RETURNS VARIANT SERVICE = PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ENDPOINT = api AS '/udf/selftest';
CREATE OR REPLACE FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_QUERY(engine VARCHAR, sql VARCHAR, tbl VARCHAR) RETURNS VARIANT SERVICE = PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ENDPOINT = api AS '/udf/query';
CREATE SERVICE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_UI
  IN COMPUTE POOL PHARMA_PARTNER_POOL
  MIN_INSTANCES = 1 MAX_INSTANCES = 1
  FROM SPECIFICATION $$
spec:
  containers:
  - name: ui
    image: /pharma_hol/share_apps/partner_images/partner-ui:v2
    env:
      ENGINE_URL: http://partner-engine:8000
    readinessProbe: {port: 8080, path: /}
  endpoints:
  - name: ui
    port: 8080
    public: true
$$;
