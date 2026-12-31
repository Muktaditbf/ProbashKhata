# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Bangladeshi workers planning to take a job abroad. They use their own phone, often with a photo of an offer in hand while an agent or broker is asking for money. Many read slowly, so words must be short and everyday. Bengali comes first and English is the second language. Family members and support staff may help, but the worker is the primary user.

## Product Purpose
Check a job offer before any money is paid. The app compares the offer with published Ministry recruitment permissions, the agency register and the contract, then keeps payments, payslips and a complaint draft in one case. Success means the worker knows whether to hold back payment, why, and what to ask next.

## Positioning
It compares the paper in the worker's hand with the pay and the fee limit written in the original government permission for that same job, and links to that letter. A licence lookup or job board does not do this.

## Operating Context
- Input: a photo, PDF, pasted text or dictation of an advertisement, offer or contract.
- The riskiest moment is a demand for cash today with a receipt promised later.
- Later uses: working out months to recover the cost, logging payments, checking a payslip, printing a complaint draft.

## Capabilities and Constraints
- 50 job rows from 21 permissions in 9 countries and a dated copy of 2,862 agency entries. No Gulf or Malaysian permission is included. One BOESL notice for Malaysia is held separately and was compared with the PDF on the state portal.
- Every check also reads the public circular list on oep.gov.bd and the RAIMS agency register live, and keeps them for 30 minutes. Only those lists are downloaded. The worker's paper is compared on our own server and is never sent to those sites. Only for a ministry notice, a few words of its title are searched on probashi.gov.bd. If a site is down the saved copy is used and the screen says so.
- Four outcomes for each compared fact: matched, mismatch, missing, unverified. The app never says safe and gives no score.
- Warning signs have three levels: none found, some, strong. They come from the paper's own words, the licence status and user reports, and each sign is listed. The app speaks of signs of fraud and never calls a person or agency a fraud.
- A government notice without a job is named as such. If the uploaded file is identical to the copy on probashi.gov.bd the screen says so. The same title alone is not called proof.
- User reports are claims. Only counts and chosen reasons are shown, marked as unproven. Phone numbers and visitors are stored as keyed codes, one connection counts once, and a reporter can take a report back.
- News is searched by company or agency name only. A story is shown after the name was found on its page.
- Listed agency, confirmed representative and authority to collect money are three separate facts. The last two are never confirmed by the app.
- Results come from written rules, never from a generative model. AI may read a paper when the worker asks, and the worker confirms each value before the rules use it.
- Optional voice uses Google Gemini to write down speech and read text aloud. It does not judge an offer.
- An account is optional. Saving is manual. The app never files a complaint or moves money.
- Quotes, licence numbers and proper names are never translated.
- React and Vite frontend, FastAPI backend. External runtime services: optional Google Gemini for voice and reading, public government pages and Bing News.

## Brand Commitments
The name ProbashKhata / প্রবাসখাতা and every existing feature stay. The look is set in docs/design.md.

## Evidence on Hand
- backend/circulars.py, backend/permissions.json, backend/agencies.json, shared/sample.json (fictional sample).
- No testimonials, usage numbers, partners or field results exist. Never invent them.

## Product Principles
1. Whether to pay now comes first, evidence second.
2. Show the original words beside every conclusion.
3. Say what is unknown as plainly as what is known.
4. One decision per screen, reachable with a thumb.

## Accessibility & Inclusion
Bengali and English at 320 to 1280 px and at 200% zoom. Targets of at least 44 px, visible focus, read-aloud and dictation where the browser supports them. Meaning is never carried by colour alone.
