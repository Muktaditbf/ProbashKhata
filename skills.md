# Reproducible playbook

## Check a change

- Verify Asia/Dhaka time and portal notices. From a worker branch run `python scripts/lanes.py check` before editing and again after staging. This checks paths and local time. It does not lock a process or replace team oversight.
- Activate the project venv, or run its Python directly. Run `python -m unittest discover -s backend/tests -v` at the repository root. Use `npm --prefix frontend test` and `npm --prefix frontend run build`. Frontend tests check fixture assumptions, not browser rendering.
- Run `python -m uvicorn backend.main:app --port 8000` in the venv. Check /docs and /openapi.json. POST /api/read with raw PNG, JPEG or PDF bytes, not multipart. Check the text before POST /api/check with offer and optional contract. POST /api/budget takes decimal fields as JSON. Compare the response to the sample values in PROJECT_CONTEXT.md. No external OCR service or live registration API.
- For UI regression, in a separate test environment run `python -m pip install playwright` and `python -m playwright install chromium`. With the server running use `python scripts/smoke.py`. Optional environment variables TEST_URL and CHROME_PATH select a different test server or browser. Test a real phone separately for Bengali microphone consent, cancellation, denied permissions and print layout.
- When the API schema changes, the integrator exports shared/openapi.json on main with `python -c "from backend.main import app; import json; print(json.dumps(app.openapi(),indent=2))"` and reviews it against shared sample responses. Check old clients and update the live guide.

## Merge and recover

Use a clean main. Read each worker's notes, `git log main..work/codex` and `git diff main...work/claude --stat`. Run each lane check in its own directory. Integrate the tested branch by name, one at a time, using `git merge --no-ff work/codex` then checks, then `git merge --no-ff work/claude` then checks. Inspect conflicts with both owners, never choose one side wholesale. Keep a known-good checkpoint with `git tag mvp-02` (change the number each time). Record `git rev-parse HEAD` and push only to the approved remote before cutoff. Once merged, fast-forward each clean worker branch to main before starting another round.

For read-only review, `git show COMMIT_ID`. To test an earlier point without altering current work, `git worktree add --detach ../ProbashKhata-review COMMIT_ID`. For an approved rollback during the round use `git revert COMMIT_ID` for a regular commit, or `git revert -m 1 MERGE_ID` after checking the main parent of a merge. Never rewrite history. After cutoff preserve the submission unchanged.

If extraction stripped the hidden .git folder, verify `git bundle list-heads history.bundle`. Recover the current round's own history in an empty sibling folder with `git clone -b main history.bundle ../HACKATHON-recovered`. Never import another project. Work only from the recovered current-round repository.
