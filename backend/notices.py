"""Is this ministry notice on the ministry's own site? A few words of its title are searched there."""
from difflib import SequenceMatcher
from hashlib import sha256
from html import unescape
import re
from unicodedata import normalize
from urllib.parse import quote

from .circulars import plain
from .engine import clean
from .live import fetch, kept, words
from .permissions import HOST, dated
from .stated import subject

SITE = "https://probashi.gov.bd"
LIST = SITE + "/pages/notices"
# The site stores these letters as one character, while NFC splits them in two.
JOINED = {"\u09af\u09bc": "\u09df", "\u09a1\u09bc": "\u09dc", "\u09a2\u09bc": "\u09dd"}


def rows(html):
    if 'id="noticeTable"' not in html:
        raise ValueError("unexpected_page")
    found = []
    for part in html.split('<tr class="table-tr">')[1:]:
        title = re.search(r'data-column="title">(.*?)</td>', part, re.S)
        day = re.search(r'publish_date">\s*<span>\s*(\S+)\s*</span>', part)
        link = re.search(r'href="(/pages/notices/[^"]+)"', part)
        if title and day and link:
            file = re.search(rf'href="({re.escape(HOST)}[^"\s]+\.pdf)"', part)
            d, m, y = clean(day[1]).split("-")
            found.append(dict(title=words(title[1])[:300], date=f"{y}-{m:0>2}-{d:0>2}",
                              url=SITE + unescape(link[1]), file=file and file[1]))
    return found


def asked(title):
    """Neighbouring words of the title. One word read wrongly then spoils only one search."""
    parts = re.findall(r"[\w\u0980-\u09ff]{2,}", title)
    for at in range(0, min(len(parts) - 1, 8), 2):
        pair = " ".join(parts[at:at + 2])
        for two, one in JOINED.items():
            pair = pair.replace(two, one)
        yield pair


def alike(title, written):
    official = plain(re.sub(r"\([\d\s./-]+\)\s*$", "", clean(title)))
    return SequenceMatcher(None, official, plain(clean(written))[:len(official)], autojunk=False).ratio()


def digest(url):
    return sha256(fetch(url, 12_000_000, raw=True)).hexdigest()


def find(paper, mark=""):
    """The same file is proof. The same title only says that such a notice exists."""
    title = subject(paper)
    close, reached = {}, None
    for pair in asked(normalize("NFC", title)):
        page = kept(("notices", pair), lambda: rows(fetch(LIST + "?search=" + quote(pair))))
        if not page:
            continue
        reached = page[1]
        close = {x["url"]: x for x in page[0] if alike(x["title"], title) >= .85}
        if close:
            break
    if not reached:
        return dict(state="offline", at=None, found=None)
    day = clean(paper)
    ranked = sorted(close.values(), key=lambda x: (dated(day, x["date"]), x["date"]), reverse=True)[:4]
    same = next((x for x in ranked if mark and x["file"]
                 and (held := kept(("file", x["file"]), lambda: digest(x["file"]))) and held[0] == mark), None)
    best = same or (ranked[0] if ranked else None)
    return dict(state="found" if best else "none", at=reached, found=best and dict(
        title=best["title"], date=best["date"], url=best["url"], sameFile=bool(same)))
