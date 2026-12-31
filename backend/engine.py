"""Compare source-bound claims. No remote lookup and no inferred fraud score."""

import re
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from math import ceil
from unicodedata import normalize
from pydantic import BaseModel, Field

from .destinations import CURRENCY as LOCAL_CURRENCY, destination, local_amount
from .registry import DIRECTORY, CHECKED, SOURCE
from .permissions import PERMISSIONS, Job, cited, dated
from .evidence import SENTENCES, TERMS, findings, compare_terms
from .stated import stated as read_names, subject
from .circulars import circular

# Fictional rows for the sample. Never mix them into the published permissions.
DEMO = dict(currency="USD", basis="basic_monthly", fee=None, country=["Vietnam", "ভিয়েতনাম"], jobs=[
    Job("Factory A", "Plastic Technician", 300, 300),
    Job("Builder B", "Construction Technician", 345, 345),
])
BN = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
WARNINGS = {
    "passport": r"retain (?:your )?passport|passport held by",
    "deductions": r"subject to deductions",
    "return_ticket": r"return ticket at (?:employee|worker)['’]s expense|ফেরার টিকিট নিজের খরচে",
    "medical": r"medical expenses paid by (?:the )?(?:employee|worker)|চিকিৎসা নিজের খরচে",
    "probation": r"probation(?:ary)? period|পরীক্ষাকাল|فترة التجربة",
    "termination": r"termination without notice|বিনা নোটিশে বরখাস্ত|إنهاء دون إشعار",
    "no_worker_cost": r"কোনো? (?:প্রকার )?অর্থ ব্যয় করতে হবে না|শূন্য অভিবাসন ব্যয়|zero[- ](?:migration )?cost",
    "receipt": r"রসিদ পরে|রশিদ পরে|receipt later",
}
# Banglish: Bangla typed in English letters, as most brokers write.
_NOW = r"\b(?:aj|aji|aj e|ajke|ajkei|ekhoni|ekhuni|akhoni)\b"
_SUM = r"(?:\b(?:taka|tk|ha[jz]ar|lakh|lac)\b|\b\d+k\b)"
_GIVE = r"\b(?:pathan|pathaben|pathay|diben|den|din|diye|ko?ren|korun|korben|lagbe|dite hobe)\b"
PRESSURE = (
    rf"{_NOW}.{{0,30}}?{_SUM}.{{0,20}}?{_GIVE}|{_SUM}.{{0,45}}?{_GIVE}.{{0,15}}?{_NOW}|"
    r"(?:টাকা|লাখ|হাজার).{0,12}(?:এখনই|এখনি|আজই|আজকের মধ্যে).{0,15}(?:লাগবে|দিন|দেন|পাঠান)|আজকের মধ্যে.{0,30}(?:দিলে|দিন|দেন|পাঠান)|"
    r"(?:আজই|today|immediately|এখনই).{0,45}?(?:পাঠান|দিন|বিকাশ কর|নগদ কর|জমা কর|pay|send)"
    r"|(?:pay|send).{0,45}?today"
)


# An amount beside any currency means pay is written, even if it cannot be compared.
CURRENCY = (r"(?:\$|\b(?:usd|eur|euro|sar|bdt|aed|qar|kwd|omr|myr|jpy|yen|rub|rubles?|vnd|krw|rsd|dinars?|riyals?)\b"
            r"|ডলার|ইউরো|রিয়াল|টাকা|দিনার|রিঙ্গিত|রুবল|ইয়েন)")
MONEY = normalize("NFC", rf"{CURRENCY}\s*\d|\d\s*{CURRENCY}")


class Check(BaseModel):
    offer: str = Field(min_length=1, max_length=16000)
    contract: str = Field("", max_length=16000)


def clean(s):
    return re.sub(r"\s+", " ", normalize("NFC", s).translate(BN).replace(",", "").lower()).strip()


def contains(text, name):
    return bool(re.search(r"(?<!\w)" + re.escape(normalize("NFC", name.lower())) + r"(?!\w)", text))


def salary(s):
    # Contracts also write 400 US $, US$ 400 and 400 US dollars.
    s = re.sub(r"(?:মার্কিন|ইউএস|আমেরিকান) ডলার", " usd ", s)
    s = re.sub(r"(?<![a-z])u\.?s\.? *(?:\$|dollars?\b|d\b)|(?<=\d) *dollars?\b", " usd ", s)
    # Separate dates before looking for a numeric range next to a currency.
    s = re.sub(
        r"(?<!\d)(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})(?!\d)",
        " DATE ", s,
    )
    # These are benefit or work-time labels, not the rate of pay.
    s = re.sub(r"\bannual leave\b|\bhours? per day\b|দৈনিক (?=\d+ ঘণ্টা)|সাপ্তাহিক (?=\d+ ঘণ্টা)", " ", s)
    hits = re.findall(
        r"(?<![a-z])(?:usd|\$)\s*([0-9]+(?:\.[0-9]+)?)|(\d+(?:\.\d+)?)\s*(?:usd\b|ডলার)",
        s,
    )
    values = {float(a or b) for a, b in hits}
    if len(values) != 1 or re.search(
        r"(?:usd|\$)\s*\d+\s*(?:[-–—]|to|থেকে)\s*\d|\d\s*(?:[-–—]|to|থেকে)\s*\d+\s*(?:usd|ডলার)|gross|net pay|weekly|hourly|yearly|per (?:day|week|hour)|annual|/hr|সাপ্তাহিক|দৈনিক",
        s,
    ):
        return None
    value = values.pop()
    return value if 0 < value <= 10000000 else None


def pay_line(s):
    """A long contract says gross or weekly about other things. Keep the words beside the pay."""
    hits = [m.start() for m in re.finditer(r"\$ *\d|\d *(?:u\.?s\.? *)?(?:\$|usd|dollars?|ডলার)|usd *\d", s)]
    if len(s) < 400 or not hits:
        return s
    # Scans add stray amounts, so prefer those labelled as pay. Two different ones stay ambiguous.
    paid = [at for at in hits if re.search(r"salary|wages?\b|\bpay\b|\bbasic\b|বেতন", s[max(0, at - 40):at])
            or re.match(r"(?:usd|\$)? *[\d.]+ *(?:u\.?s\.? *)?(?:\$|usd|dollars?|ডলার)? *(?:/|per |a |প্রতি )? ?(?:months?\b|monthly|মাস)", s[at:at + 30])]
    return " ".join(s[max(0, at - 60):at + 45] for at in paid)


def monthly(s):
    return bool(re.search(r"\bmonthly\b|(?:/|per |a ) *month\b|মাসিক|প্রতি মাস|/মাস", s))


def basis(s):
    return bool(re.search(r"\bbasic\b|ম[ূু]ল বেতন", s)) and monthly(s)


def trade_name(name):
    """Ignore company-form words and punctuation, never a differing name."""
    name = re.sub(r"^\s*(?:m/s|messrs|মেসার্স)\b\.?", " ", name.casefold())
    words = re.sub(r"[^\w]+", " ", name).split()
    return "".join(word for word in words if word not in {"ltd", "limited", "pte", "pvt"})


def named(text, jobs, field):
    """Names found in the text. A longer name hides the shorter one inside it."""
    found = {name for job in jobs if contains(text, clean(name := getattr(job, field)))}
    return {a for a in found if not any(a != b and contains(clean(b), clean(a)) for b in found)}


def comparable_pay(permission, offer):
    """The offer must label its pay the way the permission does."""
    if permission["currency"] != "USD":
        return False
    if permission["basis"] == "basic_monthly":
        return basis(offer)
    return permission["basis"] == "monthly" and monthly(offer) and not basis(offer)


def agency_names(offer):
    names = re.findall(
        r"(?<!\w)(?:agency(?: name)?|(?:এজেন্সি|এজে\S{2,3}ি)(?:র নাম)?)[ \t]*[:：][ \t]*([^\n|;•]*)",
        offer, re.I,
    )
    return [re.split(r"\b(?:rl|আরএল)\b", item, flags=re.I)[0].strip(" ,.-(") or item for item in names]


def agency_status(rl, offer, today):
    if rl == "RLDEMO":
        if not contains(clean(offer), "demo-01"):
            return "unknown"
        name = "Agency Demo"
    elif rl in DIRECTORY:
        name, state, expiry = DIRECTORY[rl]
        if state != "Active":
            return state.lower().replace(" ", "_")
        if today > expiry:
            return "expired"
    else:
        return "unknown"
    names = agency_names(offer)
    latin = [item for item in names if re.search("[a-z]", item, re.I)]
    if any(trade_name(item) != trade_name(name) for item in latin):
        return "conflict"
    # The register is in English, so a Bengali name needs the reader's own check.
    if len(latin) < len(names):
        return "name_unchecked"
    return "listed"


def pressure_quote(text):
    # A warning in one sentence cannot cancel a demand in another.
    for part in re.split(r"[.!?;।\n]+", text):
        if re.search(
            r"\b(?:do not|don't|don’t|never)\s+(?:pay|send)\b|no payment|"
            r"(?:পাঠাবেন|দেবেন|দিন|করবেন|দিতে হবে|পাঠাতে হবে)\s+না|\b(?:diben|deben|pathaben|korben)\s+na\b|\b(?:taka|tk)\s+(?:lagbe|lage)\s+na\b",
            part, re.I,
        ):
            continue
        if match := re.search(PRESSURE, part, re.I):
            return match.group()


def analyze(query):
    text, contract = map(clean, (query.offer, query.contract))
    places = destination(text)
    countries = places | destination(contract)
    mixed = len(countries) > 1
    code = next(iter(places)) if places and not mixed and "VN" not in places else None
    local = local_amount(query.offer, code) if code else None
    local_contract = local_amount(query.contract, code) if code else None

    def usd(value):
        # A bare dollar sign in a foreign offer does not establish USD.
        if mixed or any(pattern.search(value) for pattern in LOCAL_CURRENCY.values()):
            return None
        if countries - {"US", "VN"} and not re.search(r"\bu\.?s\.? *(?:\$|dollars?\b|d\b)|(?:মার্কিন|ইউএস|আমেরিকান) ডলার", value):
            return None
        return salary(value)

    ids = set(re.findall(r"(?<!\w)(?:rl|আরএল)[\s:-]*(demo|\d+)\b", text))
    # The register writes RL0549 where people write RL 549.
    ids = {x if x == "demo" else x.lstrip("0").zfill(4) for x in ids}
    rl = "RL" + ids.pop().upper() if len(ids) == 1 else ""
    demo = rl == "RLDEMO"
    today = datetime.now(timezone(timedelta(hours=6))).date()
    agency = agency_status(rl, query.offer, today)
    licensed = agency == "listed"
    # The same agency can have many permissions. Resolve one memo before looking at pay.
    memos = cited(text, clean)
    permission = None
    if demo:
        permission = DEMO if contains(text, "demo-01") and not memos else None
    elif len(memos) == 1 and memos[0]["rl"] == rl and not contains(text, "demo-01"):
        permission = memos[0] if dated(text, memos[0]["date"]) else None
    jobs = permission["jobs"] if permission else []
    # Any other known employer makes the job ambiguous. Roles repeat across letters.
    known = DEMO["jobs"] if demo else [job for row in PERMISSIONS for job in row["jobs"]]
    employers, roles = named(text, known, "employer"), named(text, jobs, "role")
    # Salary is deliberately excluded from the identity join.
    matches = [job for job in jobs if {job.employer} == employers and {job.role} == roles]
    target = (
        matches[0]
        if len(matches) == 1 and not mixed and any(contains(text, clean(name)) for name in permission["country"])
        else None
    )
    names = read_names(query.offer)
    noticed = None if mixed else circular(text, code, names["jobs"], local, basis(pay_line(text)), today)
    stated = pay_line(text)
    pay = usd(stated)
    different_job = bool(target and (
        named(contract, known, "employer") - {target.employer}
        or named(contract, jobs, "role") - {target.role}
    ))
    paid = pay_line(contract)
    other = usd(paid) if not different_job else None
    comparable = bool(target and pay and comparable_pay(permission, stated))
    alternatives = [
        [job.employer, job.role, job.low] for job in jobs
        if target and pay and permission["currency"] == "USD" and job != target
        and job.low <= pay <= job.high and not target.low <= pay <= target.high
    ]
    cross = alternatives[0] if len(alternatives) == 1 else None
    difference = None
    if comparable:
        difference = pay - min(max(pay, target.low), target.high)
    status = "unverified"
    if comparable:
        status = "mismatch" if difference else "matched"
    elif not (re.search(MONEY, text) or re.search(r"\d", text) and any(p.search(text) for p in LOCAL_CURRENCY.values())):
        status = "missing"
    clauses = []
    evidence = {}
    for label, raw in [("offer", query.offer), ("contract", query.contract)]:
        # Keep the existing response shape and bilingual vocabulary.
        evidence[label] = findings([raw])
        for row in evidence[label]:
            if row["kind"] in TERMS or row["kind"] in SENTENCES:
                clauses.append(dict(source=label, kind=row["kind"], quote=row["quote"]))
        for kind, pattern in WARNINGS.items():
            if match := re.search(normalize("NFC", pattern), normalize("NFC", raw), re.I):
                clauses.append(dict(source=label, kind=kind, quote=match.group()))
        if quote := pressure_quote(raw):
            clauses.append(dict(source=label, kind="pay_now", quote=quote))
    same_job = bool(
        target and not different_job and contains(contract, clean(target.employer)) and contains(contract, clean(target.role))
    )
    change = (
        other - pay
        if pay and other and same_job and basis(stated) and basis(paid)
        else None
    )
    terms, counts = compare_terms(evidence["offer"], evidence["contract"], same_job)
    # Without an official row, only the user can say both papers are for one job.
    offered, promised = pay, other
    if local and local_contract and local["currency"] == local_contract["currency"]:
        offered, promised = local["amount"], local_contract["amount"]
    gap = (
        promised - offered
        if offered and promised and not target and not named(contract, known, "employer") - employers
        and basis(stated) and basis(paid)
        else None
    )
    # A limit belongs to one letter. Never attach it to an agency alone.
    fee = None
    if target and licensed and permission["fee"]:
        fee = dict(currency="BDT", methods=["cheque", "bank_draft", "pay_order"],
                   after=["visa", "flight"], **permission["fee"])
    return dict(
        destination=code,
        mixedDestinations=mixed,
        localPay=local,
        stated=names,
        circular=noticed,
        # A government letter that offers nobody a job.
        notice=None if permission or noticed or local or pay or names["employer"] or names["jobs"] else subject(query.offer),
        localContractPay=local_contract,
        fee=fee,
        terms=terms,
        counts=counts,
        alternatives=alternatives,
        rl=rl,
        sample=demo,
        license=licensed,
        agencyStatus=agency,
        company=("Agency Demo" if demo else DIRECTORY[rl][0]) if licensed else None,
        directory=None if demo else dict(
            checked=CHECKED.isoformat(), url=SOURCE,
            name=DIRECTORY[rl][0] if rl in DIRECTORY else None,
            validity=DIRECTORY[rl][2].isoformat() if rl in DIRECTORY else None,
            stale=(today - CHECKED).days > 30,
        ),
        status=status,
        pay=pay,
        reference=[target.employer, target.role, target.low] if target else None,
        permission=dict(
            {key: permission.get(key) for key in ("memo", "date", "country", "currency", "basis")},
            low=target.low, high=target.high,
        ) if target else None,
        cross=cross,
        delta=difference,
        contractPay=other,
        change=change,
        gap=gap,
        clauses=clauses,
        url=permission.get("url") if permission and not mixed else None,
        missingRL=not ids and not rl,
        monthly=basis(stated),
        contractMonthly=basis(paid) and (same_job or not target),
    )


class Budget(BaseModel):
    wage: Decimal = Field(ge=0, le=10**7)
    cost: Decimal = Field(ge=0, le=10**10)
    rate: Decimal = Field(gt=0, le=100000)
    living: Decimal = Field(ge=0, le=10**8)
    family: Decimal = Field(ge=0, le=10**8)
    months: int = Field(ge=1, le=600)
    extra: Decimal = Field(default=Decimal("0"), ge=0, le=10**7)


def monthly_surplus(b: Budget) -> Decimal:
    return (b.wage + b.extra) * b.rate - b.living - b.family


def recovery_months(cost: Decimal, left: Decimal) -> int | None:
    if not cost:
        return 0
    return ceil(cost / left) if left > 0 else None


def rate_scenarios(b: Budget, cost: Decimal):
    """Vary BDT per pay unit only. Expenses and loan payments remain fixed in BDT."""
    results = []
    for percent in (-5, 5):
        rate = b.rate * (100 + percent) / 100
        left = monthly_surplus(b.model_copy(update={"rate": rate}))
        results.append(dict(percent=percent, months=recovery_months(cost, left),
                            balance=float(left * b.months - cost)))
    return results


def budget(b):
    left = monthly_surplus(b)
    return dict(
        scenarios=rate_scenarios(b, b.cost),
        left=float(left),
        months=recovery_months(b.cost, left),
        balance=float(left * b.months - b.cost),
        limit=float(max(0, left * b.months)),
    )
