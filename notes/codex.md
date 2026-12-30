# API lane
Synthetic and dated snapshot matching, OCR and budget implemented. Six unittest cases. No live lookup or unrestricted translation.

## C1 and C2 • base f0c743749869101c05fbdc6ecad74ae273232305

- C1 implemented in backend/engine.py. Previously RL2062 with "Agency: Other" returned true. Explicit conflicting agency labels and dates past 31 May 2028 now yield the existing unverified state. The date is inclusive in Dhaka. A missing name leaves only the snapshot listing. Free-form names and live status are outside this check.
- C1 proposal for integrator review. POST /api/check with {"offer":"RL2062\nAgency: Other"} could add {"agencyStatus":"conflict"} alongside license=false. Values listed, unknown, expired and conflict. UI copy for conflict could be “এজেন্সির নাম মেলেনি” / “Agency name mismatch”. No shared schema changes here. Never infer payment authority.
- C2 implemented. Previously separate numbers could identify a memo, a negation hid later payment pressure and USD 300 to 350 returned 300. Require full memo suffix and dated evidence, separate sentences and exclude salary ranges. Mixed intent within one sentence remains ambiguous.
- backend/tests/test_review.py adds six cases. Project venv with PYTHONPATH=/usr/lib/python3.14/site-packages for local Pydantic, python -m unittest discover -s backend/tests -v passed 12 total. FastAPI and PDF packages unavailable, so malformed uploads and browser integration remain untested. Portal unavailable twice. Local Dhaka clock checked.
- Next owner is integrator for schema review and full integration tests. C3 and C4 remain pending.
