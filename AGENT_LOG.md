# Agent log

One entry per agent session, newest at the bottom. Be honest: what went wrong is the useful part.

<!-- Copy this block for each session:

## YYYY-MM-DD · <short title>
- Goal:
- Delegated:
- Checkpoints:
- Went wrong:
- Changed by hand:

-->

## 2026-11-02 · mcp server creation
- Goal: mcp server creation
- Delegated: to gemini nothing, I asked claude for clarifications and sugestions
- Checkpoints: -
- Went wrong: what didn't went wrong with gemini is the correct question here...
- Changed by hand: wrote the teachers.json

## 2026-11-26 · slice 1 creation
- Goal: slice 1 creation
- Delegated: creation of slice 1
- Checkpoints: -
- Went wrong: gemini connection, initial plan, tables creation
- Changed by hand: some clarifications in the spec and postgre

## 2026-11-27 · slice 2 creation
- Goal: slice 2 creation
- Delegated: plan, migration, sign-up logic, endpoint
- Checkpoints: plan review, each file reviewed, `npm test` after each step (16 passed), browser check, commit per step
- Went wrong: wrong order of checks, SQL in the service, free places as text, chat text written into the test file
- Changed by hand: added some clarifications in the SPEC.md, never-commit rule in AGENTS.md, cleaned the test file

## 2026-11-27 · slice 3 creation
- Goal: event details and withdrawing (AC-17 to AC-20)
- Delegated: plan, data functions, withdraw logic, endpoints, details page
- Checkpoints: plan review, each file reviewed, `npm test` after each step (20 passed), browser check, commit per step
- Went wrong: tests planned as a separate last step, AC-20 test missed the free places check, status shown only through the button
- Changed by hand: chose 409 "You are not signed up", moved tests into the same step as the code, asked for the status line on the details page

## 2026-11-27 · slice 4 creation
- Goal: creating events (AC-21 to AC-25)
- Delegated: plan, create event service, POST /api/events, create event page, Create event button
- Checkpoints: plan review, each file reviewed, `npm test` after each step (25 passed), browser check as organizer, admin and member, commit per step
- Went wrong: plan wanted a second `createEvent`, weak limit check, missing location and description checks, stub endpoints for Slice 6, route missing from the first step
- Changed by hand: decided admins can create events (AC-25 in SPEC.md, Non-goals updated), limited AC-24 to creating events in this slice

## 2026-11-27 · slice 5 creation
- Goal: editing and cancelling events (AC-26 to AC-30)
- Delegated: plan, update and cancel logic, endpoints, cancelled check on sign-up, edit form, buttons
- Checkpoints: plan review, each file reviewed, `npm test` after each step (31 passed), browser check, commit per step
- Went wrong: routes planned after the tests, no way for the page to know who may edit, edit form showed the UTC date, Gemini tried to edit SPEC.md
- Changed by hand: chose 400 for started and 409 for cancelled events, asked for `can_manage`, refused the SPEC.md edit, ran the tests myself after token limit

## 2026-11-27 · slice 6 creation
- Goal: organizer/admin sees an event's sign-up list and removes a member (AC-31 to 33, rest of AC-24).
- Delegated: plan, data/service/routes, tests, sign-ups page.
- Checkpoints: plan reviewed
- Went wrong: plan said organizer "and" admin (fixed to "or"); test file was missing `after(pool.end)`.
- Changed by hand: nothing.

## 2026-11-27 · slice 7 creation
- Goal: the admin lists all users and switches roles between member and organizer (AC-34 to 43).
- Delegated: plan, data/service/routes, tests, users page and Users link
- Checkpoints: plan reviewed; step 1 committed at 48 passing.
- Went wrong: tests planned a fixed user count and no check on other users (fixed before writing); an unrequested change to the role line in events.html (kept, harmless).
- Changed by hand: nothing.

## 2026-11-27 · slice 8 creation
- Goal: MCP server with the three tools from SPEC.md, reusing the service layer (AC-44 to 48).
- Delegated: plan, src/mcp/tools.js, src/mcp/server.js, mcp:club script, tests.
- Checkpoints: plan reviewed twice.
- Went wrong: dotenv log on stdout (fixed with DOTENV_CONFIG_QUIET); weak tests in the first plan (fixed before writing).
- Changed by hand: added MCP_USER_EMAIL to .env.

## 2026-11-27 · slice 9 creation
- Goal: read an event poster with Gemini vision and fill the event form, with timeout and fallback (AC-49 to 55).
- Delegated: plan, src/services/poster.js, the route, tests with a stub, the upload field on /event.
- Checkpoints: plan reviewed; step 1 committed at 60 passing; step 2 UI committed after a browser test.
- Went wrong: timeout stub ignored the abort signal, no size check in the browser, model fields not validated (all fixed before writing); gemini-2.5-flash returned 404 for new users, found with a manual API call.
- Changed by hand: added GEMINI_API_KEY and GEMINI_MODEL to .env.

## 2026-12-01 · slice 10 creation
- Goal: the MCP server acts through a hashed per-user token and never as the admin (AC-56 to 60); coverage command with an 80% gate.
- Delegated: plan, migration 003, tokens data and service, mcp:token script, server change, tests with child processes.
- Checkpoints: plan reviewed; test file rejected twice before writing; ran migration 003 myself; 65 passing, coverage 87%.
- Went wrong: wrong import, snake_case keys, missing-token test reading .env, server killed in tests so coverage was 13%; exit on stdin close first ignored pending requests (all fixed before approving).
- Changed by hand: coverage script in package.json, MCP_TOKEN in .env.

## 2026-12-01 · UI polish (steps 1–4)
- Goal: meet docs/UI.md — design tokens, dark mode, header, the four states on every screen, keyboard and focus, the poster feature states.
- Delegated: shared stylesheet, app.js (header, theme toggle, apiFetch), the four states, poster thinking/failure/suggestion badges (Gemini, several sessions).
- Checkpoints: each step planned, reviewed file by file, 65 tests passing, committed separately; checked in the browser at 380/768/1280 and in both themes.
- Went wrong: low-contrast Google button colour; header e-mail read from the wrong /api/me shape; theme toggle ignored the system dark setting; 401 message would be overwritten; dark theme mixed two colour families (switched to a soft slate palette).
- Changed by hand: chose the dark palette and the round icon toggle.

## 2026-12-02 · Exercise 4
- Goal: env var check at startup, `/health` and error handling, Dockerfile, coverage gate in CI, deploy to Render with Neon, Google sign-in, failure drills, READINESS.md.
- Delegated: `.env.example` and `config.js`, `/health` with 404 and error handler, Dockerfile, coverage scripts, Postgres in CI, tests for services and `google.js`, ids in `list_upcoming_events`.
- Went wrong: `app.js` threw before the env check; `/health` was behind `requireAuth`; quotes in `.env` broke Docker (`ENOTFOUND base`); CI had no database; a test expected 400 where the code returns 409; leftover test users in Neon; dead `try/catch` in `signUpForEvent` (removed).
- Changed by hand: `.env` values, Google OAuth client, Render settings, test data cleanup in Neon, READINESS.md, the screens table in SPEC.md.


## 2026-12-14 · PKCE for Google sign-in
- Goal: add PKCE (S256) to the Google sign-in so a stolen code cannot be used.
- Delegated: `generatePkcePair`, `code_challenge` in the auth URL, `code_verifier` in the token request, the verifier stored in and removed from the session, tests.
- Checkpoints: plan reviewed; services coverage still 100%; signed in with Google on the live site.
- Went wrong: nothing major.
- Changed by hand: the Auth line in SPEC.md, READINESS.md.

## 2026-12-14 · Slice 11: sign-up status in the events list
- Goal: a member sees "You are signed up" or "Full" in the list (AC-61, AC-62).
- Delegated: `is_signed_up` in `findUpcomingEvents`, the user id passed from the route, `events.html`, tests.
- Checkpoints: plan reviewed; first edit to `src/data/events.js` rejected, then checked that it was applied by the AC-61 test; 112 passing.
- Changed by hand: Slice 11 and AC-61/62 in SPEC.md.

## 2026-12-14 · Peer review pass A (webdev-121326025)
- Goal: a skeptical, read-only review of my partner's code at 492ee67.
- Delegated: reading the code and listing findings; I answered No to every command.
- Result: 8 findings (A1–A8); 6 confirmed by hand, 1 false positive, 1 unclear.

## 2026-12-14 · Peer review pass B (webdev-121326025)
- Goal: a second, independent pass with a different prompt.
- Went wrong: the first answer was stopped by Gemini's safety filter ("Response stopped due to safety reasons"); I reworded the request as a code review without exploit steps.
- Result: 7 findings, 2 withdrawn by B itself; 5 confirmed by hand.
- Changed by hand: every verdict and piece of evidence in REVIEW.md, the triage table, DEFENSE.md.


## 2026-12-14 · Own gaps R100 and R101
- Goal: reject passwords over 72 bytes (AC-63) and e-mails that are not addresses (AC-64) on sign-up.
- Delegated: one failing test per gap, then the check in `registerUser` and the message in `KNOWN_ERRORS`.
- Checkpoints: each test failed with 201 !== 400 and was committed alone (CI red); after each fix all tests passed (114 in the end), services coverage 100%, CI green; both checked on the live site (400).
- Went wrong: the Gemini CLI turned "a@b" into a file reference (`a @checks/lib.mjs`); rejected the file and asked again without the at sign. Render Auto-Deploy was Off, so nothing had deployed since Exercise 4; set it back to "After CI Checks Pass".
- Changed by hand: AC-63 and AC-64 in SPEC.md, the Replies section in REVIEW.md, the Render setting.