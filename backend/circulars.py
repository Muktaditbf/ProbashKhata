"""BOESL recruitment notices, typed by hand from the state portal. No remote lookup."""
from datetime import date
import re

from .permissions import dated

# Read from the PDF on the portal on 2026-12-31.
CIRCULARS = [dict(
    notice="49.02.0000.000.000.99.0009.26/3155", date="2026-11-05", closes="2026-11-08", country="MY",
    employer="DHL Supply Chain (Malaysia) Sdn. Bhd.", currency="MYR", pay=1700,
    jobs=["Operations Assistant", "Technical Skill Workers"],
    url="https://employee.oep.gov.bd/uploads/job-circulars/circular_6aed4a419a99e0.09020213.pdf",
)]


def plain(name):
    return re.sub(r"[\W_]+", "", name).casefold()


def circular(text, country, jobs, local, basic, today):
    """Notice number, date, country and employer must all agree. Then compare the jobs and the pay."""
    packed = text.replace(" ", "")
    for row in CIRCULARS:
        number = re.escape(row["notice"].removeprefix("49.02.0000.000.000."))
        if row["country"] != country or not re.search(rf"(?<!\d){number}(?!\d)", packed) \
                or not dated(text, row["date"]) or plain(row["employer"]) not in plain(text):
            continue
        known = {plain(job) for job in row["jobs"]}
        return dict(
            row, closed=today > date.fromisoformat(row["closes"]),
            sameJobs={plain(job) for job in jobs} <= known if jobs else None,
            samePay=local["amount"] == row["pay"] if local and basic else None,
        )
    return None
