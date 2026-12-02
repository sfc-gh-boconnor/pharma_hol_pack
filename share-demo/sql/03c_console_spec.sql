-- The partner console's spec on its own, so the console image can be updated without touching the engine (whose
-- spec in 06b carries partner B's token). Run as ACCOUNTADMIN; install_partner_side.sh runs it when the tag differs.
USE ROLE ACCOUNTADMIN;
ALTER SERVICE PHARMA_HOL.SHARE_APPS.PARTNER_UI
  FROM SPECIFICATION $$
spec:
  containers:
  - name: ui
    image: /pharma_hol/share_apps/partner_images/partner-ui:v15
    env:
      ENGINE_URL: http://partner-engine:8000
    readinessProbe: {port: 8080, path: /}
  endpoints:
  - name: ui
    port: 8080
    public: true
$$;
