# Required scope and evidence

All fifteen goals remain. Read PROJECT_CONTEXT.md for intended behavior. This is the baseline status, not a certification. Branch logs supersede older notes when supported by checks.

| ID | Outcome to test | Baseline and next gap |
|---|---|---|
| F01 | Upload PNG/JPEG or ≤5-page PDF, correct OCR and recheck | Local OCR and text preview. Needs structured confidence and more language samples |
| F02 | Match exact government job row with date and memo | Two source rows, no live updates or automatic refresh |
| F03 | Check RL independently of payment authority | One dated agency and fictional sample. Add name and expiry cross-check |
| F04 | Detect request to send funds now or delay receipt | Limited phrase rules. Improve negations, missing employer and mixed scripts |
| F05 | Compare A $345 with A $300 and B $345 | Deterministic sample plus published reference amounts. Never mix origins |
| F06 | Source clause and Bengali meaning | Small bilingual glossary only. Open-ended Arabic and model translation remain |
| F07 | Compare like-for-like offer and contract | Basic monthly USD and clause excerpts. Hours and duration remain |
| F08 | Detect conditional overtime and confusing deductions | Rules only. Extend missing clauses and exceptions |
| F09 | Show source, mismatch, uncertainty and action | Inline report. Needs page-level OCR anchors and complete status counts |
| F10 | Compare same-month basic and deductions | Confirmed manual amounts only. No payslip OCR |
| F11 | Estimate months and surplus | Fixed conversion, interest-free. Add loan schedule |
| F12 | Change salary assumptions and optional extra | Sample salary switch, manual extras. No guaranteed overtime |
| F13 | Log paid with/without receipt, flag duplicate | Session ledger. No image storage or OCR of receipts |
| F14 | Review editable complaint and print to PDF | Local browser draft only. No automatic submission or certified evidence |
| F15 | Dictate and listen in selected language | Browser dependent. No offline guarantee or structured spoken amounts |

Acceptance examples: one changed amount changes F05, one missing role gives unknown, a valid RL alone never grants permission, 345 → 300 means 24 → 32 months under sample assumptions. Do not label planned scope complete.
