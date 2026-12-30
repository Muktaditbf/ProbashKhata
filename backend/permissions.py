"""Job rows typed by hand from ministry recruitment permissions. No remote lookup.

Letters that name workers or show passport numbers are left out, links included.
"""

from datetime import date
import json
from pathlib import Path
import re
from typing import NamedTuple
from unicodedata import normalize

from .registry import DIRECTORY

FILE = Path(__file__).with_name("permissions.json")
HOST = "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/"
CURRENCIES = {"USD", "EUR", "RSD", "RUB", "VND", "KRW"}
# How the letter labels the amount. Only a stated month can be compared.
BASES = {"basic_monthly", "monthly", "gross_monthly", "basic", "stated"}
MONTHS = {
    1: ("january", "জানুয়ারি"), 2: ("february", "ফেব্রুয়ারি"), 3: ("march", "মার্চ"),
    4: ("april", "এপ্রিল"), 5: ("may", "মে"), 6: ("june", "জুন"), 7: ("july", "জুলাই"),
    8: ("august", "আগস্ট"), 9: ("september", "সেপ্টেম্বর"), 10: ("october", "অক্টোবর"),
    11: ("november", "নভেম্বর"), 12: ("december", "ডিসেম্বর"),
}


class Job(NamedTuple):
    employer: str
    role: str
    low: int
    high: int


def validate(data):
    memos = set()
    for row in data["records"]:
        if row["memo"] in memos or not row["memo"].startswith("49.00.0000."):
            raise ValueError("ambiguous_memo")
        memos.add(row["memo"])
        if row["rl"] not in DIRECTORY or not row["url"].startswith(HOST):
            raise ValueError("unexpected_source")
        if row["currency"] not in CURRENCIES or row["basis"] not in BASES or len(row["country"]) != 2:
            raise ValueError("unexpected_pay_basis")
        if not date(2026, 1, 1) <= date.fromisoformat(row["date"]) <= date.fromisoformat(data["checked"]):
            raise ValueError("unexpected_date")
        fee = row["fee"]
        if fee and not (50_000 <= fee["limit"] <= 500_000 and fee["pages"]):
            raise ValueError("review_fee_limit")
        row["jobs"] = [Job(*job) for job in row["jobs"]]
        for job in row["jobs"]:
            if not 0 < job.low <= job.high or re.search(r"\d{7}|@|passport", job.employer + job.role, re.I):
                raise ValueError("review_job_row")
        if len({(job.employer, job.role) for job in row["jobs"]}) != len(row["jobs"]) or not row["jobs"]:
            raise ValueError("duplicate_job")
    return data


DATA = validate(json.loads(FILE.read_text(encoding="utf8")))
PERMISSIONS = DATA["records"]


def dated(text, day):
    """Expects lowercase text with ASCII digits."""
    day = date.fromisoformat(day)
    names = "|".join(normalize("NFC", name) for name in MONTHS[day.month])
    return bool(re.search(
        rf"(?<!\d)(?:0?{day.day}[./ -]0?{day.month}[./ -]{day.year}|{day.isoformat()}"
        rf"|0?{day.day} (?:{names}),? {day.year})(?!\d)", text,
    ))


def cited(text, clean):
    """Find permissions by memo. The shared ministry prefix is optional."""
    return [
        row for row in PERMISSIONS
        if re.search(r"(?<!\d)" + re.escape(clean(row["memo"]).removeprefix("49.00.0000.")
                                            .removeprefix("000.")) + r"(?!\d)", text)
    ]
