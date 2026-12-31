"""Conservative, page-local evidence. No inference from missing pay components."""

from decimal import Decimal
import re
import textwrap
from unicodedata import normalize

from pydantic import BaseModel, Field, StrictBool


# Match complete statements. Substrings can drop negations or conditions.
TERMS = {
    "food": r"free food|food (?:is )?free|খাবার ফ্রি|الطعام مجاني",
    "paid_food": r"food at employee['’]s expense|খাবার নিজের খরচে|الطعام على نفقة العامل",
    "housing": r"accommodation provided|আবাসনের ব্যবস্থা আছে|السكن متوفر",
    "paid_housing": r"accommodation at employee['’]s expense|আবাসন নিজের খরচে|السكن على نفقة العامل",
    "fixed_overtime": r"guaranteed overtime|ওভারটাইম নিশ্চিত|العمل الإضافي مضمون",
    "overtime": r"overtime subject to availability|ওভারটাইম অনিশ্চিত|العمل الإضافي حسب الحاجة",
}
PERIODS = {
    "hours_day": (
        24, r"(?:working hours: *)?(\d{1,2}) hours? ?(?:/ ?|per )day",
        r"(?:কর্ম ?ঘ[ণন]্টা:? )?দৈনিক (\d{1,2})(?: \([^)]*\))? ঘ[ণন]্টা(?:, সপ্তাহে .*)?", r"ساعات العمل: *(\d{1,2}) ساعة يوميا",
    ),
    "hours_week": (
        168, r"(?:working hours: *)?(\d{1,3}) hours? ?(?:/ ?|per )week",
        r"সাপ্তাহিক (\d{1,3}) ঘণ্টা", r"ساعات العمل: *(\d{1,3}) ساعة أسبوعيا",
    ),
    "leave_year": (365, r"annual leave: *(\d{1,3}) days?", r"বার্ষিক ছুটি: *(\d{1,3}) দিন", r"الإجازة السنوية: *(\d{1,3}) يوما"),
    "months": (600, r"(\d{1,3}) months?", r"(\d{1,3}) মাস", r"مدة العقد: *(\d{1,3}) شهرا"),
}


# Full sentences used in standard contracts. Each rule needs its subject and its verb.
WORKER = r"(?:employee|worker|helper|dsw|hsw|second party|he/she|she/he)\b"
EMPLOYER = r"(?:employer|company|first party)\b"
GIVES = rf"{EMPLOYER}[^:]{{0,40}}\b(?:shall|will|must|agrees? to)\s+(?:also\s+)?(?:provide|furnish|supply|give)\b"
SENTENCES = {
    "food": rf"{GIVES}.*\b(?:food|meals)\b",
    "housing": rf"{GIVES}.*\b(?:living quarters|accommodation|housing|lodging)\b",
    "medical_paid": rf"{EMPLOYER}.*\b(?:bear|pay|cover)\b.*\bmedical\b|\bfree medical\b",
    "ticket_paid": rf"{EMPLOYER} (?:shall|will) (?:pay for|provide|bear)\b.*\btransportation\b.*\bback\b"
                   r"|\bfree transportation\b.*\bback\b",
    "passport_kept": r"\bpassports?\b.*\b(?:shall|will|must) remain in (?:her/his|his/her|his|her|their|the worker'?s?) possession\b",
    "passport": rf"\bpassports?\b.*\b(?:kept|held|retained|surrendered)\b.*\b{EMPLOYER}|{EMPLOYER}.*\b(?:keep|hold|retain)\b.*\bpassports?\b",
    "no_deductions": rf"{EMPLOYER} (?:shall|will|must|may) not deduct\b",
    "deductions": rf"{EMPLOYER} (?:shall|will|may|can) deduct\b",
    "exit_cost": rf"\b{WORKER}.*\bshall (?:pay\b.*\b(?:month'?s'? wages|months'? (?:wages|salary)|equivalent to)|shoulder\b.*\b(?:repatriation|return))",
}
NEGATED = re.compile(r"\b(?:not|no|never|unless|except|without|deduct\w*|own expense|employee'?s expense)\b")
NUMBER = r"(?:[a-z]+ *)?\(? *(\d{1,3}) *\)?"
WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}


def sentences(text):
    """Rejoin wrapped lines. Scanned bilingual pages leave stray non-Latin text between words."""
    text = text.replace("’", "'").replace("‘", "'")
    text = re.sub(r"[^\x00-\x7f]+", " ", text)
    for part in re.split(r"\.(?!\d)|;|\n(?=\W{0,4}(?:\d{1,2}|[a-z])[.,:)] ?[A-Z])", text):
        # Text without full stops would make the patterns slow, so read it in pieces.
        yield from textwrap.wrap(" ".join(part.split()), 500)


def prose(text):
    for quote in sentences(text):
        low = quote.lower()
        plain = re.sub(r"free of (?:charge|cost)|(?:at )?no (?:cost|charge)|without (?:any )?charg\w+", " ", low)
        short = quote if len(quote) <= 180 else quote[:180].rsplit(" ", 1)[0] + "…"
        for kind, pattern in SENTENCES.items():
            if not re.search(pattern, low):
                continue
            if kind in {"food", "housing", "medical_paid", "ticket_paid", "passport", "deductions"} and NEGATED.search(
                    plain.replace("deduct", "", 1) if kind == "deductions" else plain):
                continue
            yield dict(quote=short, kind=kind)
        # The term of this contract, not a renewal or a notice period.
        if re.search(r"\bcontract (?:duration|period)\b|\bcontract shall be valid\b|\b(?:duration|period|term) of (?:the |this )?contract\b", low) \
                and not re.search(r"\b(?:renew\w*|exten\w*|another|terminat\w*|notice)\b", low):
            if match := re.search(rf"(?:{NUMBER}|\b({'|'.join(WORDS)})) *(years?|yrs?|months?)\b", low):
                value = int(match[1]) if match[1] else WORDS[match[2]]
                value *= 1 if match[3].startswith("month") else 12
                if 0 < value <= 600:
                    yield dict(quote=short, kind="months", value=value)
        # Leave for every two years is a different unit and is left for the reader.
        if re.search(r"\b(?:annual|vacation|paid) leave\b", low) and re.search(r"\b(?:every|per|each|a) year\b|\bannual leave\b", low) \
                and not re.search(r"\b(?:two|three|\d) years\b", low):
            if match := re.search(NUMBER + r"[a-z ]{0,20} days?\b", low):
                if 0 < int(match[1]) <= 365:
                    yield dict(quote=short, kind="leave_year", value=int(match[1]))


def findings(pages):
    """Supply actual pages in document order, never split pages on blank lines."""
    rows = labels(pages)
    known = {(row["kind"], row.get("value")) for row in rows}
    for page, text in enumerate(pages, 1):
        for row in prose(text):
            key = row["kind"], row.get("value")
            if key not in known:
                known.add(key)
                rows.append(dict(page=page, **row))
    return rows


def labels(pages):
    """Short complete statements, as offers and the sample write them."""
    rows = []
    for page, text in enumerate(pages, 1):
        for part in re.split(r"[|•;؛।\r\n]|\.(?!\d)", text):
            quote = part.strip()
            if not quote:
                continue
            normalized = normalize("NFC", " ".join(quote.split()).casefold())
            for kind, pattern in TERMS.items():
                if re.fullmatch(normalize("NFC", pattern), normalized):
                    rows.append(dict(page=page, quote=quote, kind=kind))
            for kind, (maximum, *patterns) in PERIODS.items():
                for pattern in patterns:
                    match = re.fullmatch(normalize("NFC", pattern), normalized)
                    if match and 0 < (value := int(match[1])) <= maximum:
                        rows.append(dict(page=page, quote=quote, kind=kind, value=value))
                        break
    return rows


DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
LABELS = {
    "basic": ("basic", "basic salary", "basic pay", "basic wage", "basic wages", "মূল বেতন", "الراتب الأساسي"),
    "overtime": ("overtime", "overtime pay", "total overtime pay", "ওভারটাইম", "العمل الإضافي"),
    "allowance": ("allowance", "allowances", "total allowances", "মোট ভাতা", "ভাতা", "البدلات"),
    "deductions": ("deductions", "deduction", "total deductions", "মোট কর্তন", "কর্তন", "الخصومات"),
    "net": ("net pay", "net salary", "net wages", "নিট বেতন", "হাতে পাওয়া", "صافي الراتب"),
    "bonus": ("bonus", "annual bonus", "বোনাস"),
}
NEEDED = LABELS.keys() - {"bonus"}
# Many slips name the currency once or never. Then it stays open and the reader confirms it.
MONEY = "USD|SAR|AED|QAR|KWD|OMR|BHD|JOD|MYR|SGD|BND|EUR|GBP|KRW|JPY|MUR|IQD|LYD|AUD|BDT"
SLIP = re.compile(r"(?P<label>\D+?)\s*(?:\([^)]*\))?\s*[:：]?\s*(?<![A-Za-z])(?P<currency>" + MONEY + r"|\$|S\$|RM|৳)?\s*"
                  r"(?P<value>\d{1,3}(?:,\d{2,3})*,\d{3}|\d{1,8})(?P<cents>\.\d{1,2})?\s*(?P<after>" + MONEY + r")?\s*(?:\([A-Z]\))?", re.I)
BY_LABEL = {normalize("NFC", name): field for field, names in LABELS.items() for name in names}


def payslip(pages):
    """Keep candidates separate from user confirmation and reject repeated labels."""
    fields = {}
    invalid = set()
    for page, text in enumerate(pages, 1):
        # Singapore's official slip puts this note between a label and its amount.
        for line in re.sub(r"\s*\n\(breakdown shown below\)", "", text, flags=re.I).splitlines():
            match = SLIP.fullmatch(line.strip().translate(DIGITS))
            label = match["label"] if match else line.replace("：", ":").partition(":")[0]
            label = normalize("NFC", " ".join(label.strip(" :-").split()).casefold())
            key = "net" if label.endswith((" net pay", " net salary")) else BY_LABEL.get(label)
            if not key:
                continue
            code = ((match["currency"] or match["after"] or "") if match else "").upper()
            code = {"RM": "MYR", "S$": "SGD", "৳": "BDT", "$": ""}.get(code, code)
            if not match or key in fields or key in invalid:
                invalid.add(key)
                fields.pop(key, None)
                continue
            fields[key] = dict(page=page, quote=line.strip(), currency=code or None,
                               value=Decimal(match["value"].replace(",", "") + (match["cents"] or "")))
    return dict(fields=fields, invalid=sorted(invalid))


class Confirmation(BaseModel):
    same_job: StrictBool
    full_month: StrictBool
    no_absence: StrictBool
    confirmed: StrictBool
    monthly_basic: Decimal = Field(gt=0, le=10**7, decimal_places=2)
    currency: str = Field(pattern="^[A-Z]{3}$")


def compare_basic(slip, check: Confirmation):
    fields = slip["fields"]
    ask = "deductions" not in fields or fields["deductions"]["value"] > 0
    change = None
    if (
        check.confirmed and check.same_job and check.full_month and check.no_absence
        and not slip["invalid"] and fields.keys() >= NEEDED
        and all(item["currency"] in (check.currency, None) for item in fields.values())
    ):
        amounts = {key: item["value"] for key, item in fields.items()}
        gross = amounts["basic"] + amounts["overtime"] + amounts["allowance"] + amounts.get("bonus", 0)
        if gross - amounts["deductions"] == amounts["net"]:
            change = amounts["basic"] - check.monthly_basic
        else:
            ask = True
    return dict(change=change, ask_deductions=ask)


def compare_terms(offer, contract, same_job):
    """Compare like units only and keep the original claims available for review."""
    groups = {
        "hours": {"hours_day", "hours_week"},
        "months": {"months"},
        "leave": {"leave_year"},
        "food": {"food", "paid_food"},
        "housing": {"housing", "paid_housing"},
        "overtime": {"overtime", "fixed_overtime"},
    }
    result = {}
    counts = dict(matched=0, mismatch=0, missing=0, unverified=0)
    for field, kinds in groups.items():
        before, after = ([item for item in rows if item["kind"] in kinds]
                         for rows in (offer, contract))
        first, second = ({(item["kind"], item.get("value")) for item in rows}
                         for rows in (before, after))
        status = "unverified"
        if not first or not second:
            status = "missing"
        elif same_job and len(first) == len(second) == 1:
            if first == second:
                status = "matched"
            elif field != "hours" or before[0]["kind"] == after[0]["kind"]:
                status = "mismatch"
        counts[status] += 1
        result[field] = {
            "status": status,
            "offer": list(dict.fromkeys(item["quote"] for item in before)),
            "contract": list(dict.fromkeys(item["quote"] for item in after)),
        }
    return result, counts
