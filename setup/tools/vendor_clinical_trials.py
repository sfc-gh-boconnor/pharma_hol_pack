#!/usr/bin/env python3
"""Vendor the clinical trials app's source into apps/clinical-trials/, renamed onto the lab's names.

The lab keeps a generic copy of the app as a working example and for hackathons. This
copies the source repo's git-tracked files, rewrites every text file and file name through setup/tools/pharma_names.py
(the same map build_clinical_crm.py applies to the data, so code and data agree), and leaves out what can't be
renamed or isn't source: the data snapshot (the lab builds data/clinical_crm/ instead), trained models (retrained
at install), voice samples, demo videos, screenshots and old plans. The source app's own names, branding and
places are in setup/tools/pharma_private.py, which is never committed; without it only the generic fixes apply.

  python3 setup/tools/vendor_clinical_trials.py <path to the source app's repository>

Re-running replaces apps/clinical-trials/ except the files in KEEP (the lab's own additions). Review the diff.
"""
import pathlib
import re
import shutil
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import pharma_names as names  # noqa: E402

try:   # the source app's own names, branding and places: a private file on the build machine, never committed
    import pharma_private as private  # noqa: E402
except ImportError:
    private = None

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEST = ROOT / "apps/clinical-trials"
SKIP_PREFIX = ("node_modules/", "dist/", "file:", "video-recorder/", "docs/history/", "docs/archive/", "docs/video/",
               "backend/setup/data/", "backend/setup/trial_data/data/", "backend/setup/models/", "backend/sample_audio/",
               "backend/setup/tools/", ".snowflake/")
SKIP_SUFFIX = (".parquet", ".ubj", ".wav", ".webm", ".mp4", ".mov")
SKIP_FILE = {"docs/VIDEO_SCRIPT.md", "docs/RUNSHEET.md",
             "server/clara_cache.json"}   # cached agent answers; server/warm.mjs rebuilds them after install
# fixes the name map can't make on its own (lowercase identifiers, the package name, brand presets): the source
# app's own ones come from the private file
PATCHES = list(getattr(private, "PATCHES", []))
# brand colours, anywhere in the code, onto the Novara preset's
COLOURS = dict(getattr(private, "COLOURS", {}))
PATCHES += [("backend/setup/40_objects.sql", 'on table "CLINICAL_CRM.LANDING.OUTLOOK_EVENT"', "on table CLINICAL_CRM.LANDING.OUTLOOK_EVENT"),
            ("backend/setup/40_objects.sql", 'on table "CLINICAL_CRM.LANDING.OUTLOOK_MESSAGE"', "on table CLINICAL_CRM.LANDING.OUTLOOK_MESSAGE"),
            # brand detection from a website needs an integration the setup never made: not in the lab
            ("app.yml", "  - TIP_SF_API_EAI\n  - CRM_WEB_FETCH_EAI\n", "  - TIP_SF_API_EAI\n")]
# real places and companies in prose and prompts, onto the lab's fictional ones
TEXT_MAP = dict(getattr(private, "TEXT_MAP", {}))
DROP_LINES = list(getattr(private, "DROP_LINES", []))
# the lab's own files in the vendored app: never overwritten
KEEP = {"README.md", "AGENTS.md", "backend/setup/30_load_data.sql", "backend/setup/trial_data/30_load_data.sql",
        "backend/setup/setup.py", "backend/setup/register_models.py", "backend/setup/README.md"}
# copied byte for byte (hashes, base64 and minified data must never be renamed); patches still apply
VERBATIM = {"package-lock.json", "uv.lock"}
TEXT = {".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".md", ".sql", ".py", ".yml", ".yaml", ".toml", ".html",
        ".css", ".svg", ".txt", ".lock", ".env", ""}


def main(src):
    src = pathlib.Path(src).expanduser().resolve()
    files = subprocess.run(["git", "-C", str(src), "ls-files"], check=True, capture_output=True, text=True).stdout.split("\n")
    copied = renamed = 0
    for rel in filter(None, files):
        if rel.startswith(SKIP_PREFIX) or rel.endswith(SKIP_SUFFIX) or rel in SKIP_FILE:
            continue
        out_rel = "/".join(names.rewrite(part) for part in rel.split("/"))
        if out_rel in KEEP and (DEST / out_rel).exists():
            continue
        dst = DEST / out_rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        p = src / rel
        if p.name in VERBATIM:
            shutil.copy2(p, dst)
        elif p.suffix.lower() in TEXT or p.name in (".gitignore",):
            text = names.rewrite(p.read_text(encoding="utf-8"))
            for old, new in COLOURS.items():
                text = re.sub(re.escape(old), new, text, flags=re.I)
            text = text.replace("COMPUTE_WH", "PHARMA_WH")   # the lab's warehouse
            for old, new in TEXT_MAP.items():
                text = text.replace(old, new)
            if p.suffix == ".sql":   # NOVA-nnn is longer than VT-nnn: widen short study-id columns
                text = re.sub(r'(STUDY_ID"?\s+VARCHAR)\((\d|1[01])\)', r"\1(16)", text)
            dst.write_text(text, encoding="utf-8")
        else:
            shutil.copy2(p, dst)
        copied += 1
        renamed += out_rel != rel
    for rel, old, new in PATCHES:
        f = DEST / rel
        text = f.read_text(encoding="utf-8")
        if old not in text and new not in text:
            raise SystemExit(f"patch no longer applies: {rel}: {old!r}")
        f.write_text(text.replace(old, new), encoding="utf-8")
    for rel, starts in DROP_LINES:
        f = DEST / rel
        f.write_text("\n".join(l for l in f.read_text(encoding="utf-8").split("\n") if not l.strip().startswith(starts)), encoding="utf-8")
    print(f"vendored {copied} files into {DEST.relative_to(ROOT)}/ ({renamed} renamed)")


if __name__ == "__main__":
    if len(sys.argv) < 2 and not getattr(private, "DEFAULT_SOURCE", None):
        raise SystemExit("Usage: vendor_clinical_trials.py <path to the source app's repository>")
    main(sys.argv[1] if len(sys.argv) > 1 else private.DEFAULT_SOURCE)
