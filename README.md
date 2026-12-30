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

## GitHub-এ নতুন প্রাইভেট রিপো

গিটহাব সিএলআই থাকা অবস্থায় নিজের মেশিনে রাউন্ডের মধ্যে চালাও। কোনো গোপন কী চ্যাটে দেবে না। প্রথম কমান্ডে অ্যাকাউন্ট মিলিয়ে নাও। লগইন না থাকলে `gh auth login` ও প্রয়োজন হলে `gh auth setup-git` চালাও।

```powershell
gh auth status
python scripts/private_repo.py
git log --graph --oneline --all
```

The helper creates a new **private** HACKATHON under the signed-in account, checks visibility, pushes main including merged history, and compares the remote SHA. It refuses an existing remote or a dirty tree. If GitHub already contains this name, stop and resolve the collision. Never overwrite a different project. The helper does not publish the repository. The leader must make the entry public before submission. See docs/submission.md.

## একই সময়ে দুই সিএলআই

প্রথমে প্রধান ফোল্ডারে একবার `python scripts/lanes.py init` চালাও। এটি `.worktrees`-এর ভেতরে দুই আলাদা শাখার কপি বানায়। এগুলো বর্তমান প্রকল্পের একই ইতিহাসের অংশ। প্রধান ফোল্ডার রেখে কাজ করবে। হুবহু একই নির্দেশ দুই সিএলআইতে দেওয়া যায়।

**প্রথম PowerShell উইন্ডো** (HACKATHON থেকে)

```powershell
Set-Location .worktrees/codex
../../.venv/Scripts/python.exe -m unittest discover -s backend/tests
codex
```

**দ্বিতীয় PowerShell উইন্ডো** (HACKATHON থেকে)

```powershell
Set-Location .worktrees/claude
npm --prefix frontend ci
claude
```

**দুটোর জন্য একই প্রম্পট**

> Read prompt.md and your CLI entry file in full. Verify your branch with python scripts/lanes.py check. Start the next unfinished P0 task for your lane. Run the loop through tests, review, scoped commit and handoff. Preserve the integrated MVP. Do not edit the other lane or publish anything.

Run the main backend on port 8000 for the UI worker. Run `npm --prefix frontend run dev` in the UI tree. It proxies to that API. For isolated API work, use the root venv from the API tree on port 8001. A separate checkout needs OCR data for Bengali. Use `python scripts/setup.py` in that checkout for a standalone environment, or copy the local ignored .tessdata folder. Use `skills.md` for integration, regression and recovery. On startup check the deadline and verify actual service availability. No Codex or Claude subscription is required to run the app.

## Scope, data and attribution

**Working pilot.** No login or user roles. No permanent storage. Text extraction, narrow clause explanations, a reference row check and a salary scenario run locally. Two job rows and one licence are dated snapshots. The sample, rate, budget and all DEMO-01 records are fictional. Reference sources and dates are in memory.md and /docs. No live government or financial connection. Only the synthetic template has an explicit comparable monthly basic rate. A real source amount is shown as a reference without granting personal job clearance. Scope and gaps for all 15 goals are in features.md. Refresh clears a case. Voice depends on device, permissions and language support.

**Contributions.** The team supplied the objective, examples, constraints and feature priorities. ChatGPT/Codex helped research, draft the plan and prompts, and wrote this baseline's frontend, original vector artwork, API, documentation and tests. Claude Code has not run for this snapshot. The work/claude branch names the future UI owner. Record actual subsequent team work and AI usage here and on /docs. No old code repository imported.

**Dependencies.** Python, FastAPI, Uvicorn and Pydantic for HTTP and validation. Pillow, pypdf and pypdfium2 for uploads, Tesseract 5 and [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) for OCR. React, React DOM, TypeScript and Vite for the UI. Lucide icons, Fontsource Inter and Noto Sans Bengali. OS-provided Apple fonts where available. Browser speech and print APIs. Versions in backend/requirements.lock and frontend/package-lock.json. QA uses unittest, Playwright, Chromium, Prettier and Ruff. Source links in memory.md. No external paid model API.

Before any public service use, isolate untrusted PDF parsing, rate-limit uploads, enforce body limits at the proxy and review deployment privacy. Never log raw uploads. No remote publication or competition submission is included in this package.
