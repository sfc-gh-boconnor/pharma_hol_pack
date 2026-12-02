#!/usr/bin/env bash
# Set up the partner notebook on a laptop: a venv with PyIceberg (no Java, no Spark) and a notebook kernel.
# Usage: bash share-demo/external_client/setup.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
python3 -m venv "$HERE/.venv"
"$HERE/.venv/bin/pip" install --quiet --upgrade pip
"$HERE/.venv/bin/pip" install --quiet 'pyiceberg[pyarrow]==0.9.1' pandas requests ipykernel
"$HERE/.venv/bin/python" -m ipykernel install --user --name partner-laptop --display-name "Partner laptop (PyIceberg)" > /dev/null
echo "Ready: open share-demo/external_client/partner_rest_api.ipynb and choose the kernel 'Partner laptop (PyIceberg)'."
