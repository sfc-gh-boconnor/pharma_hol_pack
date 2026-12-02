-- Business descriptions for the research tables in PHARMA_HOL.RAW_DATA.
-- Snowflake hands these to every partner engine through Horizon's Iceberg REST API: the table comment arrives as the
-- Iceberg table property `comment`, each column comment as the column's `doc`. A partner sees what the data means,
-- not just its shape, before reading a row.
-- Runs after 02_publish_iceberg.sql, which recreates the tables (and so drops any comments). Values described here
-- were checked against the seeded data; all data is synthetic.
USE ROLE HOL_ADMIN;

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY SET COMMENT = 'Clinical studies in the research programme: one row per study, with its therapeutic area, investigational product, phase and status.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY ALTER COLUMN STUDY_ID COMMENT 'Study identifier, for example NOVA-101. Joins to DM.STUDY_ID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY ALTER COLUMN STUDY_TITLE COMMENT 'Full title of the study.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY ALTER COLUMN THERAPEUTIC_AREA COMMENT 'Disease area the study addresses: Immunology, Metabolism or Oncology.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY ALTER COLUMN INVESTIGATIONAL_PRODUCT COMMENT 'The compound under investigation, for example NVX-101.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY ALTER COLUMN PHASE COMMENT 'Clinical trial phase (2 or 3).';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.STUDY ALTER COLUMN STATUS COMMENT 'Where the study is: Ongoing or Completed.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.SITE SET COMMENT = 'Investigator sites where participants are enrolled: one row per site, with its location.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.SITE ALTER COLUMN SITE_ID COMMENT 'Site identifier, S01 to S12. Joins to DM.SITE_ID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.SITE ALTER COLUMN COUNTRY COMMENT 'Country the site is in.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.SITE ALTER COLUMN REGION COMMENT 'World region: APAC, EU or NA.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.SITE ALTER COLUMN CITY COMMENT 'City the site is in.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM SET COMMENT = 'Demographics: one row per trial participant, with study, site, treatment arm, sex and birth date. Birth dates are masked for partners.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN USUBJID COMMENT 'Pseudonymous participant identifier, unique across studies. Joins every participant-level table.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN STUDY_ID COMMENT 'The study the participant is enrolled in. Joins to STUDY.STUDY_ID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN SITE_ID COMMENT 'The site the participant is enrolled at. Joins to SITE.SITE_ID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN ARM COMMENT 'Treatment arm the participant was randomised to: Placebo, Low dose or High dose.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN SEX COMMENT 'Sex recorded at enrolment: M or F.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN BIRTH_DATE COMMENT 'Date of birth. Masked for partners: hidden for analytics partners, birth year only for research collaborators.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.DM ALTER COLUMN RFSTDTC COMMENT 'Reference start date: the date of the participant''s first dose.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX SET COMMENT = 'Exposure: the study treatment each participant received, with dose and dates.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX ALTER COLUMN USUBJID COMMENT 'Participant identifier. Joins to DM.USUBJID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX ALTER COLUMN EXTRT COMMENT 'Treatment given: the study''s investigational product. Placebo participants show a dose of 0.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX ALTER COLUMN EXDOSE COMMENT 'Dose given per administration: 0, 50 or 100.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX ALTER COLUMN EXDOSU COMMENT 'Unit of the dose, for example mg.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX ALTER COLUMN EXSTDTC COMMENT 'Date treatment started.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.EX ALTER COLUMN EXENDTC COMMENT 'Date treatment ended.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE SET COMMENT = 'Adverse events (also called side effects, adverse reactions or safety events): one row per event reported during a study.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN AESEQ_ID COMMENT 'Adverse event identifier, for example AE-000001.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN USUBJID COMMENT 'Participant who had the event. Joins to DM.USUBJID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN AEDECOD COMMENT 'Standardised name of the event, for example the coded preferred term.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN AESEV COMMENT 'Severity: MILD, MODERATE or SEVERE.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN AESER COMMENT 'Serious adverse event: Y or N.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN AEREL COMMENT 'Whether the investigator judged the event related to the study treatment: RELATED or NOT RELATED.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.AE ALTER COLUMN AESTDTC COMMENT 'Date the event started.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB SET COMMENT = 'Laboratory results: one row per test per participant per visit, in standard units.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN USUBJID COMMENT 'Participant tested. Joins to DM.USUBJID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN LBTESTCD COMMENT 'Test code: ALT, AST (liver), CREAT (kidney) or HGB (blood).';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN LBTEST COMMENT 'Test name, for example Alanine aminotransferase.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN VISITNUM COMMENT 'Visit number, 1 to 4, in visit order.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN VISIT COMMENT 'Visit name: Baseline, Week 4, Week 8 or Week 12.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN LBSTRESN COMMENT 'Result as a number, in the standard unit in LBSTRESU.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN LBSTRESU COMMENT 'Standard unit of the result: U/L, umol/L or g/dL.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.LB ALTER COLUMN LBDTC COMMENT 'Date the sample for the test was taken.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE SET COMMENT = 'Biosamples held in biobanks, with the participant''s consent for research use and for sharing outside the company. Partners see only samples consented for external sharing.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN SAMPLE_ID COMMENT 'Sample identifier.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN USUBJID COMMENT 'Participant the sample came from. Joins to DM.USUBJID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN SAMPLE_TYPE COMMENT 'Kind of sample: Plasma, Serum, Whole blood or Skin biopsy.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN COLLECTION_DATE COMMENT 'Date the sample was collected.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN STORAGE_SITE COMMENT 'Biobank holding the sample.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN CONSENT_RESEARCH_USE COMMENT 'The participant consented to the sample being used for research.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.BIOSAMPLE ALTER COLUMN CONSENT_EXTERNAL_SHARING COMMENT 'The participant consented to the sample being shared outside the company. Only these rows reach partners.';

ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH SET COMMENT = 'Medical history: each participant''s primary condition and comorbidities. Kept inside the lab: partners get none of its rows.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH ALTER COLUMN USUBJID COMMENT 'Participant. Joins to DM.USUBJID.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH ALTER COLUMN MHSEQ COMMENT 'Sequence number of the condition for the participant.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH ALTER COLUMN MHTERM COMMENT 'Condition as reported.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH ALTER COLUMN MHDECOD COMMENT 'Standardised name of the condition.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH ALTER COLUMN MHCAT COMMENT 'Category: PRIMARY INDICATION (the condition the study treats) or COMORBIDITY.';
ALTER ICEBERG TABLE PHARMA_HOL.RAW_DATA.MH ALTER COLUMN MHSTDTC COMMENT 'Date the condition started.';
