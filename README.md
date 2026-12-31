<div align="center">

# প্রবাসখাতা · ProbashKhata

### A broker wants your money today. Check the job offer first.

টাকা দেওয়ার আগে বিদেশের চাকরির কাগজটা মিলিয়ে দেখুন।

<a href="https://probashkhata.onrender.com"><img src="https://img.shields.io/badge/OPEN_THE_LIVE_APP-2743c9?style=for-the-badge&logo=render&logoColor=white" alt="Open the live app" height="46"></a>
&nbsp;
<a href="https://probashkhata.onrender.com/docs"><img src="https://img.shields.io/badge/READ_THE_DOCS-111a33?style=for-the-badge&logo=readthedocs&logoColor=white" alt="Read the docs" height="46"></a>

No sign-up needed. The free server sleeps, so the first visit can take about a minute. If you see an error page, wait a minute and reload.

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15_%7C_17-4169E1?logo=postgresql&logoColor=white)
![Tesseract OCR](https://img.shields.io/badge/Tesseract_OCR-5-5A6AA5)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-optional-8E75B2?logo=googlegemini&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

SEU CS Spark 2026, Round 1 · Domain B · SDG 10, target 10.7 (safe and responsible migration)

[Try it](#try-it-in-2-minutes) · [Features](#features) · [Tech stack](#tech-stack) · [Hosting](#where-everything-is-hosted) · [How it works](#how-it-works) · [Test results](#what-we-measured) · [Limitations](#limitations-we-know-about) · [AI disclosure](#third-party-work-and-ai-disclosure)

</div>

![A pay mismatch found in the sample offer](docs/img/compare-en.jpg)

*The fictional sample. The broker promises $345, the permission says $300. That gap turns 24 months of payback into 32, on a 24-month contract.*

**In three steps:** show the paper, see what matches, then decide about the money.

**Status: working pilot.** It is ready to try with invented papers. It has not been tested with real workers, and it has not had an outside security review.

## The problem

A worker in Bangladesh gets a job offer on WhatsApp. The broker wants money today. The worker cannot tell whether the salary is real, because the proof is spread over several government websites and scanned PDFs.

| What is known | Source |
|---|---|
| About 1.13 million Bangladeshis went abroad for work in 2025 | [UNB, citing RMMRU](https://unb.com.bd/category/Bangladesh/bangladeshs-overseas-labour-migration-up-12pc-in-2025-rmmru/176883) |
| The average cost of going was about Tk 4.17 lakh. It took about 17.6 months of income to earn it back | [TBS](https://www.tbsnews.net/bangladesh/migration/it-takes-expats-176-months-recoup-recruitment-cost-bbs-159871) and [Dhaka Tribune](https://www.dhakatribune.com/bangladesh/399203/highest-costs-lowest-returns-bangladeshi), on the BBS survey published in 2020 |
| 51% of the migrants in a 2017 survey in Tangail met fraud or abuse at some stage | [Prothom Alo, on the RMMRU study](https://en.prothomalo.com/bangladesh/51-per-cent-migrants-face-fraudulence-Study) |
| Workers who complain later get back about 12 to 15% of their costs | [Dhaka Tribune, on the OKUP study](https://www.dhakatribune.com/bangladesh/laws-rights/425738/study-migrant-workers-recover-12-15%25-of-costs) |

These figures come from press reports of the studies. The Tangail survey covers one area and is from 2017, so it does not describe the whole country today.

**The gap.** Help mostly comes after the money is gone. ProbashKhata works at the one moment when the worker still has a choice: before paying.

## The idea

Show the paper. The app puts the broker's words beside the government's words and says one of three things for each fact: it matches, it does not match, or we do not know.

It then answers the next question in the worker's mind: "If I go on the contract's pay, how long until I earn my money back?"

**Who it is for:** first-time migrant workers, their families, and the training centres and migrant groups that help them.

## Features

| Area | What works today |
|---|---|
| **Read the paper** | Photo, scan, PDF or pasted text in Bangla, English, or Bangla written in English letters. Shadows are evened out before reading |
| **Compare** | Offer against permission, and offer against contract: job, pay, hours, food, housing, leave and overtime. Pay in 19 currencies, compared only in the same currency |
| **Government look-up** | Public OEP job circulars, the RAIMS agency register and ministry notices are read live. A dated copy is used, and named as such, when a site does not answer |
| **Warning signs** | Money today, mobile wallet, no receipt, no interview, guaranteed visa, secrecy and passport demands, each with the exact words from the paper |
| **Agency and broker** | Licence status, news from a fixed list of newsrooms, and reports from other users, always marked as unproven |
| **Cost and loan** | Months to break even on the offered pay and on the contract pay, and what is still owed when the contract ends |
| **Records** | Payments and missing receipts, payslip against contract, and a complaint draft to print |
| **Voice** | Speak an offer, or have the page read aloud, in Bangla |
| **Saved cases** | Optional account. Checking an offer needs no account |

### What makes it different

1. **It works before payment.** Complaint systems begin after the loss.
2. **It says "not known".** Unclear pay stays empty. There is no fraud percentage and nobody is called a fraud.
3. **The worker can see why.** Every amount and warning shows the words it came from.
4. **AI does not decide.** Written rules make every result. AI only helps to read a paper, and a person confirms each value.
5. **It follows the money to the end.** A $45 pay gap is shown as 24 months turning into 32, on a 24-month contract (sample figures).
6. **It understands how brokers write,** for example "beton 1700 ringgit, ajkei taka den".

We looked at the official sites and at existing apps, and did not find one that compares an offer's pay with its permission in this way. Our search was not exhaustive, so we do not claim to be the first.

## Screenshots

All data shown is invented.

| Warnings in Bangla | Cost and loan |
|---|---|
| ![Strong warning on an invented broker message](docs/img/warnings-bn.jpg) | ![33 months to break even on the contract pay](docs/img/loan-en.jpg) |
| **Reading a photo** | **Home** |
| ![Text read from a photo, ready for review](docs/img/scan-en.jpg) | ![Home page in Bangla](docs/img/home-bn.jpg) |

| Phone: home | Phone: result | Phone: cost | Phone: payslip |
|---|---|---|---|
| ![](docs/img/phone-home-bn.jpg) | ![](docs/img/phone-result-bn.jpg) | ![](docs/img/phone-cost-bn.jpg) | ![](docs/img/phone-payslip-bn.jpg) |

## Try it in 2 minutes

1. Open [the live app](https://probashkhata.onrender.com). No sign-up is needed. Tap **EN** for English.
2. Tap **Overstated pay**. You see "Don't pay yet", with $345 against $300.
3. Open **Cost**. The payback time grows from 24 to 32 months.
4. Upload `test-files/11-saudi-offer-phone-photo.jpg`, check the text, then tap **Check offer**.
5. Paste `test-files/05-broker-message-banglish-scam.txt` to see the warnings, and `06` to see that an ordinary offer raises none.

All eleven files and their expected answers are in [`test-files/`](test-files/README.md).

### Demo sign-ins

Only saved cases need an account. There is one kind of user and **no admin panel**.

| User | Username | Password |
|---|---|---|
| Worker, two saved cases | `demo_worker` | `SparkDemo-2026` |
| Family member, one saved case | `demo_family` | `SparkDemo-2026` |

These two exist only on the public demo server, hold only invented data, and are restored every five minutes if someone changes them. One user cannot open another user's cases.

## Tech stack

| Part | What we used | What it does here |
|---|---|---|
| **Languages** | TypeScript, Python, SQL, CSS, HTML, JavaScript, Shell | TypeScript for the interface, Python for the server and rules, SQL for the database, JavaScript for interface tests, Shell for deployment |
| **Frontend** | React 19, Vite 7, Lucide icons, Anek Bangla font, hand-written CSS | One small bundle in Bangla and English, for cheap phones |
| **Backend** | FastAPI, Uvicorn, Pydantic | The API. Every input has a checked shape and size |
| **Reading papers (OCR)** | Tesseract 5 with the `tessdata_best` Bangla and English models, Pillow, pypdf, pypdfium2 | Cleans up photos and reads scans and PDFs on our own server |
| **Database** | PostgreSQL through psycopg 3, or SQLite on a laptop | Accounts, saved cases and reports |
| **AI, optional** | Google Gemini: Flash and Flash-Lite models, and Flash-Lite TTS | Speech to text, reading aloud, reading what a scan missed, sorting news. It never decides a result |
| **Live data** | OEP, RAIMS, the expatriates' welfare ministry, Bing News RSS | Licences, circulars, notices and news |
| **Deployment** | Docker, Docker Compose, Render | One container for the demo, Compose for a lasting server |
| **Testing** | Python unittest, Node test runner, Playwright, Ruff, Prettier, GitHub Actions workflow | Server, interface and browser checks |

Exact versions are in [`backend/requirements.lock`](backend/requirements.lock) and [`frontend/package.json`](frontend/package.json).

## Where everything is hosted

The live demo is **one Docker container on Render** (free plan, Singapore). It is described in [`render.yaml`](render.yaml), and a push to `main` is set to deploy it.

| Part | Where it runs |
|---|---|
| **Frontend** | Built by Vite and served by the FastAPI server, at [probashkhata.onrender.com](https://probashkhata.onrender.com) |
| **Backend and OCR** | The same container, under `/api` |
| **Database** | PostgreSQL 15 inside the same container, closed to the internet. It starts fresh on every restart, so this is for the demo only |
| **Docs page** | The same server, at [/docs](https://probashkhata.onrender.com/docs) |
| **AI** | Google's Gemini service, called only from our server |
| **Source code** | This GitHub repository |
| **API keys** | Render's private settings. They are not in this repository and never reach the browser |

For lasting data, [`backend/compose.yaml`](backend/compose.yaml) runs the app with its own PostgreSQL 17.

## How it works

```mermaid
flowchart LR
    A[Photo, PDF, text or voice] --> B[Read the words]
    B --> C{Worker checks<br/>the text}
    C --> D[Rules pick out country,<br/>job, pay, licence, demands]
    D --> E[Compare with<br/>government records]
    D --> F[Compare with<br/>the contract]
    D --> G[Look for<br/>warning signs]
    E & F & G --> H[Matches, differs<br/>or not known]
    H --> I[Payback time,<br/>what to say, what to keep]
```

1. **Read.** A PDF with good text is read directly. A scan or photo goes through Tesseract on our own server.
2. **Confirm.** The worker sees the text and can correct it. Doubtful words are marked.
3. **Match.** Memo number, date, country, company and job must agree before a permission's pay is used.
4. **Answer.** The first line says what to do now. The details are one tap away.

## System architecture

```mermaid
flowchart TB
    subgraph Browser
        UI[React app<br/>Bangla and English]
    end
    subgraph Server[FastAPI server]
        API[HTTP layer<br/>size, origin and rate limits]
        READ[Reader<br/>separate process, time limit]
        ENG[Rule engine<br/>pay, terms, warnings, budget]
        LIVE[Live look-up<br/>kept 30 minutes]
        ACC[Accounts and cases]
        AI[Optional AI helper<br/>reading and voice]
    end
    DB[(PostgreSQL<br/>SQLite on a laptop)]
    REF[/Dated copy: 2,862 agencies,<br/>50 job rows, 23 countries/]
    GOV[OEP, RAIMS,<br/>Probashi ministry]
    NEWS[Bing News RSS<br/>and newspapers]
    GEM[Google Gemini]
    UI <--> API
    API --> READ --> ENG
    API --> ENG
    API --> ACC --> DB
    API --> LIVE --> GOV
    API --> NEWS
    API --> AI -.after the user agrees.-> GEM
    ENG --> REF
```

### Code map

```
backend/        API, rules, reader, live look-up, accounts, tests/, migrations/
frontend/src/   React interface
frontend/tests/ unit and browser checks
test-files/     sample papers with expected answers
shared/         API contract (openapi.json) and the sample record
docs/           the /docs page, deployment and data notes
scripts/        setup, backup, smoke test, container rehearsal
```

## Security and privacy

- Uploaded files are read in a separate process with a time limit and are not kept. Text is saved only when the user presses Save.
- Passwords are stored as scrypt hashes. Session cookies are HttpOnly, SameSite=Strict, and Secure in production.
- Strict content policy, same-origin writes, size limits, and rate limits on sign-in, upload and AI use.
- The web process uses a database role that cannot change the schema.
- Reported phone numbers and the reporter's address are stored only as keyed codes.
- No key or password is in this repository, except the two demo sign-ins above, which are published on purpose.

## What we measured

All tests ran on our own computer on 31 December 2026.

| Test | Result |
|---|---|
| Backend tests | 139 of 139 pass |
| Frontend unit tests | 12 of 12 pass |
| Offer messages we had **not** used while writing the rules | Country and pay right in **24 of 30** at first try |
| Warning signs in unseen wording | **17 of 20** at first try |
| 41 invented broker messages, after fixes | Country 41 of 41. Pay found in 33, wrong in 0, left unknown in the rest. 22 of 22 scams warned. No false alarm on 19 ordinary offers |
| The same 22 scams before we fixed the rules | 13 of 22 |
| Facts checked in 24 real public circulars, after fixes | 78 of 78, up from 70 |
| Wrong letters on eight invented bad photos | From about 20% down to under 2% |
| 600 page reads, 30 at a time | All succeeded, median 33 ms |

**Read these with care.** We wrote most of the test messages and fixed the rules after seeing the mistakes, so the higher numbers are optimistic. The first-try numbers, 24 of 30 and 17 of 20, are the fairer guide to new papers. Reading speed on a free host is much slower than on our computer.

## Impact

### What it could change

| Today | With a full production version |
|---|---|
| The worker trusts the broker's word | The worker sees the official pay next to it, within minutes |
| The pay cut may be found only after leaving | The pay cut is found before signing |
| Each family learns about a bad broker alone | Reports from one family warn the next |
| A complaint starts with no proof | Receipts, offer, contract and payslip are already in order |

### Size of the problem in money

This is **arithmetic with assumed numbers, not a result**:

- If 1,000 workers avoid one wrong payment of Tk 50,000, families keep Tk 5 crore.
- On the sample job, $45 less a month at Tk 120 is Tk 1,29,600 less over 24 months.

We have not measured money saved, time saved by workers, or how many offers in the market are false.

### What production needs

1. An agreement with BMET or OEP for a complete, structured feed of permissions. Today we hold 50 typed rows and the public lists.
2. A field test with at least 100 real papers and real workers, to measure errors.
3. An independent security review and a legal review of user reports.
4. A paid AI plan that does not train on users' papers.
5. A named operator who answers objections and keeps the rules up to date.

### Planned features, not built yet

- **Official API.** Every permission could be checked directly instead of from our 50 typed rows.
- **NID and face match for people who report,** with their consent and a legal basis. It should cut false reports and make repeat scams easier to trace. We would keep only the result of the match, not the photo.
- **Early risk warnings and safer suggestions** built from verified data. They would show signs of risk and never call a person a fraud.

### Who would run it and pay for it

It should stay free for workers. The plan is to reach them through training centres, district employment offices and migrant groups, with funding from a public or donor programme. Honest agencies could later pay to have their permissions easy to check, but could never pay to change a result. No partner has agreed to anything yet.

## Limitations we know about

- **"No warning" does not mean "safe".** The app cannot prove that a job, a visa or a person is real.
- We hold only 50 typed job rows from 21 permissions in 9 countries. Many true offers will show "not known".
- An offer is compared with a permission's pay only when both state US dollars on the same basis.
- Poor scans can still give wrong digits. That is why the worker checks the text.
- The rules know common wording. New wording can be missed.
- Government sites sometimes refuse or time out, more so from abroad. The app then says that it is using its dated copy.
- **On the live demo, the OEP job circular list does not open.** When we checked on 31 December 2026, the OEP site did not open for our host in Singapore, though it opened from Bangladesh. The RAIMS agency register, the ministry notice search and the news search did work from the live demo.
- We could not use BMET or BOESL pages live, because of errors in their security certificates.
- User reports are not verified. A person can make false ones, so each connection counts once and reports fade after two years.
- Voice and AI reading need internet and a free Google quota, which can run out.
- It has not been tested on a wide range of real phones or with a screen reader.
- There is no password recovery and no automatic complaint filing.

**What is simulated:** the DEMO-01 job, company, agency and permission, the three home page samples, the default cost figures, all demo account cases, and test files 01 to 09 and 11. The government lists, the news search and the 50 job rows are real.

**On the free demo server** the database starts fresh whenever the server restarts, so accounts made there will disappear. The first visit after a quiet period can take about a minute. The host is small, so reading a photo took 7 to 17 seconds in our test.

## Run it yourself

You need Python 3.12, Node.js 22.12 or newer, and Tesseract 5 for scans.

```sh
git clone https://github.com/Muktaditbf/ProbashKhata.git
cd ProbashKhata
python3 scripts/setup.py
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000 and http://127.0.0.1:8000/docs. No key is needed.

**Windows:** run `SETUP.cmd` once, then `START.cmd`.

**The public demo in one container:**

```sh
docker build -f backend/Dockerfile --target demo -t probashkhata-demo .
docker run --rm -p 7860:7860 -e PK_ORIGIN=https://demo.example probashkhata-demo
```

In production mode the server answers only to the address in `PK_ORIGIN`, so put it behind HTTPS at that address. `render.yaml` holds the settings for Render. For lasting data use Docker Compose with its own PostgreSQL. See [the deployment guide](docs/production.md).

| Setting | Needed? | Use |
|---|---|---|
| `GEMINI_API_KEY` | No | Turns on AI reading and the natural voice |
| `PK_ORIGIN` | In production | The public HTTPS address |
| `PK_DATABASE_URL` | In production | PostgreSQL address for the limited role |
| `PK_REPORT_KEY` | For user reports | A private random value of 32 characters or more |

### Tests

```sh
.venv/bin/python -m unittest discover -s backend/tests
npm --prefix frontend test
```

Browser checks need Playwright and a running server: `python frontend/tests/ui_check.py`, `python frontend/tests/accounts.py` and `python scripts/smoke.py`.

## Third-party work and AI disclosure

**What the team did.** Chose the problem and the users, set the scope and the rules on what the app may never claim, supplied test papers and scenarios, reviewed and chose between design versions, tested the app and directed every change.

**What AI tools did.** Much of the code in this repository was written by AI tools under the team's direction.

| Tool | Contribution |
|---|---|
| ChatGPT / OpenAI Codex | Research, planning, first version of the interface, artwork and API, accounts, database, payslips, loan schedule, tests |
| Claude Code (Anthropic) | Wider permission data, matching rules, live look-up, warnings, news, voice, AI reading, current design, accuracy tests, deployment, this README |
| Google Gemini, inside the app | Speech, reading what a scan missed, sorting news stories. Never the result |
| Demo video | The narrator is an AI voice (Google Gemini). Claude Code wrote the script and made the graphics and edit. The app scenes are recordings of the live app |

**Libraries.** FastAPI, Uvicorn, Pydantic, Pillow, pypdf, pypdfium2, psycopg, React, TypeScript, Vite, Lucide icons and Anek Bangla (SIL OFL 1.1). Tesseract 5 with [tessdata_best](https://github.com/tesseract-ocr/tessdata_best). Checks use Playwright, Prettier and Ruff. Exact versions are in the lock files.

**Services and data.** [OEP](https://www.oep.gov.bd/job-circulars), [RAIMS](https://raims.oep.gov.bd/agencies), [the expatriates' welfare ministry](https://probashi.gov.bd/pages/miscellaneous-infos), Bing News RSS and the newspapers' own pages. Each permission is linked on the `/docs` page. We have no affiliation with any of them.

No code from an older project was used. The full history is in `git log`.

## Where to find each judging point

| Criterion | See |
|---|---|
| Idea and innovation | [What makes it different](#what-makes-it-different) |
| Problem and solution | [The problem](#the-problem), [The idea](#the-idea) |
| Feasibility | [What production needs](#what-production-needs), [Who would run it](#who-would-run-it-and-pay-for-it) |
| Real-world impact | [Impact](#impact) |
| Function and reliability | [What we measured](#what-we-measured), [`test-files/`](test-files/README.md) |
| Code and architecture | [Tech stack](#tech-stack), [Hosting](#where-everything-is-hosted), [System architecture](#system-architecture) |
| Security | [Security and privacy](#security-and-privacy) |
| Disclosures | [AI disclosure](#third-party-work-and-ai-disclosure), [Limitations](#limitations-we-know-about) |

More detail: [feature by feature limits](features.md), [data notes](docs/destinations.md), [API contract](shared/openapi.json).
