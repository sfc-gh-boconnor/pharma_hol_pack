-- Engine v4: adds catalogue calls made from inside the partner pool (ENGINE_CATALOG).
-- Keeps the endpoint, the PAT secret and the egress from 03_services.sql. Run as ACCOUNTADMIN.
USE ROLE ACCOUNTADMIN;
ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE
  FROM SPECIFICATION $$
spec:
  containers:
  - name: engine
    image: /pharma_hol/share_apps/partner_images/partner-engine:v7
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

-- Spark admin: status for the partner console's Spark admin tab, and for checking the engine from SQL.
CREATE OR REPLACE FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_STATUS() RETURNS VARIANT
  SERVICE = PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ENDPOINT = api AS '/udf/spark_status';
GRANT USAGE ON FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_STATUS() TO ROLE HOL_ADMIN;

-- PyIceberg-native operations: op is namespaces, tables, schema or scan; columns is a comma list; filter is an Iceberg row filter expression.
CREATE OR REPLACE FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_PYICEBERG(op VARCHAR, tbl VARCHAR, columns VARCHAR, row_limit NUMBER, row_filter VARCHAR) RETURNS VARIANT
  SERVICE = PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE ENDPOINT = api AS '/udf/pyiceberg';
GRANT USAGE ON FUNCTION PHARMA_HOL.SHARE_APPS.ENGINE_PYICEBERG(VARCHAR, VARCHAR, VARCHAR, NUMBER, VARCHAR) TO ROLE HOL_ADMIN;

-- Console v2: Query and Spark admin tabs. ADMIN_USERS (comma list of sign-in names) limits Start and Stop; empty means anyone who can open the console.
ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_UI
  FROM SPECIFICATION $$
spec:
  containers:
  - name: ui
    image: /pharma_hol/share_apps/partner_images/partner-ui:v4
    env:
      ENGINE_URL: http://partner-engine:8000
    readinessProbe: {port: 8080, path: /}
  endpoints:
  - name: ui
    port: 8080
    public: true
$$;
