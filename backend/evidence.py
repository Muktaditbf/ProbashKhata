"""Conservative, page-local evidence. No inference from missing pay components."""

from decimal import Decimal
import re
from typing import Literal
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
        r"দৈনিক (\d{1,2}) ঘণ্টা", r"ساعات العمل: *(\d{1,2}) ساعة يوميا",
    ),
    "hours_week": (
        168, r"(?:working hours: *)?(\d{1,3}) hours? ?(?:/ ?|per )week",
        r"সাপ্তাহিক (\d{1,3}) ঘণ্টা", r"ساعات العمل: *(\d{1,3}) ساعة أسبوعيا",
    ),
    "leave_year": (365, r"annual leave: *(\d{1,3}) days?", r"বার্ষিক ছুটি: *(\d{1,3}) দিন", r"الإجازة السنوية: *(\d{1,3}) يوما"),
    "months": (600, r"(\d{1,3}) months?", r"(\d{1,3}) মাস", r"مدة العقد: *(\d{1,3}) شهرا"),
}


def findings(pages):
    """Supply actual pages in document order, never split pages on blank lines."""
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


LABELS = {
    "basic": ("basic", "basic salary", "মূল বেতন", "الراتب الأساسي"),
    "overtime": ("overtime", "ওভারটাইম", "العمل الإضافي"),
    "allowance": ("allowance", "ভাতা", "البدلات"),
    "deductions": ("deductions", "কর্তন", "الخصومات"),
    "net": ("net pay", "হাতে পাওয়া", "صافي الراتب"),
}
BY_LABEL = {normalize("NFC", name): field for field, names in LABELS.items() for name in names}


def payslip(pages):
    """Keep candidates separate from user confirmation and reject repeated labels."""
    fields = {}
    invalid = set()
    for page, text in enumerate(pages, 1):
        for line in text.splitlines():
            label, _, raw = line.replace("：", ":").partition(":")
            key = BY_LABEL.get(normalize("NFC", label.strip().casefold()))
            if not key:
                continue
            match = re.fullmatch(r"(USD|SAR|BDT)\s+(\d{1,8}(?:\.\d{1,2})?)", raw.strip(), re.I)
            if not match or key in fields or key in invalid:
                invalid.add(key)
                fields.pop(key, None)
                continue
            fields[key] = dict(page=page, quote=line.strip(), currency=match[1].upper(),
                               value=Decimal(match[2]))
    return dict(fields=fields, invalid=sorted(invalid))


class Confirmation(BaseModel):
    same_job: StrictBool
    full_month: StrictBool
    no_absence: StrictBool
    confirmed: StrictBool
    monthly_basic: Decimal = Field(gt=0, le=10**7, decimal_places=2)
    currency: Literal["USD", "SAR", "BDT"]


def compare_basic(slip, check: Confirmation):
    fields = slip["fields"]
    ask = "deductions" not in fields or fields["deductions"]["value"] > 0
    change = None
    if (
        check.confirmed and check.same_job and check.full_month and check.no_absence
        and not slip["invalid"] and fields.keys() == LABELS.keys()
        and all(item["currency"] == check.currency for item in fields.values())
    ):
        amounts = {key: item["value"] for key, item in fields.items()}
        gross = amounts["basic"] + amounts["overtime"] + amounts["allowance"]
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
