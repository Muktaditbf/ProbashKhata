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

## Production application branch

Run the React build and FastAPI server together from this worktree. The default local data file is `~/.probashkhata/data.sqlite3`. To use a different location, set `PK_SQLITE` before startup. Use synthetic records only. For PostgreSQL, container instructions and release checks see [deployment](docs/production.md).

Under **My cases**, register a disposable username, save the sample with a name, reload and reopen it. Open Budget and enter 240000 borrowed and one schedule row `24 10000 500 50`. With the contract income the example takes 33 months. Use My records to preview a labeled payslip and review the comparison before printing. Saving is manual. Delete the test account after use.

The contest plans and sprint board describe the earlier prototype. On this branch the current API contract is [shared/openapi.json](shared/openapi.json). The production branch includes the frontend from work/claude through 540ec8b and backend from work/codex through a5649bd. The original worktrees remain independent.

## Scope, data and attribution

**Working pilot.** Optional accounts and persisted case snapshots. Text extraction, narrow clause explanations, a reference row check and a salary scenario run locally. The 2026-12-31 [RAIMS snapshot](https://raims.oep.gov.bd/agencies) includes 2,862 agency entries. Seven job rows come from two Ministry permissions linked in /docs. See [feature coverage](features.md). The sample, rate, budget and all DEMO-01 records are fictional. Reference sources and dates are in memory.md and /docs. No live government or financial connection. Only the synthetic template has an explicit comparable monthly basic rate. A real source amount is shown as a reference without granting personal job clearance. Scope and gaps for all 15 goals are in features.md. Refresh clears unsaved work. Voice depends on device, permissions and language support.

**Contributions.** The team supplied the objective, examples, constraints and feature priorities. ChatGPT/Codex helped research, draft the plan and prompts, and wrote this baseline's frontend, original vector artwork, API, documentation and tests. The Claude UI branch added evidence selection, voice improvements and amount corrections. Codex integrated accounts, the database, payslips and loan schedules. No old code repository imported.

**Dependencies.** Python, FastAPI, Uvicorn and Pydantic for HTTP and validation. Pillow, pypdf and pypdfium2 for uploads, Tesseract 5 and [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) for OCR. React, React DOM, TypeScript and Vite for the UI. Lucide icons, Fontsource Inter and Noto Sans Bengali. OS-provided Apple fonts where available. Browser speech and print APIs. Versions in backend/requirements.lock and frontend/package-lock.json. QA uses unittest, Playwright, Chromium, Prettier and Ruff. Source links in memory.md. No external paid model API.

Before any public service use, review parser isolation, rate-limit uploads, enforce body limits at the proxy and review deployment privacy. Never log raw uploads. No remote publication or competition submission is included in this package.
