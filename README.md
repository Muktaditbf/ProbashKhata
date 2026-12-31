# প্রবাসখাতা · ProbashKhata

বাংলাদেশের বিদেশগামী কর্মীর চাকরির শর্ত মিলিয়ে দেখা, পাঠানোর আগে টাকা যাচাই এবং খরচের হিসাব। SEU CS Spark ’26 • Domain B • SDG 10.7.

## উইন্ডোজে প্রথমবার চালানো

১. পুরো ZIP একবার Extract All করো। ভেতরের `HACKATHON` ফোল্ডারেই কাজ করবে। গিট ইতিহাস আগে থেকেই আছে। নতুন করে `git init` করার দরকার নেই। `git log --oneline` দিয়ে যাচাই করো। Git for Windows, Python 3.12 এবং Node.js 22.12+ (npm সহ) PATH-এ লাগবে। ছবি বা স্ক্যানের জন্য [Tesseract 5](https://tesseract-ocr.github.io/tessdoc/Installation.html) ইনস্টল করো। সেটি না থাকলেও লেখা ও লেখাসহ পিডিএফ চলবে।

২. ফোল্ডারের `SETUP.cmd` চালাও। স্থানীয় `.venv` ও `frontend/node_modules`-এ নির্ভরতা বসবে। ইন্টারনেট লাগবে। ভবিষ্যতে শুধু `START.cmd`। ব্রাউজারে [অ্যাপ](http://127.0.0.1:8000) ও [ডকস](http://127.0.0.1:8000/docs) খোলো। সার্ভার বন্ধ করতে Ctrl+C। লাইভ ডেপ্লয়মেন্ট আলাদা।

৩. ‘নমুনা দিয়ে দেখুন’ থেকে USD 345 বনাম USD 300 মিলাও। খরচের স্ক্রিনে অফার ও চুক্তি বেছে দেখো। `shared/offer.png` দিয়ে আসল ওসিআর পরীক্ষা করো। ছবি পড়ার পর লেখা নিশ্চিত করবে। নিজের পাসপোর্ট বা ফোন নম্বর দিও না।

Linux/macOS with the same tools (Python 3.12 recommended):

```sh
python3 scripts/setup.py
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

## Accounts and saved cases

Run the React build and FastAPI server together from this worktree. The default local data file is `~/.probashkhata/data.sqlite3`. To use a different location, set `PK_SQLITE` before startup. Use synthetic records only. For PostgreSQL, container instructions and release checks see [deployment](docs/production.md).

Under **Saved**, register a disposable username, save the sample with a name, reload and reopen it. Open Cost, then Loan repayments, and enter 240000 borrowed, 10550 a month and 24 instalments. With the contract income the example takes 33 months. Use Records to preview a labeled payslip and review the comparison before printing. Saving is manual. Delete the test account after use.

The current API contract is [shared/openapi.json](shared/openapi.json).

## Scope, data and attribution

**Working pilot.** Optional accounts and persisted case snapshots. Text extraction, narrow clause explanations, a reference row check and a salary scenario run locally. The 2026-12-31 [RAIMS snapshot](https://raims.oep.gov.bd/agencies) includes 2,862 agency entries. 50 job rows come from 21 Ministry permissions across 9 countries, all linked in /docs. See [feature coverage](features.md). The sample, rate, budget and all DEMO-01 records are fictional. Reference sources and dates are in memory.md and /docs. Public government lists and news are read live. There is no login or data exchange with a government or bank. Pay is compared only where a letter states monthly USD pay on the same basis as the offer. A real source amount is shown as a reference without granting personal job clearance. Scope and gaps for all 15 goals are in features.md. Refresh clears unsaved work. Voice depends on device, permissions and language support.

**Contributions.** The team supplied the objective, examples, constraints and feature priorities. ChatGPT/Codex helped research, draft the plan and prompts, and wrote this baseline's frontend, original vector artwork, API, documentation and tests. The Claude UI branch added evidence selection, voice improvements and amount corrections. Codex integrated accounts, the database, payslips and loan schedules. Claude Code typed and checked the wider permission data, generalised the matching, added the simple loan form, database connection pooling, the backup script and the deployment rehearsal, and redesigned the interface after the team reviewed clickable versions, ending in the current tabbed glass layout. No old code repository imported.

**Voice.** With `GEMINI_API_KEY` set on the server, dictation (`gemini-3.5-flash-lite`) and read-aloud (`gemini-3.8-flash-lite-tts`) go through Google Gemini. The app asks first. On the free tier Google may use what is sent to improve its products, so use synthetic data only. Without the key the browser's own speech is used. Matching and calculations never use a generative model.

**AI reading.** When the paper leaves out the country, company, job, pay or licence, the worker can choose to have Google Gemini read it (`gemini-3.5-flash` with `gemini-3.1-flash-lite` as a second reading, and fallbacks). The screen says first that the photo or text goes to Google. A photo is redrawn in the browser, which drops its hidden location data. Phone, passport and identity numbers are removed from text. A value is dropped unless the quoted words support it. The worker confirms every value, and unless both readings agree the pay box stays empty. Confirmed facts then go through the same written rules.

**Reading scans.** Pages are read from the picture when a PDF has no text, or when its hidden text is unreadable, as with office scanners and old Bangla fonts. Shadows are evened out first. On eight invented photos the wrong letters fell from about 20% to under 2%. Digits in poor scans can still be wrong, so the text is always shown for review.

**Government notices.** A ministry letter that offers no job is not treated as an offer. A few neighbouring words of its title are searched on probashi.gov.bd. The app says whether the uploaded file is identical to the ministry's copy, or only the title is the same.

**Warning signs and reports.** Written rules find signs such as cash today, no receipt or a guaranteed visa. Users can report a broker's mobile number or an agency licence. Numbers and visitors are stored only as keyed codes. Each connection counts once, three give the strong warning, and reports fade after two years. They are shown as unproven user reports. The app shows signs of fraud and never calls anyone a fraud.

**News.** The company or agency name alone is searched on Bing News. A story appears only after its page, from a fixed list of newsrooms, was opened and the name was found in it. Gemini may sort stories into case, licence action, cleared or other. It cannot add one.

**Dependencies.** Python, FastAPI, Uvicorn and Pydantic for HTTP and validation. Pillow, pypdf and pypdfium2 for uploads, Tesseract 5 and [tessdata_best](https://github.com/tesseract-ocr/tessdata_best) for OCR. React, React DOM, TypeScript and Vite for the UI. Lucide icons and Fontsource Anek Bangla (SIL OFL 1.1). Browser speech and print APIs. Versions in backend/requirements.lock and frontend/package-lock.json. QA uses unittest, Playwright, Chromium, Prettier and Ruff. Source links in memory.md. No external paid model API.

Before any public service use, review parser isolation, rate-limit uploads, enforce body limits at the proxy and review deployment privacy. Never log raw uploads. No remote publication or competition submission is included in this package.
