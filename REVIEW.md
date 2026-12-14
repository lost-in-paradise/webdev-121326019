# Peer review

Reviewed: https://github.com/IliyanaGM/webdev-121326025
Commit: 492ee67
Run locally in Docker (their Dockerfile) with a local Postgres. Two test accounts (Alice, Bob) and one test event created on the local copy only.

## Findings

| ID | Finding | Source | Severity | Verdict | Evidence |
|---|---|---|---|---|---|
| R1 | MCP tool `list_files` runs without a token | A + B | Low | Confirmed | `docker exec -i -e MCP_TOKEN= peer-app node mcp-server/server.js` with a `list_files` call returns the file list of mcp-server/. Leftover from Ex. 1. |
| R2 | MCP tool `find_lecture` runs without a token | B | Low | Confirmed | Same command with `find_lecture`, number 1, returns "Lecture 1: ...". Public data only. |
| R3 | Cancel sign-up: 403 vs 404 shows which ids exist | B | Low | Confirmed | As Bob: `DELETE /api/sign-ups/1` (Alice's) gives 403, `/api/sign-ups/999999` gives 404. Alice's sign-up stays in the DB. |
| R4 | No limit on calls to the description model | A | Medium | Confirmed | `src/routes/eventRoutes.js:69` has only requireAuth; `grep -rniE "ratelimit\|limiter" src/` finds nothing. |
| R5 | No length check on input sent to the model | B | Low | Confirmed | `src/services/eventService.js:258–259` passes title, place, notes straight on. Only Express's 100 kB limit applies. |
| R6 | Buttons smaller than 44px | B | Low | Confirmed | DevTools → Computed on the events page button: height 36px. |
| R7 | No sign-in rate limit | A | Medium | Confirmed | 15 wrong sign-ins to `/api/auth/login`: all 401, no 429. |
| R8 | Sign-in time shows which emails exist | A | Low | Confirmed | Wrong password: existing email about 0.08 s, unknown email about 0.0025 s (3 tries each). |
| R9 | No security headers | A | Medium | Confirmed | `curl -si -X POST localhost:3000/api/auth/login ...`: no X-Frame-Options or Content-Security-Policy. |
| R10 | MCP server logs raw messages | A | – | False positive | With `2>/dev/null` the `got:` line disappears: logs go to stderr, correct for stdio MCP. Token comes from env, not messages. |
| R11 | No max password length | A | Low | Confirmed | Register with a 200-char password gives 201; bcrypt uses only 72 bytes. |
| R12 | Demo users with a known password are seeded | A | Medium | Unclear | Local: NODE_ENV=production (Dockerfile line 2) seeds no users; development seeds 2 demo users. Live site not checked; asked the author. |
| R13 | Member can open /events/new | B | – | False positive | As a member, `POST /api/events` gives 403 NotClubOrganizer; the page is only an empty form. |
| R14 | Past events readable by id | B | – | False positive | SPEC.md line 50: `get_event` is for any signed-in member, no date limit. |
| R15 | docs/UI.md checklist not filled in | Own review | Low | Confirmed | `grep -n "\[x\]" docs/UI.md` finds nothing; all 17 items are `[ ]`. |

## Precision

- Pass A: 6 of 8 findings real (R10 false positive, R12 unclear).
- Pass B: 5 of 7 findings real (R13 and R14 false positives, which B withdrew itself).
- Overlap: only R1 was found by both; R5 is close to R4.

## Checked by hand

### MCP server
- No SQL in `mcp-server/` (`grep -rnE "SELECT|INSERT|UPDATE|DELETE" mcp-server/` is empty); project tools go through the services with the user from `MCP_TOKEN`.
- Two leftover tools answer without a token (R1, R2).
- Wrong token: `list_event_sign_ups` answers "Not signed in". Member Alice's token (made with `npm run mcp:token` on the local copy): "Only an organizer of this club can do that". A tool cannot reach other people's data.

### Authorization (two accounts)
- Bob cannot cancel Alice's sign-up: 403, row stays (R3).
- A member cannot create an event: 403 (R13).
- A member cannot edit an event: `PUT /api/events/5` as Alice gives 403 NotClubOrganizer.

### Model feature
- Organizer only; sends title, date, place, notes; no member data.
- With `GEMINI_API_KEY` empty: 200 and "No suggestion right now, please write the description yourself"; log says only "Model call failed". Suggestion: log the reason.
- No call limit (R4), no input length check (R5).
- `src/services/describe.js:25`: key sent in the `x-goog-api-key` header, not the URL; 10 s timeout; empty or non-text answer gives the fallback. My text was not in `docker logs`.

### UI (docs/UI.md)
No item is ticked, so I checked 3:
- Touch targets 44px: fails, 36px (R6).
- `<title>` and `lang`: passes on all 5 pages.
- Focus visible: passes, `public/css/base.css:97–104`.

### Own review
- Layers: no SQL outside `src/data/`.
- 404: readable JSON message. Broken JSON: 400 "The request could not be read."
- Cookie: `HttpOnly; SameSite=Lax`, Secure in production.
- `git log -p -S "password"` / `"API_KEY"`: only fake test passwords in tests, no real key.
- `npm audit --omit=dev`: 0 vulnerabilities.
- Tests: 13 files in test/ (incl. seed.test.js, secureCookies.test.js, mcpToken.test.js); `npm test` also runs mcp-server/check.mjs. Not run here (needs their test DB). No test covers R1/R2 (tools without token) or R7 (rate limit).
- Traced cancel: `events.html:147` → `DELETE /api/sign-ups/:id` → service `cancelSignUp` (owner check) → `src/data/`. No layer skipped.
- No `innerHTML`, `child_process` or `exec(` in src/ or public/: user input does not reach HTML or a shell.
- Dependencies: 5 (bcryptjs, connect-pg-simple, express, express-session, pg), all used.
- Found only by hand: R15 (UI checklist empty); no agent found it.

## Replies to the review of my project

The review of my project has not arrived yet. Meanwhile I reviewed my own project with the same checks I used on my partner's and found two gaps:

| ID | Finding | Source | Severity | Status |
|---|---|---|---|---|
| R100 | No max password length on sign-up; bcrypt uses only the first 72 bytes (`src/services/auth.js`) | Own review | Low | Fixed: test c49045a (CI red), fix 577f6a1 (CI green). Live: 73-byte password gives 400 "Password must be at most 72 characters". |
| R101 | No e-mail format check on sign-up; "abc" was accepted (`src/services/auth.js`) | Own review | Low | Fixed: test 2f819d0 (CI red), fix fb3275d (CI green). Live: "abc" gives 400 "Enter a valid e-mail address". |