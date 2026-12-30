# UI lane

React client with two locales. Work on `work/claude`, base f0c743749869101c05fbdc6ecad74ae273232305.

| Task | State | Previous commit | Files |
|---|---|---|---|
| U1 | done | f0c7437 | frontend/src/main.tsx, source.js, style.css, tests |
| U2 | done, real device pending | 0a9596e | frontend/src/main.tsx, voice.ts, style.css, tests |
| U3 | done for typed payslips | 77ea330 | frontend/src/main.tsx, draft.ts, style.css, tests |
| U4 | waiting for an approved loan contract | — | — |

## What changed

- U1. Each amount shows the words it was read from. "Fix amount" opens the text with those digits selected and scrolled into view. An unverified result lists what is missing. Permission rows are labelled and differences are written as more or less. Pressure to pay sits under "Before you pay".
- U2. Messages follow a language switch. Listen reads the whole report instead of the first 900 characters and has a Stop. Each microphone failure has its own advice. Focus moves to the new heading. A late reply cannot restore a cleared case.
- U3. A payslip is compared only when all three amounts are filled and the worker confirms a full month. The draft separates the worker's account, document quotes, the app's comparison, payments and attachments. Each item can be left out. Later changes mark the draft outdated and require a new review instead of erasing it.

## Checks

- `npm --prefix frontend test` 6 passed. `npm --prefix frontend run build` passed.
- `TEST_URL=... python frontend/tests/ui_check.py` 11 passed. `scripts/smoke.py` passed.
- Both browser suites also passed with the backend from work/codex 8fd1956, whose 31 unit tests passed in a venv built from requirements.lock.
- The speech checks use stand-ins for the browser speech APIs. Real Bengali voice, microphone, a physical phone, 200% zoom and paper print are untested. Only the local clock was checked, not the portal.

## For the API lane and integrator

**B1. Bengali spelling variants break matching (bug, on main and 8fd1956).** য়, ড় and ঢ় each have two Unicode encodings and keyboards differ. In the sample offer with Vietnam written in Bengali, U+09DF gives `mismatch` and U+09AF U+09BC gives `unverified`. Suggested fix: apply `unicodedata.normalize("NFC", …)` to the input in `clean()` and to the Bengali patterns and names. Clause patterns that run on the raw text need the same. Return quotes from the original text.

**B2. Published fee limit (proposal, strongest gap found).** Source is the same RL2062 permission, clause (ঝ), pages 1–2. Read by eye on 31 Dec 2026. After visa and flight are confirmed, the agency may collect at most Tk 1,67,000 from the worker, only by cheque, bank draft or pay order. An offer asking for money today to a personal number conflicts with those terms even when the salary cannot be compared.

- Request stays the same. Additive response field, null when the matched permission states no amount:

```json
{"fee":{"limit":167000,"currency":"BDT","methods":["cheque","bank_draft","pay_order"],"after":["visa","flight"],"page":1,"sample":false}}
```

- DEMO-01 needs its own fictional limit so the sample shows it. Never copy the real limit into the sample.
- Return it only for a matched permission, not for an RL alone. Some Serbia permissions of December 2026 state no amount. That is unknown, not zero.
- UI once published: limit beside the budget cost, and the payment terms beside the pressure quote. State the clause. Do not call the broker a fraud.

**B3. OK to publish from the UI side.** `agencyStatus` from C1, so the UI can separate a name mismatch from an unlisted RL. `/api/budget/schedule` from C4, after which U4 can start. `/api/payslip` from C3 can fill the U3 fields for confirmation.

**B4. Docs.** README, /docs, features.md and progress.md still say Claude Code has not run. The integrator should record this lane's work there.

Next owner: integrator.
