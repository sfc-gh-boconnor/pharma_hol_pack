# Independent Manual Testing

Run the checklist locally against a Lab Companion deployed in your own Snowflake account:

```bash
node tools/manual-test/server.mjs
```

Open `http://localhost:4400`. The checklist stores results in `tester-feedback/manual-test-results.json` and captures a non-secret test profile with:

- Tester and account identifier
- Cloud provider
- Region
- Snowflake edition
- Account restrictions
- Notes about enabled or unavailable features

Do not enter passwords, tokens, private keys, connection strings or application URLs in the profile. The profile describes the test environment; it is not used to connect to Snowflake.

## Account Profiles

The core lab can be tested on a normal Snowflake account if the required setup scripts, roles and warehouse are available. Some modules need additional account features. Record restrictions before testing so a blocked step is distinguishable from a lab defect.

Examples of restrictions to record:

- Trial account or feature-limited account
- No external access integrations
- No compute pool or notebook service
- No Postgres or Data Mirroring
- Marketplace listing unavailable
- Cortex model or AI feature unavailable
- Insufficient role privileges
- Region or cloud-specific feature differences

Use the profile when submitting results so the maintainer can reproduce account-specific failures without receiving credentials or URLs.
