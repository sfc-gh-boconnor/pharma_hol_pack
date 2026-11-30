#!/usr/bin/env python3
"""Scaffold a vignette:  python3 tools/new_vignette.py DA1 "aisql_feedback" "AI SQL on feedback" "Data Analyst" 45"""
import os, sys
code, slug, title, persona, mins = sys.argv[1:6]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = os.path.join(root, "vignettes", f"{code.lower()}_{slug}")
os.makedirs(d, exist_ok=True)
t = open(os.path.join(root, "templates/vignette/README.md")).read()
for k, v in {"{{CODE}}": code.upper(), "{{TITLE}}": title, "{{PERSONA}}": persona, "{{MINUTES}}": mins}.items():
    t = t.replace(k, v)
open(os.path.join(d, "README.md"), "w").write(t)
sql = open(os.path.join(root, "templates/vignette/vignette.sql")).read().replace("{{CODE}}", code.upper())
open(os.path.join(d, f"{code.lower()}.sql"), "w").write(sql)
print(f"Created {d}. Add it to core/pathways.json, setup/catchup (if later modules build on it) and lab-companion/lib/checks.ts.")
