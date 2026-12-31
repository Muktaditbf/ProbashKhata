from collections import Counter
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from backend.database import Database, MIGRATIONS
from backend.destinations import catalogue, DATA, rows, unique_object
from backend.engine import analyze, Check
from backend.tests.test_expanded import JOB


class Destinations(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        self.db = Database(str(Path(folder) / "data.sqlite3"))

    def test_upgrade_preserves_private_rows_and_is_idempotent(self):
        with self.db.transaction(write=True) as sql:
            sql("CREATE TABLE migrations(name TEXT PRIMARY KEY)")
            sql("INSERT INTO migrations VALUES ('001_accounts.sql')")
            for statement in (MIGRATIONS / "001_accounts.sql").read_text().split(";"):
                if statement.strip():
                    sql(statement)
            sql("INSERT INTO accounts VALUES ('id','synthetic','opaque',1)")
            sql("INSERT INTO cases VALUES ('c','id','case','{}',3,1)")
            sql("INSERT INTO sessions VALUES ('test','id',123)")
        for _ in range(2):
            self.db.migrate()
            self.db.verify_runtime()
            self.assertEqual(json.loads(json.dumps(catalogue(self.db))), DATA)
            with self.db.transaction() as sql:
                self.assertEqual(sql("SELECT * FROM cases").fetchall(), [('c','id','case','{}',3,1)])
                self.assertEqual(sql("SELECT * FROM sessions").fetchall(), [('test','id',123)])
                self.assertEqual(sql("SELECT * FROM accounts").fetchall(), [('id','synthetic','opaque',1)])

    def test_conflict_stops_import_and_does_not_replace_rows(self):
        self.db.migrate()
        with self.db.transaction(write=True) as sql:
            sql("UPDATE destination_observations SET value=1 WHERE country='SA' AND period='2025'")
        for check in [self.db.migrate, self.db.verify_runtime]:
            with self.assertRaisesRegex(RuntimeError, "Conflicting"):
                check()
        with self.db.transaction() as sql:
            self.assertEqual(sql("SELECT value FROM destination_observations WHERE country='SA' AND period='2025'").fetchone(), (1,))
        with self.assertRaises(ValueError):
            json.loads('{"SA":1,"SA":2}', object_pairs_hook=unique_object)

    def test_source_counts_periods_and_missing_values(self):
        values = rows()["destination_observations"]
        self.assertEqual(len(values), 424)
        by_metric = Counter(r[2] for r in values)
        self.assertEqual((by_metric["placements"], by_metric["remittances"]), (330, 70))
        # The retained BBS rows plus the excluded Others line must reconcile.
        for year, other, total in [("2023",36334,1305453),("2024",48323,1011969),
                                   ("2025",100227,1132519),("2026-H1",48692,365667)]:
            self.assertEqual(sum(r[4] for r in values if r[2:4] == ("placements",year))+other,total)
        self.assertFalse(any(r[1]=="AE" and r[-1]=="costs" for r in values))
        self.assertFalse(any(r[1]=="BH" and r[3]=="2024" for r in values))
        self.assertFalse(any(r[3]=="2026" for r in values))

    def test_local_currency_is_never_permission_evidence(self):
        for text, code, currency, amount in [
            ("সৌদি আরব মাসিক বেতন ১,৫০০ সৌদি রিয়াল","SA","SAR",1500),
            ("Qatar monthly salary QAR 1,000","QA","QAR",1000),
            ("মালয়েশিয়া মাসিক বেতন RM১৭০০","MY","MYR",1700),
            ("Singapore fixed monthly salary S$2,000","SG","SGD",2000),
            ("Dubai basic AED 2500.55","AE","AED",2500.55),
        ]:
            result = analyze(Check(offer=text, contract=text))
            self.assertEqual(result["destination"], code)
            self.assertEqual(result["localPay"], dict(currency=currency, amount=amount))
            self.assertEqual(result["localPay"], result["localContractPay"])
            self.assertEqual(result["status"], "unverified")
            for field in ("reference","delta","pay","contractPay","fee","change"):
                self.assertIsNone(result[field])

    def test_ambiguous_amounts_and_destinations(self):
        for text in ["Singapore basic monthly $2000","Qatar salary QAR 1000-1500",
                     "Qatar salary QAR 1,00", "Qatar basic QAR 1000 plus QAR 500",
                     "UAE salary SAR 1800","Malaysia salary RM 2000 USD 500",
                     "Qatar monthly QAR 500 housing","Qatar pay QAR 1000 weekly"]:
            result = analyze(Check(offer=text))
            self.assertIsNone(result["pay"], text)
            self.assertIsNone(result["localPay"], text)
        for offer, contract in [(JOB+" Qatar",""),(JOB,"Saudi Arabia"),("Qatar","Singapore")]:
            result = analyze(Check(offer=offer, contract=contract))
            self.assertTrue(result["mixedDestinations"])
            for key in ("destination","reference","fee","url"):
                self.assertIsNone(result[key])
