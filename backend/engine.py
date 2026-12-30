"""Compare source-bound claims. No remote lookup and no inferred fraud score."""

import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from math import ceil
from pydantic import BaseModel, Field

PDF = (
    "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/"
    "V2Ministry/o/office-probashi/2026/11/9f9ccf2e-8e16-4efa-9a5b-14ce9d8bfc41.pdf"
)
# Never mix fixtures into the published snapshot.
ROWS = {
    "RLDEMO": [
        ("Factory A", "Plastic Technician", 300),
        ("Builder B", "Construction Technician", 345),
    ],
    "RL2062": [
        (
            "Atlantis Plastic Joint Stock Company",
            "Plastic Product Production Technician",
            300,
        ),
        ("ACT Construction Company Limited", "Construction Technician", 345),
    ],
}
BN = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
PAIRS = {
    "food": (
        r"free food|food (?:is )?free|খাবার ফ্রি",
        r"food at employee.s expense|খাবার নিজের",
    ),
    "overtime": (r"overtime subject to availability|ওভারটাইম অনিশ্চিত", None),
    "housing": (r"accommodation provided", None),
    "passport": (r"retain (?:your )?passport|passport held by", None),
    "deductions": (r"subject to deductions", None),
    "pay_now": (
        r"(?:আজই|today|immediately|এখনই).{0,45}?(?:পাঠান|দিন|pay|send)|(?:pay|send).{0,45}?today",
        None,
    ),
    "receipt": (r"রসিদ পরে|রশিদ পরে|receipt later", None),
}


class Check(BaseModel):
    offer: str = Field(min_length=1, max_length=16000)
    contract: str = Field("", max_length=16000)


def clean(s):
    return re.sub(r"\s+", " ", s.translate(BN).replace(",", "").lower()).strip()


def contains(text, name):
    return bool(re.search(r"(?<!\w)" + re.escape(name.lower()) + r"(?!\w)", text))


def salary(s):
    # Separate dates before looking for a numeric range next to a currency.
    s = re.sub(
        r"(?<!\d)(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})(?!\d)",
        " DATE ", s,
    )
    hits = re.findall(
        r"(?<![a-z])(?:usd|\$)\s*([0-9]+(?:\.[0-9]+)?)|(\d+(?:\.\d+)?)\s*(?:usd\b|ডলার)",
        s,
    )
    values = {float(a or b) for a, b in hits}
    if len(values) != 1 or re.search(
        r"(?:usd|\$)\s*\d+\s*(?:[-–—]|to|থেকে)\s*\d|\d\s*(?:[-–—]|to|থেকে)\s*\d+\s*(?:usd|ডলার)|gross|net pay|weekly|hourly|yearly|per day|annual|/hr|সাপ্তাহিক|দৈনিক",
        s,
    ):
        return None
    value = values.pop()
    return value if 0 < value <= 10000000 else None


def basis(s):
    return bool(re.search("basic|মূল বেতন", s) and re.search(r"month|মাস", s))


AGENCIES = {"RL2062": "SUNDARBAN OVERSEAS", "RLDEMO": "Agency Demo"}


def agency_status(rl, offer, today):
    if rl not in AGENCIES:
        return "unknown"
    if rl == "RL2062" and today > date(2028, 5, 31):
        return "expired"
    names = re.findall(
        r"(?<!\w)(?:agency(?: name)?|এজেন্সি(?:র নাম)?)[ \t]*[:：][ \t]*([^\n|;•]*)",
        offer, re.I,
    )
    if any(" ".join(name.split()).casefold() != AGENCIES[rl].casefold() for name in names):
        return "conflict"
    return "listed"


def pressure_quote(text):
    # A warning in one sentence cannot cancel a demand in another.
    for part in re.split(r"[.!?;।\n]+", text):
        if re.search(
            r"\b(?:do not|don't|don’t|never)\s+(?:pay|send)\b|no payment|"
            r"(?:পাঠাবেন|দেবেন|দিন|করবেন|দিতে হবে|পাঠাতে হবে)\s+না",
            part, re.I,
        ):
            continue
        if match := re.search(PAIRS["pay_now"][0], part, re.I):
            return match.group()


def analyze(query):
    text, contract = map(clean, (query.offer, query.contract))
    ids = set(re.findall(r"\brl[\s-]*(demo|\d+)\b", text))
    rl = "RL" + ids.pop().upper() if len(ids) == 1 else ""
    demo = rl == "RLDEMO"
    today = datetime.now(timezone(timedelta(hours=6))).date()
    licensed = agency_status(rl, query.offer, today) == "listed"
    context = (
        contains(text, "demo-01") if demo else
        contains(text, "048.31.0016.26.348")
        and re.search(
            r"(?<!\d)(?:29[./ -]12[./ -]2026|2026-12-29|29 ডিসেম্বর 2026)(?!\d)",
            text,
        )
    )
    rows = ROWS.get(rl, [])
    employers = [r for r in rows if contains(text, r[0])]
    positions = [r for r in rows if contains(text, r[1])]
    # Salary is deliberately excluded from the identity join.
    unique = len(employers) == len(positions) == 1 and employers == positions
    target = (
        employers[0]
        if unique and context and (contains(text, "vietnam") or contains(text, "ভিয়েতনাম"))
        else None
    )
    pay = salary(text)
    different_job = any(
        (contains(contract, r[0]) or contains(contract, r[1])) and r != target
        for r in rows
    )
    other = salary(contract) if not different_job else None
    comparable = bool(target and pay and demo and basis(text))
    cross = (
        next((r for r in rows if r != target and r[2] == pay), None)
        if target and pay
        else None
    )
    difference = pay - target[2] if comparable else None
    status = "unverified"
    if comparable:
        status = "mismatch" if difference else "matched"
    elif not re.search(r"usd|ডলার|\$|\d+\s*(?:sar|রিয়াল|টাকা|bdt)", text):
        status = "missing"
    clauses = []
    for key, (yes, no) in PAIRS.items():
        for label, s in [("offer", query.offer), ("contract", query.contract)]:
            for pattern, kind in ((yes, key), (no, "paid_food")):
                if kind == "pay_now":
                    if quote := pressure_quote(s):
                        clauses.append(dict(source=label, kind=kind, quote=quote))
                    continue
                if pattern and (m := re.search(pattern, s, re.I)):
                    clauses.append(dict(source=label, kind=kind, quote=m.group()))
    same_job = bool(
        target and contains(contract, target[0]) and contains(contract, target[1])
    )
    change = (
        other - pay
        if pay and other and same_job and basis(text) and basis(contract)
        else None
    )
    return dict(
        rl=rl,
        sample=demo,
        license=licensed,
        company=AGENCIES.get(rl) if licensed else None,
        status=status,
        pay=pay,
        reference=target,
        cross=cross,
        delta=difference,
        contractPay=other,
        change=change,
        clauses=clauses,
        url=PDF if rl == "RL2062" else None,
        missingRL=not ids and not rl,
        monthly=basis(text),
        contractMonthly=basis(contract) and same_job,
    )


class Budget(BaseModel):
    wage: Decimal = Field(ge=0, le=10**7)
    cost: Decimal = Field(ge=0, le=10**10)
    rate: Decimal = Field(gt=0, le=100000)
    living: Decimal = Field(ge=0, le=10**8)
    family: Decimal = Field(ge=0, le=10**8)
    months: int = Field(ge=1, le=600)
    extra: Decimal = Field(default=Decimal("0"), ge=0, le=10**7)


def budget(b):
    left = (b.wage + b.extra) * b.rate - b.living - b.family
    return dict(
        left=float(left),
        months=0 if not b.cost else ceil(b.cost / left) if left > 0 else None,
        balance=float(left * b.months - b.cost),
        limit=float(max(0, left * b.months)),
    )
