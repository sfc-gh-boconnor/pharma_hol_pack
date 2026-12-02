# Reference data for the research registry

Snapshots of public reference data, so lab accounts don't need the source listings. Nothing here describes a person.

## overture_locality.csv.gz

Populated localities within 60 km of each trial site centre. People outside the UK are sampled from these, weighted by population.

- **Source:** CARTO, *Overture Maps - Divisions* (Snowflake Marketplace listing `GZT0Z4CM1E9M9`), table `CARTO.DIVISION`, rows with `SUBTYPE = 'locality'` and a population.
- **Taken:** 1 December 2026, by the query in the comment below, on the lab test account.
- **Rows:** 3,530 localities for the 12 sites (S01 to S12) in 10 countries.
- **Columns:** `SITE_ID, DIVISION_ID, COUNTRY, REGION, SUBTYPE, NAME, NAME_EN, POPULATION, LAT, LON, KM_FROM_SITE`. Coordinates are locality centroids, rounded to 4 decimal places.
- **Site centres:** approximate public city-centre coordinates. The trial sites stay synthetic; real hospitals are not used as sites, so no real organisation is shown running a fictional trial.

**Licence (to confirm before publishing):** Overture Maps data is © Overture Maps Foundation and its contributors. The divisions theme is believed to be under the Open Database License (ODbL 1.0), which needs attribution and share-alike for derived databases. Confirm the licence on the listing page and the Overture site before this file is published in a public repo.

To rebuild: install the listing, then run the locality query used for the snapshot (`PHARMA_HOL.REFERENCE.OVERTURE_LOCALITY`).
