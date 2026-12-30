# UI lane

React client with two locales. Work on `work/claude`, base f0c743749869101c05fbdc6ecad74ae273232305.

| Task | State | Previous commit | Files |
|---|---|---|---|
| U1 | done | f0c7437 | frontend/src/main.tsx, source.js, style.css, tests |
| U2 | done, real device pending | 0a9596e | frontend/src/main.tsx, voice.ts, style.css, tests |
| U3 | done, typed or labelled USD payslips | 77ea330 | frontend/src/main.tsx, draft.ts, style.css, tests |
| U4 | done for equal instalments, needs work/codex merged | 540ec8b | frontend/src/Loan.tsx, loan.js, main.tsx, style.css, tests |

## What changed

- U1. Each amount shows the words it was read from. "Fix amount" opens the text with those digits selected and scrolled into view. An unverified result lists what is missing. Permission rows are labelled and differences are written as more or less. Pressure to pay sits under "Before you pay".
- U2. Messages follow a language switch. Listen reads the whole report instead of the first 900 characters and has a Stop. Each microphone failure has its own advice. Focus moves to the new heading. A late reply cannot restore a cleared case.
- U3. A payslip is compared only when all three amounts are filled and the worker confirms a full month. The draft separates the worker's account, document quotes, the app's comparison, payments and attachments. Each item can be left out. Later changes mark the draft outdated and require a new review instead of erasing it.
- U4 and the rest of U3, on the team's request, against work/codex a5649bd before the integrator has published the contract. The loan needs four answers. The app builds the month rows for `/api/budget/schedule`. Anything paid above the loan is shown as extra cost, with no assumed interest rate. Uneven instalments are not supported. A payslip photo or PDF fills the fields through `/api/read` and `/api/payslip`. A printed net pay that does not add up blocks the comparison.
- `agencyStatus` conflict and expired have their own wording. Messages scroll into view.
- On main's current backend the loan and payslip upload show an error message, because those routes do not exist there. Merge work/codex first.
- Account and case routes have no UI. Decide on login before release.

## Checks

- `npm --prefix frontend test` 10 passed. `npm --prefix frontend run build` passed.
- `TEST_URL=... python frontend/tests/ui_check.py` 14 passed and `scripts/smoke.py` passed, with this UI served by the backend from work/codex a5649bd. u1_agency, u3_slip_upload and u4_loan need that backend.
- 200% zoom checked for overflow at 320 and 640 px widths. The payslip check uses real Tesseract on a generated image.
- The speech checks use stand-ins for the browser speech APIs. Real Bengali voice, microphone, a physical phone, a real payslip photo and paper print are untested. Only the local clock was checked, not the portal.

## For the API lane and integrator

**B1. Fixed by a5649bd.**

**B2. Published fee limit (still open, strongest gap found).** a5649bd withholds it as unconfirmed. To confirm, open the PDF linked in memory.md and read clause (ঝ) from the last lines of page 1 to the first lines of page 2. Render the pages, because the extracted Bengali text is broken. Source is the same RL2062 permission, clause (ঝ), pages 1–2. Read by eye on 31 Dec 2026. After visa and flight are confirmed, the agency may collect at most Tk 1,67,000 from the worker, only by cheque, bank draft or pay order. An offer asking for money today to a personal number conflicts with those terms even when the salary cannot be compared.

- Request stays the same. Additive response field, null when the matched permission states no amount:

```json
{"fee":{"limit":167000,"currency":"BDT","methods":["cheque","bank_draft","pay_order"],"after":["visa","flight"],"page":1,"sample":false}}
```

- DEMO-01 needs its own fictional limit so the sample shows it. Never copy the real limit into the sample.
- Return it only for a matched permission, not for an RL alone. Some Serbia permissions of December 2026 state no amount. That is unknown, not zero.
- UI once published: limit beside the budget cost, and the payment terms beside the pressure quote. State the clause. Do not call the broker a fraud.

**B3. Used by this UI.** `agencyStatus`, `/api/budget/schedule`, `/api/payslip` and `pages` from `/api/read`. Please export the contract with the merge.

**B4. Docs.** README, /docs, features.md and progress.md still say Claude Code has not run. The integrator should record this lane's work there.

Next owner: integrator.
