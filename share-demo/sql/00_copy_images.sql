-- Copies the lab's container images from GitHub Container Registry into this account, with no laptop or Docker.
-- A job service on Snowflake's built-in container runtime image downloads crane from GitHub, then copies each image
-- into the image repository through the account's in-SPCS registry host. Run as ACCOUNTADMIN; safe to run again.
-- PHARMA_HOL.SHARE_APPS.INSTALL_PARTNER_SIDE (install_partner_side.sql) calls COPY_LAB_IMAGES with the lab's image tags.

CREATE IMAGE REPOSITORY IF NOT EXISTS PHARMA_HOL.SHARE_APPS.PARTNER_IMAGES;

CREATE COMPUTE POOL IF NOT EXISTS LAB_IMAGE_COPY_POOL
  MIN_NODES = 1 MAX_NODES = 1 INSTANCE_FAMILY = CPU_X64_XS AUTO_SUSPEND_SECS = 300 AUTO_RESUME = TRUE;

-- GitHub (crane download) and GHCR (the images). The account's own registry needs no egress rule.
CREATE OR REPLACE NETWORK RULE PHARMA_HOL.SHARE_APPS.LAB_IMAGE_COPY_EGRESS
  MODE = EGRESS TYPE = HOST_PORT
  VALUE_LIST = ('github.com:443', 'objects.githubusercontent.com:443', 'release-assets.githubusercontent.com:443',
                'ghcr.io:443', 'pkg-containers.githubusercontent.com:443');

CREATE EXTERNAL ACCESS INTEGRATION IF NOT EXISTS LAB_IMAGE_COPY_EAI
  ALLOWED_NETWORK_RULES = (PHARMA_HOL.SHARE_APPS.LAB_IMAGE_COPY_EGRESS)
  ENABLED = TRUE;

-- IMAGES: ['ghcr.io/owner/name:tag', ...]. Each lands as <repository>/name:tag. Returns the copied digests.
CREATE OR REPLACE PROCEDURE PHARMA_HOL.SHARE_APPS.COPY_LAB_IMAGES(
    IMAGES ARRAY,
    REPOSITORY VARCHAR DEFAULT 'PHARMA_HOL.SHARE_APPS.PARTNER_IMAGES',
    POOL VARCHAR DEFAULT 'LAB_IMAGE_COPY_POOL',
    EAI VARCHAR DEFAULT 'LAB_IMAGE_COPY_EAI',
    CRANE_VERSION VARCHAR DEFAULT 'v0.20.3')
RETURNS VARCHAR
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python')
HANDLER = 'run'
EXECUTE AS CALLER
AS
$$
import re
import time

SAFE = re.compile(r"^[A-Za-z0-9._/:@-]+$")


def run(session, images, repository, pool, eai, crane_version):
    for value in [*images, repository, pool, eai, crane_version]:
        if not SAFE.match(str(value)):
            raise ValueError(f"Unexpected characters in {value!r}")

    org, account = session.sql("SELECT CURRENT_ORGANIZATION_NAME(), CURRENT_ACCOUNT_NAME()").collect()[0]
    host = f"{org}-{account}".lower().replace("_", "-") + ".registry-local.snowflakecomputing.com"
    repo_path = "/" + repository.lower().replace(".", "/")

    copies = "\n".join(
        f"      ./crane copy {src} {host}{repo_path}/{src.rsplit('/', 1)[1]}\n"
        f"      echo \"copied {src.rsplit('/', 1)[1]} $(./crane digest {host}{repo_path}/{src.rsplit('/', 1)[1]})\""
        for src in images)
    spec = f"""spec:
  containers:
  - name: main
    image: /snowflake/images/snowflake_images/container_runtime/cpu_x86_64:2.10.8-py312
    env:
      DOCKER_CONFIG: /tmp/docker
    command:
    - /bin/bash
    - -c
    - |
      set -e
      cd /tmp
      python3 -c "import urllib.request; urllib.request.urlretrieve('https://github.com/google/go-containerregistry/releases/download/{crane_version}/go-containerregistry_Linux_x86_64.tar.gz', 'crane.tgz')"
      tar -xzf crane.tgz crane
      mkdir -p /tmp/docker
      A=$(printf '0auth2accesstoken:%s' "$(cat /snowflake/session/token)" | base64 | tr -d '\\n')
      printf '{{"auths":{{"%s":{{"auth":"%s"}}}}}}' "{host}" "$A" > /tmp/docker/config.json
{copies}
capabilities:
  snowflakeImageRepository:
    readWrite:
    - {repo_path}
"""
    job = f"{repository.rsplit('.', 1)[0]}.LAB_IMAGE_COPY_{int(time.time())}"
    quote = chr(36) * 2  # the spec's dollar quotes, written so they don't end this procedure body
    session.sql(f"EXECUTE JOB SERVICE IN COMPUTE POOL {pool} NAME = {job} "
                f"EXTERNAL_ACCESS_INTEGRATIONS = ({eai}) FROM SPECIFICATION {quote}{spec}{quote}").collect()
    logs = session.sql(f"SELECT SYSTEM$GET_SERVICE_LOGS('{job}', 0, 'main', 100)").collect()[0][0]
    session.sql(f"DROP SERVICE IF EXISTS {job}").collect()
    return "\n".join(line for line in logs.splitlines() if line.startswith("copied "))
$$;
