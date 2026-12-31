import json
from decimal import Decimal
from pathlib import Path
import unittest

from pydantic import ValidationError

from backend.engine import Budget, budget
from backend.finance import FinancedBudget, project


SAMPLE = json.loads((Path(__file__).parents[2] / "shared/sample.json").read_text())
BASE = Budget(wage=300, **SAMPLE).model_dump()


def plan(count=24, principal=10000, interest=0, fee=0, **changes):
    rows = [dict(month=i + 1, principal=principal, interest=interest, fee=fee)
            for i in range(count)]
    return {**BASE, "borrowed": principal * count, "schedule": rows, **changes}


def calculate(**kwargs):
    return project(FinancedBudget(**plan(**kwargs)))


class Finance(unittest.TestCase):
    def test_exchange_rate_scenarios(self):
        for data in (plan(interest=500, fee=50), plan(wage=175), plan(months=6), plan(extra=50)):
            result = project(FinancedBudget(**data))
            for scenario, change in zip(result["scenarios"], (-5, 5), strict=True):
                rate = data["rate"] * (100 + change) / 100
                adjusted = project(FinancedBudget(**{**data, "rate": rate}))
                self.assertEqual(scenario["percent"], change)
                self.assertEqual(scenario["months"], adjusted["months"])
                self.assertEqual(scenario["balance"], float(adjusted["balance"]))
        simple = budget(Budget(**{**BASE, "wage":175}))
        self.assertIsNone(simple["scenarios"][0]["months"])
        self.assertEqual(simple["scenarios"][1]["months"], 458)


    def test_principal_does_not_increase_cost(self):
        for wage, extra in [(345, 0), (300, 0), (300, 50)]:
            with self.subTest(wage=wage, extra=extra):
                expected = budget(Budget(**{**BASE, "wage": wage, "extra": extra}))
                result = calculate(wage=wage, extra=extra)
                for key in ("balance", "months", "limit"):
                    self.assertEqual(result[key], expected[key])
                self.assertEqual(result["opening"], -240000)
                self.assertEqual(result["flow"][0]["available"], expected["left"] - 10000)
                self.assertEqual(result["flow"][-1]["cash"], result["balance"])

    def test_interest_and_fees(self):
        result = calculate(interest=500, fee=50)
        self.assertEqual(result["interest"], 12000)
        self.assertEqual(result["fees"], 1200)
        self.assertEqual(result["months"], 33)
        self.assertEqual(result["balance"], -133200)
        self.assertEqual(result["limit"], 346800)
        self.assertEqual(result["flow"][0], {
            "month": 1, "payment": 10550, "available": 4450,
            "cash": -235550, "outstanding": 230000,
        })

    def test_no_implicit_earnings_after_contract(self):
        result = calculate(months=2, count=3, principal=5000, interest=500, fee=10)
        self.assertEqual(len(result["flow"]), 2)
        self.assertEqual(result["flow"][-1]["outstanding"], 5000)
        self.assertEqual(result["remaining_due"], 5510)
        self.assertEqual(result["balance"], 30000 - 480000 - 1530)
        self.assertEqual(result["flow"][-1]["cash"] - 5510, result["balance"])

    def test_single_payment_and_shortfall(self):
        result = calculate(count=1, principal=20000)
        self.assertEqual(result["flow"][0]["available"], -5000)
        self.assertEqual(result["flow"][1]["payment"], 0)
        self.assertEqual(result["flow"][1]["available"], 15000)

    def test_zero_or_negative_savings(self):
        for wage in (175, 150):
            result = calculate(wage=wage, interest=1)
            self.assertIsNone(result["months"])
            self.assertEqual(result["limit"], 0)
            self.assertLess(result["flow"][0]["available"], 0)

    def test_precise_grace_period_and_uneven_payments(self):
        result = calculate(borrowed="10000.01", schedule=[
            dict(month=1, principal=0, interest="0.01", fee="0.10"),
            dict(month=2, principal="10000.01", interest="0.20", fee=0),
        ])
        self.assertEqual(result["flow"][0]["outstanding"], Decimal("10000.01"))
        self.assertEqual(result["flow"][1]["payment"], Decimal("10000.21"))
        self.assertEqual(result["balance"], Decimal("-120000.31"))

    def test_withhold_incomplete_or_contradictory_projection(self):
        row = plan(count=1)["schedule"][0]
        for changes in [
            dict(schedule=[]), dict(borrowed=0), dict(cost=100),
            dict(borrowed=10001), dict(borrowed=9999), dict(interest=-1),
            dict(fee="0.001"), dict(count=601), dict(count=1, schedule=[dict(row, month=2)]),
            dict(count=1, schedule=[dict(row, month=True)]),
            dict(count=1, schedule=[dict(row, fee=None)]),
            dict(count=1, schedule=[dict(row, charges=700)]),
            dict(count=1, schedule=[{k: v for k, v in row.items() if k != "interest"}]),
        ]:
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                FinancedBudget(**plan(**changes))
