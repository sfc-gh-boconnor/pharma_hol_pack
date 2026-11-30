"""Write the SQL that stores a freshly issued partner PAT as the PARTNER_PAT secret.

Reads the JSON output of ALTER USER ... ADD PAT (the token_secret is in it), and writes a SQL file that
creates the secret and records the token's lifetime. Called by rotate_partner_pat.sh; the token never leaves
the two files it is written to.
"""
import json
import sys

issued_path, store_path, name, days = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
user, secret, status_table = (sys.argv[5:8] + ["PARTNER_SVC", "PARTNER_PAT", "PARTNER_PAT_STATUS"][len(sys.argv[5:8]):])


def find_secret(node):
    if isinstance(node, dict):
        if "token_secret" in node:
            return node["token_secret"]
        for value in node.values():
            found = find_secret(value)
            if found:
                return found
    if isinstance(node, list):
        for value in node:
            found = find_secret(value)
            if found:
                return found
    return None


with open(issued_path) as fh:
    token = find_secret(json.load(fh))
if not token:
    sys.exit("No token_secret in the Snowflake output; nothing stored.")
if "'" in token:
    sys.exit("Unexpected character in token; nothing stored.")

with open(store_path, "w") as out:
    out.write(
        "USE ROLE ACCOUNTADMIN;\n"
        f"CREATE OR REPLACE SECRET PHARMA_HOL.SHARE_APPS.{secret} TYPE = PASSWORD "
        f"USERNAME = '{user}' PASSWORD = '{token}' COMMENT = 'Research playground PAT, {days} days';\n"
        f"CREATE TABLE IF NOT EXISTS PHARMA_HOL.SHARE_APPS.{status_table} "
        "(TOKEN_NAME VARCHAR, DAYS NUMBER, ISSUED_AT TIMESTAMP_NTZ, EXPIRES_AT TIMESTAMP_NTZ);\n"
        f"DELETE FROM PHARMA_HOL.SHARE_APPS.{status_table};\n"
        f"INSERT INTO PHARMA_HOL.SHARE_APPS.{status_table} VALUES "
        f"('{name}', {days}, CURRENT_TIMESTAMP(), DATEADD(day, {days}, CURRENT_TIMESTAMP()));\n"
        f"GRANT READ ON SECRET PHARMA_HOL.SHARE_APPS.{secret} TO ROLE HOL_ADMIN;\n"
        f"GRANT SELECT ON TABLE PHARMA_HOL.SHARE_APPS.{status_table} TO ROLE HOL_ADMIN;\n"
    )
