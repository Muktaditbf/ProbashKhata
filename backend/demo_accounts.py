"""Public demo server only. Keeps two published sign-ins working and filled with invented cases."""
import json
import secrets
import time
from pathlib import Path

from pydantic import SecretStr

from .accounts import CaseData, encode
from .database import Database

# Published on purpose in README.md and /docs. They open nothing but invented records.
PASSWORD = "SparkDemo-2026"
SAMPLE = json.loads((Path(__file__).parents[1] / "shared" / "sample.json").read_text(encoding="utf-8"))
MONEY = dict(cost=str(SAMPLE["cost"]), living=str(SAMPLE["living"]), family=str(SAMPLE["family"]),
             months=str(SAMPLE["months"]), rate=str(SAMPLE["rate"]))
MALAYSIA = "Malaysia. Employer: Blue Mill. Position: Packer. Basic monthly salary MYR {}."
CASES = {
    "demo_worker": [
        CaseData(title="নমুনা: ভিয়েতনাম, বেতন বাড়িয়ে লেখা", offer=SAMPLE["offer"], contract=SAMPLE["contract"],
                 income="300", money=MONEY, payments=[
                     dict(amount=10000, receipt=True, title="মেডিকেল"),
                     dict(amount=20000, receipt=False, title="দালাল")]),
        CaseData(title="নমুনা: মালয়েশিয়া, চুক্তিতে বেতন কম", currency="MYR",
                 offer=MALAYSIA.format("1700"), contract=MALAYSIA.format("1500")),
    ],
    "demo_family": [CaseData(title="নমুনা: ভিয়েতনাম, পরিবারের কপি", offer=SAMPLE["offer"])],
}


def refresh(db):
    """A visitor may change the password or delete the account, so both are put back."""
    now = int(time.time())
    for name, cases in CASES.items():
        with db.transaction() as sql:
            row = sql("SELECT id,password_hash FROM accounts WHERE username=?", (name,)).fetchone()
        stored = row[1] if row else None
        if stored and secrets.compare_digest(encode(SecretStr(PASSWORD), stored.split(":")[1]), stored):
            owner = row[0]
        else:
            owner = row[0] if row else secrets.token_hex(16)
            with db.transaction(write=True) as sql:
                sql("INSERT INTO accounts(id,username,password_hash,created_at) VALUES (?,?,?,?) "
                    "ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash",
                    (owner, name, encode(SecretStr(PASSWORD)), now))
        with db.transaction(write=True) as sql:
            if not sql("SELECT COUNT(*) FROM cases WHERE owner=?", (owner,)).fetchone()[0]:
                for case in cases:
                    sql("INSERT INTO cases(id,owner,title,payload,revision,updated_at) VALUES (?,?,?,?,1,?)",
                        (secrets.token_hex(16), owner, case.title, case.model_dump_json(), now))


if __name__ == "__main__":
    import sys

    while True:
        refresh(Database.configured())
        if "--watch" not in sys.argv:
            break
        time.sleep(300)
