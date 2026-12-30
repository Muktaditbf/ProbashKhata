"""Sentences from published blank contract forms, with the scan errors they came with."""

import time
import unittest

from backend.engine import Check, analyze
from backend.evidence import findings

QATAR = """2. Contract Duration: Two (2) yrs. (maximum of ৩ years) gyms
commencing from helpe’s departure from the point of origin
ই Jp Meas N59 400-4--1
3, Basic Monthly Salary : 400 US $(four hundred US Dollar) রি ও
4, Work Hours: The household service worker shall be
rovided with contiauous zest of at least Eight (8) hours per day.
7. The employer shall furnish the house helper free of charge, এ] 9
separate, suitable and sanitary living quarters as well as
adequate food or food allowance.
8: Free medical and dental services for the household sexvice worker. মল] $4 ede
9. Vacation leave with full pay of not less than Sfteen (15)
calendar days every year of service to be availed of upon
completion of the contract.
13. Termination: gross habitual neglect of her duties; The helper shall shoulder the
repatriation expenses.
C. The Employer shall not deduct any amount from regular salary of the helper.
E. The passport and work permit of the worker shall
remain in her possession.
"""
SAUDI = """2. Contract Duration: The contract shall be valid for a period of two years commencing from
arrival. The monthly wages shall be calculated for payment from such date.
3. The DSW and the employer agree on a monthly salary of SR 1000.
5. DSW shall be provided with continuous rest of at least nine (9) hours per day.
8. The employer shall provide DSW suitable and sanitary living quarters as well as adequate food.
10. After two years, the DSW is entitled to paid vacation leave of thirty (30) days for every two years of service.
(ii) The employee may terminate the contract by notice of 60 days and
shall pay the employer an amount equivalent to (2) two month’s wages before departure.
19. This contract may be renewed for a period of another three years.
"""


def kinds(text):
    return {(row["kind"], row.get("value")) for row in findings([text])}


class Contracts(unittest.TestCase):
    def test_qatar_form(self):
        self.assertEqual(kinds(QATAR), {
            ("months", 24), ("leave_year", 15), ("food", None), ("housing", None), ("medical_paid", None),
            ("exit_cost", None), ("no_deductions", None), ("passport_kept", None)})
        r = analyze(Check(offer="Driver | Basic USD 450/month | 24 months", contract=QATAR))
        self.assertEqual((r["contractPay"], r["gap"], r["contractMonthly"]), (400, -50, True))
        self.assertEqual(r["terms"]["months"]["contract"], ["Contract Duration: Two (2) yrs"])

    def test_saudi_form(self):
        # Rest is not work time, two-yearly leave is not annual, a renewal is not the term.
        self.assertEqual(kinds(SAUDI), {("months", 24), ("food", None), ("housing", None), ("exit_cost", None)})
        self.assertIsNone(analyze(Check(offer="Basic USD 300/month", contract=SAUDI))["contractPay"])

    def test_negation_and_the_other_party(self):
        for text in ("The employer shall not provide food.", "The employer shall provide food at the employee's expense.",
                     "The worker shall provide food for the family.", "No food or accommodation is provided.",
                     "The employer shall provide accommodation unless full.",
                     "The employer shall provide food and deduct the cost from salary.",
                     "The passport of the worker shall not be held by the employer."):
            self.assertEqual(kinds(text), set(), text)
        self.assertEqual(kinds("The employer may deduct food costs from pay."), {("deductions", None)})
        self.assertEqual(kinds("The passport shall be kept by the employer."), {("passport", None)})

    def test_pay_formats(self):
        for text in ("400 US $", "US$ 400", "US $400", "400 US dollars", "USD 400", "$400", "U.S. $400", "400 dollars"):
            self.assertEqual(analyze(Check(offer="Basic monthly salary " + text))["pay"], 400, text)
        for text in ("AUS $400", "BUS 400"):
            self.assertIsNone(analyze(Check(offer=text.replace("$", "")))["pay"], text)

    def test_two_labelled_amounts_stay_ambiguous(self):
        for extra in ("Actual salary paid: USD 250.", "Salary after probation USD 500."):
            self.assertIsNone(analyze(Check(offer="Driver", contract=QATAR + extra))["contractPay"], extra)
        weekly = QATAR.replace("Basic Monthly Salary : 400 US $", "Weekly salary 400 US $")
        self.assertIsNone(analyze(Check(offer="Driver", contract=weekly))["contractPay"])

    def test_text_without_full_stops_stays_fast(self):
        began = time.monotonic()
        for words in ("employer shall bear ", "the employer worker shall pay passport "):
            text = (words * 900)[:16000]
            analyze(Check(offer=text, contract=text))
        self.assertLess(time.monotonic() - began, 4)
