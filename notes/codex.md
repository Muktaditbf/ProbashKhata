# API lane
Synthetic and dated snapshot matching, OCR and budget implemented. Six unittest cases. No live lookup or unrestricted translation.

## C1 and C2 • base f0c743749869101c05fbdc6ecad74ae273232305

- C1 implemented in backend/engine.py. Previously RL2062 with "Agency: Other" returned true. Explicit conflicting agency labels and dates past 31 May 2028 now yield the existing unverified state. The date is inclusive in Dhaka. A missing name leaves only the snapshot listing. Free-form names and live status are outside this check.
- C1 proposal for integrator review. POST /api/check with {"offer":"RL2062\nAgency: Other"} could add {"agencyStatus":"conflict"} alongside license=false. Values listed, unknown, expired and conflict. UI copy for conflict could be “এজেন্সির নাম মেলেনি” / “Agency name mismatch”. No shared schema changes here. Never infer payment authority.
- C2 implemented. Previously separate numbers could identify a memo, a negation hid later payment pressure and USD 300 to 350 returned 300. Require full memo suffix and dated evidence, separate sentences and exclude salary ranges. Mixed intent within one sentence remains ambiguous.
- backend/tests/test_review.py adds six cases. Project venv with PYTHONPATH=/usr/lib/python3.14/site-packages for local Pydantic, python -m unittest discover -s backend/tests -v passed 12 total. FastAPI and PDF packages unavailable, so malformed uploads and browser integration remain untested. Portal unavailable twice. Local Dhaka clock checked.
- Next owner is integrator for schema review and full integration tests. C3 and C4 remain pending.

## C3 • base 5b3af1416d4681de69d2159f8fda2aa4b7c3e7e1

- In backend/engine.py and backend/evidence.py, the existing check now recognizes four complete Arabic clauses via existing bilingual labels. Previously “No free food” matched “free food”. Complete statement matching rejects that example and conditional housing. Only the small glossary is supported. Split or longer sentences need manual review.
- backend/documents.py keeps real page boundaries, including internal blank lines. backend/main.py still returns joined text. No API schema changes. Only English and Bengali OCR data are bundled. Arabic support requires pasted text or a text PDF.
- Proposal for the integrator and U3. Extend POST /api/read with pages alongside text. For a two-page document, return e.g. {"text":"Free food\n\n8 hours/day","pages":["Free food","8 hours/day"]}. Pass original or individually corrected pages to findings(). Each document is separate. Example output [{"page":1,"kind":"food","quote":"Free food"},{"page":2,"kind":"hours_day","quote":"8 hours/day","value":8}]. Display daily and weekly units separately. Do not infer page numbers from edited flat text. Use “দৈনিক কর্মঘণ্টা / Daily hours”, “সাপ্তাহিক কর্মঘণ্টা / Weekly hours”, “মাস / Months”.
- Proposed POST /api/payslip fixture is SLIP plus CONFIRMED from backend/tests/test_documents.py. Send {"pages":[...],"check":{...}}. Use payslip(pages) for preview. Only call compare_basic after confirmation for a single worker, job and month. The example yields {"change":-20,"ask_deductions":true}. Show “মূল বেতনের পার্থক্য / Basic pay difference” separately from “কর্তনের কারণ জিজ্ঞেস করুন / Ask about deductions”. Null means “আগে তথ্য যাচাই করুন / Review details first”. Strict labeled lines only. Other layouts require correction. Do not infer arrears.
- Project venv with system Pydantic and local Pillow 13.0.0 (lock specifies 12.2.0), python -m unittest discover -s backend/tests -v ran 24 with 23 passing and 1 PDF skip. Tesseract on shared/offer.png produced USD 345 and a 45 mismatch. Missing reader returned 503. FastAPI and real PDF parsing unavailable. Portal DNS unavailable, local deadline guard passed. Next is C4.

## C4 • base fd727b9c013186410c27954e690a6a5fe6d70824

- backend/finance.py implements an explicit, complete BDT repayment schedule. backend/engine.py shares monthly surplus and recovery math. backend/tests/test_finance.py covers uneven payments, grace periods, zero savings, extra earnings, invalid schedules and terms longer or shorter than the contract.
- The current /api/budget ignores unknown fields. Do not send it a loan. Proposed separate POST /api/budget/schedule for integrator and U4 review, with FinancedBudget input and project() output. No runtime route has been added. Example request and result follow.

```json
{"wage":300,"cost":480000,"rate":120,"living":15000,"family":6000,"months":1,"borrowed":10000,"schedule":[{"month":1,"principal":10000,"interest":500,"fee":50}]}
```

```json
{"opening":-470000,"interest":500,"fees":50,"flow":[{"month":1,"payment":10550,"available":4450,"cash":-465550,"outstanding":0}],"remaining_due":0,"balance":-465550,"months":33,"limit":14450}
```

- “কিস্তির পর অবশিষ্ট / After instalment” is monthly available cash. Opening is the negative out-of-pocket cost. Running cash includes opening. Outstanding is principal only. “চুক্তির পর বাকি কিস্তি / Payments after contract” includes all later charges and principal. Balance reserves those payments without counting future salary. Recovery months assume unchanged income and expenses beyond the term if needed. Limit is a personal budget estimate under the supplied schedule.
- Cost includes borrowed principal and excludes the separately entered interest and fees. Supply one row per month starting at 1, including explicit zeroes. No inferred rates, refinancing, upfront fees or missing payments. On validation errors withhold totals and display “কিস্তির সূচি যাচাই করুন / Review repayment schedule”.
- 24 instalments of 10,000 principal + 500 interest + 50 fee on the original USD 300 example give 4,450 available, 33 months and a 133,200 deficit. Without charges it remains 32 months and a 120,000 deficit.
- Project venv with local packages as in C3, python -m unittest discover -s backend/tests -v ran 31 with 30 passing and the PDF skip. A separate seed 20261231 check reconciled 500 schedules against earnings less cost, interest and fees. Check and Budget model schemas equal shared/openapi.json. Local time guard passed, portal unavailable. Next owner is the integrator for schema decisions, locked-environment tests and UI coordination.

## Production backend • base 8fd19560f06861d4bb96c3a16188a717d60f701e

- The new production request supersedes the stateless MVP scope. backend/accounts.py, database.py and migrations add revocable sessions and owner-scoped, revision-checked case snapshots. The production configuration requires PostgreSQL and a public HTTPS origin. A local SQLite file under ~/.probashkhata is used only in local mode. No external database was provisioned.
- backend/main.py exposes C3, C4 and account routes. Send X-PK: 1 on account and case mutations, X-PK-User with signed-in username when creating a case. Use ?revision= on PUT and DELETE. POST /api/payslip returns fields, invalid and comparison. GET /openapi.json is the runtime contract. Production app requires a compatible release of the UI.
- B1 fixed canonical Bengali matching in engine.py and evidence.py. B3 agencyStatus added. B2 unconfirmed fee limits withheld. Dockerfile, compose.yaml and requirements-postgres.txt specify a proposed deployment. docs and shared API exports remain with integration.
- Python 3.12 with cached lockfile packages, PK_TEST_POLL=1 python -m unittest discover -s backend/tests -v passed all 37, including PDF and backend/tests/test_api.py. PK_TEST_POLL periodically wakes asyncio during in-process tests in the restricted shell. YAML parsed. Docker, actual PostgreSQL, live sockets and end-to-end browser checks remain unavailable here. Use synthetic data until reviewed. Local Dhaka deadline guard passed, portal inaccessible.

## Production destination data · base 522a2ba

- 2026-12-31. On production/app, added a versioned destination catalogue with 23 profiles, 424 observations and 16 source entries. See docs/destinations.md for provenance, excluded data and update procedure. The jurisdiction guide and local currency scenarios are separate from the seven published job rows. No new agency or permission records were inferred.
- backend/destinations.py and migration 002 install a reviewed edition in one transaction. The account schema reads older case payloads as USD. GET /api/destinations, the offer report and budget are wired into the bilingual UI. Cases, sessions, accounts and source integrity were checked on disposable SQLite data. The private local database was read-only here. No hosted database, real browser or PostgreSQL migration was run.
- Checks passed with PK_TEST_POLL=1 python -m unittest discover -s backend/tests -v (62), frontend build, frontend Node tests (9) and simulated DOM journeys against the API. Next release checks are an isolated PostgreSQL upgrade and Chromium including u4_destinations. The MVP branch checker only recognizes the contest lanes. This work remains on the separate production branch.
