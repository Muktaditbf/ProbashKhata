"""Offline public directory. Only an operator runs the refresh command."""

from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re

SOURCE = "https://raims.oep.gov.bd/agencies"
FILE = Path(__file__).with_name("agencies.json")
STATUSES = {"Active", "Suspended", "Expired", "Server Locked", "Cancelled"}
DHAKA = timezone(timedelta(hours=6))


def validate(data):
    if data["source"] != SOURCE:
        raise ValueError("unexpected_source")
    seen = {}
    for rl, name, status, validity in data["records"]:
        if not re.fullmatch(r"RL[0-9]{1,6}", rl) or rl in seen:
            raise ValueError("ambiguous_licence")
        if status not in STATUSES or not name.strip() or len(name) > 180:
            raise ValueError("unexpected_directory_entry")
        if re.search(r"@|\d{7}|[<>\r\n]", name):
            raise ValueError("review_name_before_publishing")
        seen[rl] = (name, status, date.fromisoformat(validity))
    return date.fromisoformat(data["checked"]), seen


CHECKED, DIRECTORY = validate(json.loads(FILE.read_text(encoding="utf8")))


class DirectoryTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.cells = []
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.cells = []
        if tag == "td":
            self.cell = []

    def handle_data(self, value):
        if self.cell is not None:
            self.cell.append(value)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None:
            self.cells.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag == "tr" and len(self.cells) >= 6:
            rl, name, _, _, status, expiry = self.cells[-6:]
            if rl.upper().startswith("RL"):
                expiry = datetime.strptime(expiry, "%d/%b/%Y").date().isoformat()
                self.rows.append([rl.upper(), name, status, expiry])


def candidate(html):
    table = DirectoryTable()
    table.feed(html)
    table.close()
    if len(table.rows) < max(2000, len(DIRECTORY) * .95):
        raise ValueError("incomplete_directory")
    data = dict(source=SOURCE, checked=datetime.now(DHAKA).date().isoformat(),
                records=sorted(table.rows))
    validate(data)
    return data


if __name__ == "__main__":
    from urllib.request import urlopen

    with urlopen(SOURCE, timeout=30) as response:
        if response.geturl() != SOURCE:
            raise ValueError("unexpected_redirect")
        raw = response.read(16_000_001)
    if len(raw) > 16_000_000:
        raise ValueError("directory_too_large")
    data = candidate(raw.decode("utf8"))
    out = FILE.with_suffix(".candidate.json")
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))
                   .replace('],["RL', '],\n["RL') + "\n", encoding="utf8")
    print(f"Review {len(data['records'])} entries in {out.name} before replacing {FILE.name}")
