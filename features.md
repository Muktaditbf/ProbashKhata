# Production branch coverage

The tests exercise supported paths with synthetic data. These results do not certify public deployment. Check docs/production.md before operating the service.

| ID | Working behavior | Remaining limits |
|---|---|---|
| F01 | PNG, JPEG or up to five PDF pages, editable text, low-scoring OCR words by page | English and Bengali OCR. Confidence is a Tesseract recognition signal. It cannot establish authenticity. |
| F02 | 50 job rows from 21 Ministry permissions of 2026, 19 agencies and 9 countries, matched by memo, date, country, employer and role | A curated subset, typed by hand. Letters that name workers are excluded, which removes the Japan letters we opened. No Gulf letter is included. |
| F03 | 2,862 RAIMS entries in the 2026-12-31 snapshot. Shows conflicts, status and validity separately from payment guidance | Checked offline, with an operator refresh command. Unlabeled agency names are not matched. |
| F04 | Conditional payment warnings, missing evidence and source-specific fee terms on an exact row | Limited negation rules. No representative or account ownership lookup. |
| F05 | Distinguishes employer and role from salary. Reports multiple alternative rows without selecting one | Pay is compared only in USD and only when the letter states monthly or basic monthly pay. Without an official row, offer and contract pay are compared on the condition that both are for one job. |
| F06 | Original quotes and Bengali and English explanations of selected English, Arabic and Bengali clauses. Full English sentences from two published blank contract forms (Bangladesh Embassy Riyadh, a Qatar household form) are recognised | No general translation. Arabic input requires text. Other contract wording may be missed. |
| F07 | Compares same-job monthly USD, daily or weekly hours, duration, meals, housing, leave and overtime | Only recognized phrases with comparable units. |
| F08 | Flags money owed for leaving early, deductions, passport retention, uncertain overtime, return ticket, medical expenses, termination and probation language | Rule coverage is partial. No legal determination. |
| F09 | Source links, OCR page references and four counted outcomes for six term groups | Edited or reopened text loses page anchors. Counts are term groups only. |
| F10 | Preview labeled payslip figures and require confirmation before importing a comparable full month | Compared only in the contract's own currency. Unknown layouts require manual review. |
| F11 | Costs, fixed conversion, living and family spending, complete repayment schedule and post-contract debt | User supplies amounts. Equal instalments need three answers. Anything above the loan is shown as interest and fees. No guessed rates or taxes. |
| F12 | Offer and contract scenarios, optional extra earnings, recovery, budget limit and monthly cash flow | Projections assume fixed income, expenses and exchange rate. |
| F13 | Read labeled BDT receipts, confirm before adding, flag duplicates, track receipt gaps and remaining budget | No storage of raw receipt images or bank integration. |
| F14 | Select evidence and payments, edit, review and print a complaint draft | Printing is local. The app never files a complaint. |
| F15 | Dictation, speech and confirmation for simple standalone lakh/thousand amounts | Requires browser support. Compound amounts must be entered manually. |

## Account and deployment checks

Run the tests in docs/production.md. The production workflow additionally checks a disposable PostgreSQL database, role privileges, backup restoration and Chromium. Confirm an actual successful run before rollout. All credentials and cases used for testing must be synthetic.
