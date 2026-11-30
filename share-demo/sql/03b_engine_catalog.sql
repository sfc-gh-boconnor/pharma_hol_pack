-- Engine v4: adds catalogue calls made from inside the partner pool (ENGINE_CATALOG).
-- Keeps the endpoint, the PAT secret and the egress from 03_services.sql. Run as ACCOUNTADMIN.
USE ROLE ACCOUNTADMIN;
ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE
  FROM SPECIFICATION $$
spec:
  containers:
  - name: engine
    image: /pharma_hol/share_apps/partner_images/partner-engine:v5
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

CREATE OR REPLACE FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG(op VARCHAR, name VARCHAR) RETURNS VARIANT
  SERVICE = PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ENDPOINT = api AS '/udf/catalog';
GRANT USAGE ON FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_CATALOG(VARCHAR, VARCHAR) TO ROLE HOL_ADMIN;
