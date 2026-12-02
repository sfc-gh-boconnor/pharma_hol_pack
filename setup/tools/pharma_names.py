"""The pharma lab's naming map: how the clinical trials app's original synthetic data and code become the lab's one
synthetic company. Used by build_pharma_master.py, build_clinical_crm.py (data) and vendor_clinical_trials.py (code),
so the data and the code are rewritten the same way.

The company is Novara Therapeutics (fictional): compounds NVX-nnn, studies NOVA-nnn. Its trial AI platform is TIP
(Trial Intelligence Platform), its CTMS is the Study CTMS and its field CRM is the Field CRM.
"""
import re

try:   # the source app's own names: a private file on the build machine, never committed
    import pharma_private as _private
except ImportError:
    _private = None

SPONSOR = "Novara"
SPONSOR_LONG = "Novara Therapeutics"

# the app's ten assets, their brand-style product names and molecule names, onto the master's compounds
# (product name, molecule name) -> (compound id, generic name)
ASSETS = {
    ("DermaHeal", "Dupilumab-Plus"): ("NVX-101", "novacitinib"),
    ("DiabeCare", "Metformin-Extended"): ("NVX-202", "glifenor"),
    ("OncoShield", "Pembrolizumab-Next"): ("NVX-303", "relvamab"),
    ("RespiFlow", "Tiotropium-X"): ("NVX-404", "brontaclin"),
    ("CardioGuard", "Atorvastatin-Plus"): ("NVX-505", "cardivastat"),
    ("NeuroBridge", "Donepezil-Advanced"): ("NVX-606", "memoratide"),
    ("RheumaRelief", "Adalimumab-Bio"): ("NVX-707", "artrelimab"),
    ("VisionClear", "Ranibizumab-Eye"): ("NVX-808", "oculiprant"),
    ("ImmunoVax", "mRNA-COVID-Variant"): ("NVX-909", "vacnorel"),
    ("PainAway", "Oxycodone-Controlled"): ("NVX-919", "lumbrafen"),
}

# the app's studies onto the master: VT-nnn becomes NOVA-nnn, except the three research-sharing studies (the app's
# atopic dermatitis, type 2 diabetes and lung cancer studies) and the two numbers they would collide with
STUDY_EXCEPTIONS = {"VT-510": "NOVA-101", "VT-505": "NOVA-202", "VT-504": "NOVA-303",
                    "VT-101": "NOVA-117", "VT-202": "NOVA-211"}
RESEARCH_LINKS = {v: k for k, v in STUDY_EXCEPTIONS.items() if v in ("NOVA-101", "NOVA-202", "NOVA-303")}


def study_id(vt):
    return STUDY_EXCEPTIONS.get(vt, "NOVA-" + vt[3:])


# real companies named as competitors in the app's data, onto fictional sponsors
COMPETITORS = {
    "Boehringer Ingelheim": "Penrose Biopharma", "Novo Nordisk": "Fernhall Pharma", "AbbVie": "Brightmoor Bio",
    "Pfizer": "Halden Pharma", "Lilly": "Corvane Bio", "Roche": "Meridale Biosciences", "Novartis": "Alderwick Pharma",
    "GSK": "Greyford Pharma", "Sanofi": "Castellan Health", "J&J": "Dunmore Healthcare", "BMS": "Elmstead Oncology",
    "Merck": "Hollins Therapeutics", "Regeneron": "Ivybridge Bio", "Amgen": "Juniper Biologics",
    "Bayer": "Kestrel Pharma", "Biogen": "Larchfield Neuro", "UCB": "Marlow Bio", "Moderna": "Northam Vaccines",
    "Vertex": "Oakhurst Therapeutics",
    **(getattr(_private, "COMPETITORS", {})),
}

_ID = r"(?<![A-Za-z0-9])"   # start of a word or identifier part
RULES = list(getattr(_private, "RULES", [])) + [
    # the source app's own identifiers and prose come first (from the private file), then these
    (re.compile(r"\bVT-(\d)xx\b"), r"NOVA-\1xx"),
    # the study-id prefix as a code literal ('VT-' in REPLACE(STUDY_ID, 'VT-', ''), `VT-${n}`): numbering is unchanged
    (re.compile(r"(?<=['\"`])VT-(?=['\"$])"), "NOVA-"),
]
# brand-style product names followed by a study number ("OncoShield-202:") lose the number: it read like a study id
_BRAND_NUM = re.compile(r"\b(" + "|".join(p for p, _ in ASSETS) + r")-\d{3}\b", re.I)
_PRODUCT = {p.lower(): g for (p, _), (_, g) in ASSETS.items()}
_MOLECULE = {m.lower(): g for (_, m), (_, g) in ASSETS.items()}
_PRODUCT_RE = re.compile(r"\b(" + "|".join(re.escape(p) for p in _PRODUCT) + r")\b", re.I)
_MOLECULE_RE = re.compile(r"(?<![\w-])(" + "|".join(re.escape(m) for m in _MOLECULE) + r")(?![\w-])", re.I)
_COMPETITOR_RE = re.compile(r"(?<![\w&])(" + "|".join(re.escape(c) for c in sorted(COMPETITORS, key=len, reverse=True)) + r")(?![\w&])")
_STUDY_RE = re.compile(r"\bVT-(\d{3})\b")


def _cased(word, like):
    if like.isupper():
        return word.upper()
    return word[:1].upper() + word[1:] if like[:1].isupper() else word


def rewrite(text):
    """Apply every rule to one string (data value, SQL, code)."""
    if not isinstance(text, str) or not text:
        return text
    for pat, rep in RULES:
        text = pat.sub(rep, text)
    text = _BRAND_NUM.sub(lambda m: m.group(1), text)
    text = _PRODUCT_RE.sub(lambda m: _cased(_PRODUCT[m.group(1).lower()], m.group(1)), text)
    text = _MOLECULE_RE.sub(lambda m: _PRODUCT_MOLECULE(m), text)
    text = _COMPETITOR_RE.sub(lambda m: COMPETITORS[m.group(1)], text)
    text = _STUDY_RE.sub(lambda m: study_id(m.group(0)), text)
    return text


def _PRODUCT_MOLECULE(m):
    return _MOLECULE[m.group(1).lower()]


COMPOUND_FOR_PRODUCT = {p: c for (p, _), (c, _) in ASSETS.items()}
