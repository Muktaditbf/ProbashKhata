"""Warning signs in the paper and what other people reported. It never names anyone a fraud.

Phone numbers and visitors are kept only as keyed codes. Reports are claims, so they are counted, never quoted.
"""
import hashlib
import hmac
from ipaddress import ip_address
import os
import re
import time
from typing import Literal
from unicodedata import normalize

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from . import live
from .accounts import throttle
from .database import production
from .engine import BN, WARNINGS, analyze, Check, clean, pressure_quote

router = APIRouter(prefix="/api/watch")
KEEP = 2 * 365 * 86400
DAILY = 10
# Separate connections needed before reports alone give the strong warning.
MANY = 3
PHONE = re.compile(r"(?<!\d)(?:\+?88)?(01[3-9](?:[ -]?\d){8})(?!\d)")
BAD_LICENCE = {"cancelled", "suspended", "server_locked", "expired", "unlisted", "conflict"}
MONEY_SIGN = r"[a-z]{2,3}|\$|৳|€"
# The other side pays, or it is a fee paid to the government site or by a traceable pay order.
PAID_FOR = re.compile(normalize("NFC", r"\b(?:employer|company|first party)\b.{0,60}\bpay|নিয়োগকর্তা|কোম্পানি|আবেদন ফি|application fee"
                                r"|gov\.bd|পে[- ]?অর্ডার|pay order|সার্ভিস চার্জ"), re.I)
FLAGS = {
    "wallet": r"(?:বিকাশ|নগদ নম্বর|নগদে পাঠা|রকেট|bkash|bikash|nagad|nogod|\brocket\b|গুগল পে|google pay|ওয়েস্টার্ন ইউনিয়ন|western union|usdt).{0,40}",
    "pay_first": rf"\b(?:pay|send|deposit|transfer)\b.{{0,50}}\b(?:fees?|charges?|deposit|advance|security)\b|\b(?:pay|send|deposit)\b.{{0,6}}\d[\d,]*\s?(?:taka|tk|bdt|টাকা)|\bpayment of\W{{0,3}}(?:{MONEY_SIGN})?\s?\d[\d,]*"
                 r"|(?:আগে|অগ্রিম|অ্যাডভান্স|এডভান্স).{0,30}(?:টাকা|ফি(?!\S))|টাকা.{0,20}(?:অগ্রিম|অ্যাডভান্স|এডভান্স)|(?:টাকা|হাজার|লাখ) (?:দিলেই?|না দিলে)"
                 r"|\b(?:taka|tk)\b.{0,20}\b(?:advance|ogrim|agei)\b|\b(?:advance|ogrim|agei)\b.{0,20}\b(?:taka|tk)\b|\bage \d+ ?(?:lakh|lac|ha[jz]ar|k)\b"
                 r"|\b\d+ ?(?:lakh|lac|ha[jz]ar|k)\b(?: (?:taka|tk))?,? (?:\w+ ){0,2}(?:lagbe|agei|age|advance|pathan|pathaben|diben|dite hobe|joma)\b"
                 r"|\bfees?\b.{0,15}\d[\d,]*k? ?(?:taka|tk)?\b.{0,25}\b(?:dite hobe|lagbe|pathan|diben|joma)\b|\b(?:fees?|charges?) must be paid (?:before|first|in advance)"
                 r"|(?:টাকা|(?<!\S)ফি) .{0,12}(?:জমা দিন|জমা দিতে হবে|জমা করুন|পাঠান|পাঠাতে হবে|দিতে হবে)",
    "no_interview": r"(?:no|without(?: any)?) interview|\binterview (?:lagbe|lage|hobe) na\b|(?:ইন্টারভিউ|সাক্ষাৎকার) (?:ছাড়া|লাগবে না|নেই)|start work immediately",
    "guarantee": r"(?:১০০ ?%|100 ?%|শতভাগ).{0,20}(?:গ্যারান্টি|নিশ্চিত|guarantee)|(?:visa|job|ভিসা|চাকরি) (?:is )?(?:guaranteed|গ্যারান্টি)",
    "visit_visa": r"(?:tourist|visit|free) visa|(?:টুরিস্ট|ট্যুরিস্ট|ভিজিট|ফ্রি) ভিসা",
    "secret": r"কাউকে (?:কিছু )?(?:বলবেন|বইলেন|জানাবেন) না|গোপন রাখ|জানানোর দরকার (?:নাই|নেই)|\bkau?ke (?:kichu )?(?:bolben|boilen|janaben) na\b|\bkaro (?:sathe|shathe|kache|kase) (?:kotha |kichu )?(?:bolben|boilen|janaben) na\b|\bgopon rakh|(?:do not|don't|don’t) tell (?:anyone|anybody)",
    "passport": r"\boriginal passport\b.{0,35}\b(?:courier|pathan|joma|send|submit)\b|পাসপোর্ট.{0,6}(?:এখনি|এখনই|আজই).{0,6}জমা|পাসপোর্ট.{0,25}(?:জমা রাখ|আমাদের কাছে থাক|রেখে দে)|" + WARNINGS["passport"],
    "no_receipt": r"রসিদ (?:ছাড়া|হবে না|দেওয়া হবে না)|" + WARNINGS["receipt"] + r"|(?:no|without) receipt|\b(?:rosh?id|receipt|risit)\b.{0,12}\b(?:lagbe na|parbo na|debo na|dibo na|hobe na|pore)\b",
}
DENIED = re.compile(r"\b(?:never|no|not|don't|don’t|avoid)\b(?! receipt| tell| interview| experience| agen)|(?:করবেন|দেবেন|পাঠাবেন|যাবেন|নেবেন|দিবেন) না|\b(?:korben|diben|deben|pathaben|jaben)\s+na\b|\b(?:taka|tk|fee|khoroch)\s+(?:lagbe|lage)\s+na\b(?! bol)", re.I)
Reason = Literal["cash_now", "no_receipt", "no_job", "pay_changed", "passport", "threat", "no_refund"]


def flags(text):
    """Warning signs with the paper's own words. A line telling people not to do it is advice."""
    text, found = normalize("NFC", text), []
    if quote := pressure_quote(text):
        found.append(dict(kind="cash_now", quote=quote[:120]))
    for kind, pattern in FLAGS.items():
        if kind == "pay_first" and quote:
            continue  # the same demand must not count as two signs
        for part in re.split(r"[.!?;।\n]+", text):
            match = re.search(normalize("NFC", pattern), part, re.I)
            if match and (kind in ("secret", "no_interview") or not DENIED.search(part)) and not (kind == "pay_first" and PAID_FOR.search(part)):
                found.append(dict(kind=kind, quote=match[0].strip()[:120]))
                break
    return found


def phones(text):
    return list(dict.fromkeys(re.sub(r"\D", "", m) for m in PHONE.findall(text.translate(BN))))[:3]


def licence(text):
    ids = {int(x) for x in re.findall(r"(?<!\w)(?:rl|আরএল)[\s:-]*(\d{1,6})\b", clean(text))}
    return f"RL{ids.pop():04}" if len(ids) == 1 else None


def key():
    value = os.environ.get("PK_REPORT_KEY", "")
    if not value and not production():
        return b"local development only"
    return value.encode() if len(value) >= 32 else None


def code(kind, value):
    return hmac.new(key(), f"{kind}:{value}".encode(), hashlib.sha256).hexdigest()


def reporter(request):
    """One connection counts once. Phones sharing one mobile gateway are undercounted, never overcounted."""
    host = request.client.host if request.client else "local"
    try:
        ip = ip_address(host)
        if ip.version == 6:
            host = str(int(ip) >> 64)
    except ValueError:
        pass
    return code("reporter", host)


def tally(sql, subject, me):
    rows = sql("SELECT reason, reporter, backed FROM reports WHERE subject=? AND made>?",
               (subject, int(time.time()) - KEEP)).fetchall()
    reasons = {}
    for reason, who, _ in rows:
        reasons.setdefault(reason, set()).add(who)
    return dict(people=len({r[1] for r in rows}), backed=len({r[1] for r in rows if r[2]}),
                mine=any(r[1] == me for r in rows),
                reasons=[k for k, _ in sorted(reasons.items(), key=lambda x: -len(x[1]))])


def licence_status(text):
    report = analyze(Check(offer=text))
    status = report["agencyStatus"]
    if os.environ.get("PK_LIVE") != "0" and not report["sample"] and (now := live.agency(text)):
        status = now["status"] if now["status"] in BAD_LICENCE else status
    return status if status in BAD_LICENCE else None


def level(signs, seen, bad):
    people = max([x["people"] for x in seen], default=0)
    licences = max([x["licences"] for x in seen], default=0)
    if bad or people >= MANY or licences >= MANY or len(signs) >= 3 or (people and len(signs) >= 2):
        return "strong"
    return "some" if signs or people or licences > 1 else "none"


class Lookup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    offer: str = Field("", max_length=16000)
    phone: str = Field("", max_length=24)


class Report(Lookup):
    reasons: list[Reason] = Field(min_length=1, max_length=7)


def subjects(data):
    numbers = phones(data.phone) if data.phone.strip() else phones(data.offer)
    if data.phone.strip() and not numbers:
        raise HTTPException(422, "invalid_phone")
    return numbers, licence(data.offer)


def look(db, me, data):
    numbers, rl = subjects(data)
    signs = flags(data.offer)
    seen = []
    if key():
        with db.transaction() as sql:
            since = int(time.time()) - KEEP
            for number in numbers:
                subject = code("phone", number)
                linked = sql("SELECT COUNT(DISTINCT licence) FROM report_links WHERE phone=? AND made>?",
                             (subject, since)).fetchone()[0]
                seen.append(dict(kind="phone", name=number, licences=linked, **tally(sql, subject, me)))
            if rl:
                seen.append(dict(kind="agency", name=rl, licences=0, **tally(sql, code("agency", rl), me)))
    bad = licence_status(data.offer) if rl else None
    return dict(on=bool(key()), flags=signs, seen=seen, licence=bad, level=level(signs, seen, bad))


def save(db, me, data):
    numbers, rl = subjects(data)
    if not numbers and not rl:
        raise HTTPException(422, "who_required")
    now = int(time.time())
    found = analyze(Check(offer=data.offer)) if data.offer.strip() else None
    # The paper itself shows a problem, so this is more than one person's word.
    backed = int(bool(flags(data.offer) or found and (found["status"] == "mismatch" or found["agencyStatus"] in BAD_LICENCE)))
    targets = [code("phone", x) for x in numbers] + ([code("agency", rl)] if rl else [])
    with db.transaction(write=True) as sql:
        for table in ("reports", "report_links"):
            sql(f"DELETE FROM {table} WHERE made<=?", (now - KEEP,))
        today = {r[0] for r in sql("SELECT DISTINCT subject FROM reports WHERE reporter=? AND made>?", (me, now - 86400))}
        if len(today | set(targets)) > DAILY:
            raise HTTPException(429, "try_later")
        for subject in targets:
            sql("DELETE FROM reports WHERE subject=? AND reporter=?", (subject, me))
            for reason in set(data.reasons):
                sql("INSERT INTO reports(subject,reporter,reason,backed,made) VALUES (?,?,?,?,?)",
                    (subject, me, reason, backed, now))
        if rl:
            for number in numbers:
                sql("INSERT INTO report_links(phone,licence,reporter,made) VALUES (?,?,?,?) ON CONFLICT DO NOTHING",
                    (code("phone", number), code("agency", rl), me, now))


def drop(db, me, data):
    numbers, rl = subjects(data)
    with db.transaction(write=True) as sql:
        for subject in [code("phone", x) for x in numbers] + ([code("agency", rl)] if rl else []):
            sql("DELETE FROM reports WHERE subject=? AND reporter=?", (subject, me))
            sql("DELETE FROM report_links WHERE phone=? AND reporter=?", (subject, me))


async def run(request, group, limit, data, change=None):
    db = request.app.state.db
    await run_in_threadpool(throttle, db, request, group, limit)
    if change and not key():
        raise HTTPException(503, "reports_off")
    me = reporter(request) if key() else ""
    if change:
        await run_in_threadpool(change, db, me, data)
    return await run_in_threadpool(look, db, me, data)


@router.post("")
async def watch(data: Lookup, request: Request):
    return await run(request, "watch", 40, data)


@router.post("/report")
async def report(data: Report, request: Request):
    return await run(request, "report", 10, data, save)


@router.post("/undo")
async def undo(data: Lookup, request: Request):
    return await run(request, "report", 10, data, drop)
