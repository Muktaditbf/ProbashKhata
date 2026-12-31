"""Versioned, read-only country references. Never join national aggregates to a permission."""

import json
import re
from datetime import date
from decimal import Decimal
from pathlib import Path
from unicodedata import normalize
from urllib.parse import urlsplit


def unique_object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate destination data key")
    return result


DATA = json.loads(Path(__file__).with_name("destinations.json").read_text(encoding="utf8"),
                  object_pairs_hook=unique_object)
EDITION = date.fromisoformat(DATA["checked"]).isoformat()
COUNTRIES = {c["code"]: c for c in DATA["countries"]}
SURVEY_UNITS = {"cost": "BDT", "monthlyEarnings": "BDT/month", "costRatio": "months"}
THRESHOLDS = {"QA": {"basic", "housing", "food"},
              "MY": {"basic", "hourly", "daily4", "daily5", "daily6"}, "SG": {"ntsFixed"}}


def rows():
    sources, profiles, observations = [], [], []
    if len(COUNTRIES) != len(DATA["countries"]):
        raise ValueError("Duplicate destination")
    for key, (title, url) in DATA["sources"].items():
        if urlsplit(url).scheme != "https" or not urlsplit(url).hostname:
            raise ValueError(key)
        sources.append((EDITION, key, title, url))
    for code, country in COUNTRIES.items():
        if not re.fullmatch("[A-Z]{2}", code) or not re.fullmatch("[A-Z]{3}", country["currency"]):
            raise ValueError(code)
        for source, en, bn in country.get("guidance", []):
            if source not in DATA["sources"] or not en or not bn:
                raise ValueError(source)
        if set(country.get("thresholds", {})) != THRESHOLDS.get(code, set()):
            raise ValueError(code)
        profile = {k: v for k, v in country.items() if k not in ("placements", "remittances", "survey", "thresholds")}
        profiles.append((EDITION, code, json.dumps(profile, ensure_ascii=False, sort_keys=True)))
        for year, value in country.get("placements", {}).items():
            if not isinstance(value, int) or not re.fullmatch("20(?:[01][0-9]|2[0-5]|26-H1)", year):
                raise ValueError(year)
            source = "bmet" if year in ("2023", "2024", "2025") else "employment"
            observations.append((EDITION, code, "placements", year, value, "people", source))
        for fy, value in country.get("remittances", {}).items():
            if fy not in {f"20{y}-{y+1}" for y in range(21, 26)}:
                raise ValueError(fy)
            observations.append((EDITION, code, "remittances", fy, value, "million USD", "transfers"))
        for metric, value in country.get("survey", {}).items():
            observations.append((EDITION, code, metric, "2020", value, SURVEY_UNITS[metric], "costs"))
        for metric, value in country.get("thresholds", {}).items():
            basis = "day" if metric.startswith("daily") else "hour" if metric == "hourly" else "month"
            observations.append((EDITION, code, metric, EDITION, value, country["currency"] + "/" + basis,
                                 code.lower() + "_pay"))
    for row in observations:
        value = Decimal(str(row[4]))
        if not value.is_finite() or value < 0 or value.as_tuple().exponent < -2:
            raise ValueError(row[:4])
    return {"destination_sources": sources, "destination_profiles": profiles,
            "destination_observations": observations}


def ensure_snapshot(execute, *, install=False):
    # The migration transaction serializes installers. Never update or ignore a conflicting key.
    for table, expected in rows().items():
        actual = list(execute(f"SELECT * FROM {table} WHERE edition=?", (EDITION,)))
        if install and not actual:
            for start in range(0, len(expected), 100):
                batch = expected[start:start+100]
                marks = "(" + ",".join("?" for _ in batch[0]) + ")"
                execute(f"INSERT INTO {table} VALUES " + ",".join(marks for _ in batch),
                        tuple(value for row in batch for value in row))
            actual = list(execute(f"SELECT * FROM {table} WHERE edition=?", (EDITION,)))
        if table == "destination_observations":
            actual = [(*r[:4], Decimal(str(r[4])), *r[5:]) for r in actual]
            expected = [(*r[:4], Decimal(str(r[4])), *r[5:]) for r in expected]
        if sorted(actual) != sorted(expected):
            raise RuntimeError(f"Conflicting or incomplete {table} snapshot for {EDITION}")


def catalogue(db):
    with db.transaction() as execute:
        sources = {k: (title, url) for _, k, title, url in execute(
            "SELECT * FROM destination_sources WHERE edition=?", (EDITION,))}
        profiles = {code: json.loads(p) for _, code, p in execute(
            "SELECT * FROM destination_profiles WHERE edition=?", (EDITION,))}
        for _, code, metric, period, value, _, source in execute(
                "SELECT * FROM destination_observations WHERE edition=?", (EDITION,)):
            group, key = ("survey" if source == "costs" else "thresholds", metric)
            if metric in ("placements", "remittances"):
                group, key = metric, period
            profiles[code].setdefault(group, {})[key] = float(value)
    return dict(checked=EDITION, sources=sources, countries=[profiles[k] for k in COUNTRIES])


def normalized(s):
    return normalize("NFC", s).casefold().translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789"))


# Include combining marks in the boundary check for Bengali names.
NAMES = {code: re.compile(r"(?<![\w\u0980-\u09ff])(?:" + "|".join(
    re.escape(normalized(name)) for name in [c["en"], c["bn"], *c["aliases"]]
) + r")(?![\w\u0980-\u09ff])") for code, c in COUNTRIES.items()}
LOCAL = {"SA": r"sar|সৌদি রিয়াল", "QA": r"qar|qr|কাতারি রিয়াল", "MY": r"myr|rm|রিঙ্গিত|আরএম",
         "SG": r"sgd|s\$|সিঙ্গাপুরি ডলার", "AE": r"aed|dhs?|দিরহাম", "BN": r"bnd|b\$|ব্রুন(?:াই|েই) ডলার"}
CURRENCY = {code: re.compile(r"(?<![a-z])(?:" + normalized(tokens) + r")(?![a-z])")
            for code, tokens in LOCAL.items()}
AMOUNT = r"(?<![\d.,])(?:\d{1,3}(?:,\d{3})+|\d{1,8})(?:\.\d{1,2})?(?!\d|[.,]\d)"
PAY_LABEL = re.compile(r"\b(?:salary|basic|wage|monthly pay|fixed pay)\b|বেতন|মজুরি")
UNCLEAR = re.compile(r"\b(?:gross|net|weekly|hourly|yearly|annual|daily|not|to|per day|per hour|fee|fees|deposit|cost|deduct|deduction|allowance)\b|"
                     r"[-–—]|/hr|/day|সাপ্তাহিক|দৈনিক|থেকে|নয়|ফি|ভাতা|খরচ|না(?:\s|$)|\d\s*[kK]\b")


def destination(text):
    matches = {key for key, pattern in NAMES.items() if pattern.search(text)}
    if re.search(r"\bvietnam\b|ভিয়েতনাম", text):
        matches.add("VN")
    return matches


def table_amount(text, code):
    """A notice can state pay in a table. The column heading names it and every row must agree."""
    lines = text.split("\n")
    for at, line in enumerate(lines):
        if not re.search(r"মাসিক ম[ূু]ল বেতন|monthly basic (?:salary|wage|pay)|basic monthly (?:salary|wage|pay)", line) or re.search(r"\d", line):
            continue
        token = CURRENCY[code].pattern
        found = [m[1] or m[2] for row in lines[at + 1:at + 9]
                 for m in re.finditer(rf"(?:{token})\s*({AMOUNT})|({AMOUNT})\s*(?:{token})", row)]
        values = {float(x.replace(",", "")) for x in found}
        # Every mention in the document must be one of these cells.
        if len(values) == 1 and len(found) == len(CURRENCY[code].findall(text)):
            return values.pop()


def local_amount(raw, code):
    """Only show a single labelled amount. Never infer a pay period or convert it."""
    text = normalized(raw)
    # The reader checked this line against the paper, so it wins over a misread scan.
    if confirmed := re.findall(r"^confirmed pay: *(.+)$", text, re.M):
        text = confirmed[-1]
    currencies = [k for k, pattern in CURRENCY.items() for _ in pattern.finditer(text)]
    if set(currencies) != {code} or re.search(r"\busd\b|(?<!s)\$", text):
        return None
    if (value := table_amount(text, code)):
        return dict(currency=COUNTRIES[code]["currency"], amount=value)
    if len(currencies) != 1:
        return None
    line = next(s for s in re.split(r"[\n;|।]|\.\s", text) if CURRENCY[code].search(s))
    if not PAY_LABEL.search(line) or UNCLEAR.search(line):
        return None
    token = CURRENCY[code].pattern
    match = re.search(rf"(?:{token})\s*({AMOUNT})|({AMOUNT})\s*(?:{token})", line)
    if not match or re.search(r"\d", line[:match.start()] + line[match.end():]):
        return None
    value = Decimal((match[1] or match[2]).replace(",", ""))
    if 0 < value <= 10**7:
        return dict(currency=COUNTRIES[code]["currency"], amount=float(value))
