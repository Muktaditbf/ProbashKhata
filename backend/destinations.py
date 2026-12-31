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


# Bangla adds the case to the name, as in "কুয়েতে", "জর্ডানের" and "দুবাইতে".
CASE = normalized("(?:য়ের|য়ে|ের|েই|ে|তে|র|য়)?")
MORE = {"OM": ["Muscat", "মাস্কাট"], "SA": ["Saudi", "Dammam", "দাম্মাম"], "KR": ["Korea", "কোরিয়া"], "MY": ["মালয়শিয়া", "মালেশিয়া"]}
# Include combining marks in the boundary check for Bengali names.
NAMES = {code: re.compile(r"(?<![\w\u0980-\u09ff])(?:" + "|".join(
    re.escape(normalized(name)) for name in [c["en"], c["bn"], *c["aliases"], *MORE.get(code, [])]
) + r")" + CASE + r"(?![\w\u0980-\u09ff])") for code, c in COUNTRIES.items()}


def near(token):
    """"Sdn. Bhd." and "Sr. Electrician" are not money. Such letters count only beside a number."""
    return rf"(?:{token})(?=\.?\s*\d)|(?<=\d)(?:{token})|(?<=\d\s)(?:{token})"


# Riyal and dinar name several currencies. They are read as the money of the one country in the paper.
LOCAL = {"SA": near("sr") + r"|sar|(?:saudi )?(?:riyal|rial)s?|(?:সৌদি )?রিয়াল", "QA": near("qr") + r"|qar|(?:qatari )?(?:riyal|rial)s?|(?:কাতারি )?রিয়াল",
         "OM": r"omr|(?:omani )?(?:riyal|rial)s?|(?:ওমানি )?রিয়াল", "MY": r"myr|rm|ring?git|রি(?:ঙ্গি|ংগি)ত|আরএম",
         "SG": r"sgd|s\$|সিঙ্গাপুরি ডলার", "AE": r"aed|dhs?|d[ie]rh[ae]ms?|দিরহাম", "BN": r"bnd|b\$|ব্রুন(?:াই|েই) ডলার",
         "KW": near("kd") + r"|kwd|(?:kuwaiti )?dinars?|(?:কুয়েতি )?দিনার", "BH": near(r"(?<!sdn )(?<!sdn\. )(?<!sdn\.)bhd|bd") + r"|(?:bahraini )?dinars?|(?:বাহরাইনি )?দিনার",
         "JO": near("jd") + r"|jod|(?:jordanian )?dinars?|(?:জর্ডানি(?:য়ান)? )?দিনার|জেডি", "LY": r"lyd|(?:libyan )?dinars?|(?:লিবি(?:য়ান|য়) )?দিনার",
         "IQ": r"iqd|(?:iraqi )?dinars?|(?:ইরাকি )?দিনার", "IT": r"eur|euros?|€|ইউরো", "DE": r"eur|euros?|€|ইউরো",
         "KR": r"krw|won|₩|(?<![\u0980-\u09ff])ওন(?![\u0980-\u09ff])", "JP": r"jpy|¥|yen|ইয়েন", "GB": r"gbp|£|পাউন্ড",
         "MU": near("rs") + r"|mur|mauritian rupees?|(?:মরিশিয়ান )?রুপি", "AU": r"aud|a\$"}
CURRENCY = {code: re.compile(r"(?<![a-z])(?:" + normalized(tokens) + r")(?![a-z])")
            for code, tokens in LOCAL.items()}
# 2,060,000 and 20,60,000 are both in use.
AMOUNT = r"(?<![\d.,])(?:\d{1,3}(?:,\d{2,3})*,\d{3}|\d{1,8})(?:\.\d{1,2})?(?!\d|[.,]\d)"
PAY_LABEL = re.compile(r"\b(?:salary|basic|wages?|monthly pay|fixed pay|bet[ao]n)\b|বেতন|মজুরি|বেসিক|স্যালারি")
BASIC = re.compile(normalized(r"\bbasic\b|\bmul bet[ao]n\b|ম[ূু]ল বেতন|বেসিক"))
OTHER = re.compile(normalized(
    r"\b(?:allowances?|food|overtime|ot|transport\w*|accommodation|housing|fees?|deposit|costs?|fine|penalty|deduct\w*|medical|"
    r"levy|visa|bonus|loan|advance|total|khawa|khabar|khoroch|joma|ogrim)\b|মোট|ভাতা|খাবার|খাওয়া|ফি|খরচ|জমা|জরিমানা|ওভারটাইম|মেডিকেল|ভিসা|কর্তন|বোনাস|অগ্রিম|ঋণ"))
UNCLEAR = re.compile(normalized(
    r"\b(?:gross|net|weekly|hourly|yearly|annual|daily|not|to|per day|per hour|per week|per year|per annum|an hour|a day|fee|fees|deposit|cost|deduct|deduction|allowance|theke|na|soptahe|protidin|dine|ghontay)\b|"
    r"[-–—]|/hr|/day|/week|সাপ্তাহিক|দৈনিক|বার্ষিক|বছরে|ঘণ্টায়|প্রতিদিন|দিনে|থেকে|নয়|ফি|ভাতা|খরচ|না(?:\s|$)|\d\s*[kK]\b"))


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


def labelled_amount(parts, code):
    """One amount called pay. Food, fees and overtime are other money. Anything left open means no answer."""
    token = CURRENCY[code].pattern
    values, basics = set(), set()
    for part in parts:
        money = list(re.finditer(rf"(?:{token})\s*({AMOUNT})|({AMOUNT})\s*(?:{token})", part))
        if not money:
            if re.search(rf"(?:{token})\W{{0,2}}\d|\d\W{{0,2}}(?:{token})", part):
                return None
            continue
        pay = PAY_LABEL.search(part)
        if OTHER.search(part) and not pay:
            continue
        match = money[0]
        if not pay or len(money) > 1 or UNCLEAR.search(part) or re.search(r"\d", part[:match.start()] + part[match.end():]):
            return None
        value = Decimal((match[1] or match[2]).replace(",", ""))
        values.add(value)
        if BASIC.search(part):
            basics.add(value)
    values = basics or values
    if len(values) == 1 and 0 < (value := values.pop()) <= 10**7:
        return float(value)


def local_amount(raw, code):
    """Only show a single labelled amount. Never infer a pay period or convert it."""
    text = normalized(raw)
    # The reader checked this line against the paper, so it wins over a misread scan.
    if confirmed := re.findall(r"^confirmed pay: *(.+)$", text, re.M):
        text = confirmed[-1]
    if code not in CURRENCY:
        return None
    # "1200/-" closes an amount and "Salary- 1200" opens one. Neither dash is a range.
    text = re.sub(r"(?<=\d)\s*/[-=]", " ", text)
    text = re.sub(rf"({PAY_LABEL.pattern})\s*[-–—]\s*", r"\1 ", text)
    own = [m.span() for m in CURRENCY[code].finditer(text)]
    # "Kuwaiti dinar" in a paper for Jordan is another currency, plain "dinar" is not.
    foreign = [m for k, pattern in CURRENCY.items() if k != code for m in pattern.finditer(text)
               if not any(a <= m.start() and m.end() <= b for a, b in own)]
    if not own or foreign:
        return None
    value = table_amount(text, code)
    if not value:
        if re.search(r"\busd\b|\bus\$|(?<![a-z])\$|মার্কিন ডলার", text):
            return None
        value = labelled_amount(re.split(r"[\n;|।]|\.\s", text), code) or \
            labelled_amount(re.split(r"[\n;|।+]|\.\s|,\s|(?<!\d)\s[-–—]\s|\s[-–—]\s(?!\D{0,4}\d)", text), code)
    return dict(currency=COUNTRIES[code]["currency"], amount=value) if value else None
