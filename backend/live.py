"""Live look at public government lists. Of a paper, only a few title words of a ministry notice are ever sent."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html import unescape
from http.client import HTTPException
import os
import re
from threading import Lock
import time
import urllib.request

from fastapi import APIRouter, Request
from pydantic import Field
from starlette.concurrency import run_in_threadpool

from .accounts import throttle
from .circulars import plain
from .destinations import AMOUNT, COUNTRIES, LOCAL, destination, normalized
from .engine import Check, analyze, clean, monthly
from .registry import DHAKA, SOURCE, candidate
from .stated import stated

router = APIRouter()
LIST = "https://www.oep.gov.bd/job-circulars"
PDF = r"https://employee\.oep\.gov\.bd/uploads/job-circulars/[\w.-]+\.pdf"
KEEP = 1800
WAIT = 60
# Words that many companies share say nothing about which company it is.
SHARED = set("sdn bhd ltd limited pte llc wll co company enterprise trading construction contractor services "
             "syarikat kontrektor supply chain express group international dan anak and the of".split())
_kept, _lock = {}, Lock()


def fetch(url, size=4_000_000, raw=False):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (job offer checker)"})
    with urllib.request.urlopen(request, timeout=8) as reply:
        body = reply.read(size + 1)
        if not reply.geturl().startswith(url.split("?")[0]) or len(body) > size:
            raise ValueError("unexpected_reply")
    return body if raw else body.decode("utf8")


def kept(key, load):
    """Share one fetch between visitors for half an hour. A failure is remembered for a minute."""
    with _lock:
        if len(_kept) > 300:
            _kept.clear()
        # Each page has its own lock, so one slow site never holds up the others.
        slot = _kept.setdefault(key, dict(lock=Lock(), until=0, value=None))
    with slot["lock"]:
        if time.monotonic() >= slot["until"]:
            try:
                slot["value"] = load(), datetime.now(DHAKA).strftime("%H:%M")
            except (OSError, HTTPException, ValueError, TypeError, LookupError):  # Down, or redesigned.
                slot["value"] = None
            slot["until"] = time.monotonic() + (KEEP if slot["value"] else WAIT)
        return slot["value"]


def words(html):
    # The site escapes some names twice.
    return " ".join(unescape(unescape(re.sub(r"<[^>]+>", " ", html))).split())


def cards(html):
    for part in html.split('<article class="jc-card">')[1:]:
        yield dict(
            url=re.search(rf'href="({re.escape(LIST)}/[\w-]+)"', part)[1],
            employer=words(re.search(r'jc-card-employer">(.*?)</div>', part, re.S)[1])[:120],
            country=words(re.search(r'jc-country">(.*?)</span>\s*</span>', part, re.S)[1]),
        )


def listing():
    first = fetch(LIST)
    total = int(re.search(r"of (\d+) circulars", first)[1])
    rows = list(cards(first))
    pages = range(2, min(20, -(-total // max(1, len(rows)))) + 1)
    with ThreadPoolExecutor(3) as pool:
        for html in pool.map(lambda n: fetch(f"{LIST}?page={n}"), pages):
            rows += cards(html)
    if len(rows) < total * .9:
        raise ValueError("incomplete_list")
    return rows


def detail(url):
    html = fetch(url)

    def fact(name):
        return words(re.search(rf"<span>{name}</span>\s*<strong[^>]*>(.*?)</strong>", html, re.S)[1])

    posts = []
    for part in html.split('<div class="jc-post-head">')[1:]:
        pay = re.search(r'jc-post-salary">\s*<span>(\w+) salary</span>\s*<strong>([\d,.]+)[^<]*?([A-Z]{3})\s*</strong>', part)
        posts.append((words(re.search(r"<h4>(.*?)</h4>", part, re.S)[1])[:120], pay[1].lower(),
                      float(pay[2].replace(",", "")), pay[3]))
    if not posts or len({(p[1], p[3]) for p in posts}) != 1:
        raise ValueError("unexpected_posts")
    pdf = re.search(PDF, html)
    return dict(
        notice=re.search(r"\bJC-\d{4}-RL\d+-\d+\b", html)[0], url=url, pdf=pdf[0] if pdf else None,
        fee=re.search(r"Application fee (Free|\d+ BDT)", words(html))[1],
        closes=datetime.strptime(fact("Application deadline"), "%d %b %Y, %I:%M %p"), posts=posts,
    )


def titles(post):
    """A post is written as 'বাংলা (English)' or the other way round."""
    return {re.sub(r"s$", "", plain(normalized(x))) for x in re.split(r"[()]", post) if len(plain(x)) > 2}


def compare(paper, names, card, info):
    text, wanted = normalized(paper), [re.sub(r"s$", "", plain(normalized(job))) for job in names["jobs"]]
    official = [titles(post[0]) for post in info["posts"]]
    packed = plain(text)
    same = [any(job in post for post in official) for job in wanted] or \
        [any(title in packed for post in official for title in post)]
    _, period, _, currency = info["posts"][0]
    code = next((k for k, c in COUNTRIES.items() if c["currency"] == currency), None)
    token = normalized(LOCAL.get(code, currency.lower()))
    found = {float((a or b).replace(",", "")) for a, b in re.findall(
        rf"(?<![a-z])(?:{token})\s*({AMOUNT})|({AMOUNT})\s*(?:{token})(?![a-z])", text)}
    pays = {post[2] for post in info["posts"]}
    timed = monthly(clean(paper)) if period == "monthly" else bool(re.search(r"\bdaily\b|per day|দৈনিক", text))
    pay = None
    if timed and found:
        # Several other amounts can be allowances, so only a single different one is a mismatch.
        pay = True if found <= pays else False if len(found) == 1 else None
    return dict(
        notice=info["notice"], date=None, closes=info["closes"].date().isoformat(),
        closed=datetime.now(DHAKA).replace(tzinfo=None) > info["closes"], employer=card["employer"],
        jobs=[post[0] for post in info["posts"]], currency=currency, pay=min(pays), high=max(pays), period=period,
        fee=info["fee"], url=info["pdf"] or info["url"], sameJobs=True if all(same) else None, samePay=pay,
        paperPay=found.pop() if len(found) == 1 else None,
        otherName=plain(card["employer"]) not in packed,
    )


def distinct(name, country):
    return [w for w in re.findall(r"\w+", name.casefold()) if w not in SHARED and w != country.casefold()]


def find(paper, rows):
    text, names = normalized(paper), stated(paper)
    places = {COUNTRIES[c]["en"] for c in destination(text) if c in COUNTRIES}
    ranked = []
    for card in rows:
        keys = distinct(card["employer"], card["country"])
        hits = [w for w in keys if re.search(rf"(?<!\w){re.escape(w)}(?!\w)", text)]
        # A name such as "Y.B.J Sdn Bhd" has only single letters, so then the full name must be there.
        full = plain(card["employer"]) in plain(text)
        if card["country"] in places and (full or any(len(w) > 2 for w in hits)):
            ranked.append((1 if full else len(hits) / len(keys), card))
    best = None
    for share, card in sorted(ranked, key=lambda x: -x[0])[:4]:
        info = kept(card["url"], lambda: detail(card["url"]))
        if not info:
            continue
        found = compare(paper, names, card, info[0])
        # Part of a company name is only enough together with the same job.
        if share == 1 or found["sameJobs"]:
            score = share, bool(found["sameJobs"]), bool(found["samePay"]), not found["closed"]
            if not best or score > best[0]:
                best = score, found
    return best and best[1]


def agency(paper):
    ids = {int(x) for x in re.findall(r"(?<!\w)(?:rl|আরএল)[\s:-]*(\d{1,6})\b", clean(paper))}
    if len(ids) != 1 or not (page := kept(SOURCE, lambda: candidate(fetch(SOURCE, 16_000_000)))):
        return None
    rl = ids.pop()
    for number, name, status, validity in page[0]["records"]:
        if int(number[2:]) == rl:
            ended = validity < datetime.now(DHAKA).date().isoformat()
            return dict(rl=number, name=name, at=page[1], validity=validity,
                        status="expired" if ended and status == "Active" else status.lower().replace(" ", "_"))
    return dict(rl=f"RL{rl:04}", name=None, at=page[1], validity=None, status="unlisted")


class Paper(Check):
    # The fingerprint of the uploaded file, to compare with the copy on the government site.
    digest: str = Field("", pattern="^([0-9a-f]{64})?$")


def look(paper, mark=""):
    if os.environ.get("PK_LIVE") == "0":
        return dict(state="off", circular=None, agency=None, notice=None)
    if analyze(Check(offer=paper))["notice"]:
        found = notices.find(paper, mark)
        return dict(state=found["state"], at=found["at"], count=None, circular=None, agency=None, notice=found["found"])
    with ThreadPoolExecutor(2) as pool:
        register = pool.submit(agency, paper)
        page = kept(LIST, listing)
        found = find(paper, page[0]) if page else None
        return dict(state="found" if found else "none" if page else "offline", at=page and page[1],
                    count=page and len(page[0]), circular=found, agency=register.result(), notice=None)


@router.post("/api/live")
async def live(data: Paper, request: Request):
    await run_in_threadpool(throttle, request.app.state.db, request, "live", 40)
    return await run_in_threadpool(look, data.offer, data.digest)


from . import notices  # noqa: E402  It uses fetch and kept from above.
