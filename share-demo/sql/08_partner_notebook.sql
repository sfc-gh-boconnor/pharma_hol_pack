-- The research partner's JupyterLab: the lab-notebook image (Python and R kernels), the partner's token only, and the
-- lab's notebooks copied from the lab repository into LAB_CONTENT and mounted at /lab/content.
-- Run as ACCOUNTADMIN after the partner engine (PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE runs it with the host filled in).
CREATE STAGE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.LAB_CONTENT
  ENCRYPTION = (TYPE = 'SNOWFLAKE_SSE') DIRECTORY = (ENABLE = TRUE)
  COMMENT = 'Lab content mounted into the partner notebook service';
COPY FILES INTO @PHARMA_HOL.SHARE_APPS.LAB_CONTENT/notebooks/
  FROM @PHARMA_HOL_SETUP.PUBLIC.HOL_REPO/branches/main/share-demo/notebooks/ PATTERN = '.*[.]ipynb';
ALTER STAGE PHARMA_HOL.SHARE_APPS.LAB_CONTENT REFRESH;

CREATE SERVICE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_NOTEBOOK
  IN COMPUTE POOL PHARMA_PARTNER_POOL
  EXTERNAL_ACCESS_INTEGRATIONS = (PARTNER_EGRESS_EAI)
  MIN_INSTANCES = 1 MAX_INSTANCES = 1
  COMMENT = 'The research partner''s JupyterLab: partner token only, lab notebooks mounted from LAB_CONTENT'
  FROM SPECIFICATION $$
spec:
  containers:
  - name: lab
    image: /pharma_hol/share_apps/partner_images/lab-notebook:v1
    env:
      HORIZON_HOST: {{HORIZON_HOST}}
      CATALOG_DB: PHARMA_HOL
      PARTNER_ROLE: PARTNER_READER
    secrets:
    - snowflakeSecret: pharma_hol.share_apps.partner_pat
      secretKeyRef: username
      envVarName: SERVICE_USER
    - snowflakeSecret: pharma_hol.share_apps.partner_pat
      secretKeyRef: password
      envVarName: PARTNER_PAT
    command:
    - jupyter
    - lab
    - --ip=0.0.0.0
    - --port=8888
    - --no-browser
    - --IdentityProvider.token=
    - --ServerApp.password=
    - --ServerApp.allow_origin=*
    - --ServerApp.disable_check_xsrf=True
    - --ServerApp.root_dir=/lab/content/notebooks
    resources:
      requests: {cpu: 1, memory: 6Gi}
      limits: {cpu: 2, memory: 8Gi}
    readinessProbe:
      port: 8888
      path: /api
    volumeMounts:
    - name: content
      mountPath: /lab/content
  endpoints:
  - name: lab
    port: 8888
    public: true
  volumes:
  - name: content
    source: stage
    stageConfig:
      name: '@PHARMA_HOL.SHARE_APPS.LAB_CONTENT'
capabilities:
  securityContext:
    enableCustomCredentials: true
$$;

-- Attendees and facilitators open it from the Lab Companion's partner data page. The endpoint needs USAGE on the
-- schema as well as the service role; MONITOR lets them see both partner services, their status and logs in Snowsight.
GRANT USAGE ON SCHEMA PHARMA_HOL.SHARE_APPS TO ROLE HOL_PARTICIPANT;
GRANT USAGE ON SCHEMA PHARMA_HOL.SHARE_APPS TO ROLE HOL_ADMIN;
GRANT SERVICE ROLE PHARMA_HOL.SHARE_APPS.PARTNER_NOTEBOOK!ALL_ENDPOINTS_USAGE TO ROLE HOL_PARTICIPANT;
GRANT SERVICE ROLE PHARMA_HOL.SHARE_APPS.PARTNER_NOTEBOOK!ALL_ENDPOINTS_USAGE TO ROLE HOL_ADMIN;
GRANT MONITOR ON SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_NOTEBOOK TO ROLE HOL_PARTICIPANT;
GRANT MONITOR ON SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE TO ROLE HOL_PARTICIPANT;
GRANT MONITOR ON COMPUTE POOL PHARMA_PARTNER_POOL TO ROLE HOL_PARTICIPANT;
-- the lab schedule (setup/05_wake_schedule.sql, owned by HOL_ADMIN) resumes both before a session and suspends them after
GRANT OPERATE ON SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_NOTEBOOK TO ROLE HOL_ADMIN;
GRANT OPERATE ON SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_ENGINE TO ROLE HOL_ADMIN;
