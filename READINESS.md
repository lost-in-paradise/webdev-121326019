# Readiness

## 1. Live URL and how to verify it
- Live at https://webdev-121326019.onrender.com over HTTPS.
  How I checked: opened it and signed in as `organizer@club.test`.
- `/health` reports the app and database as working.
  How I checked: `curl -s …/health` returned `{"status":"ok","db":"ok"}`.
- Data lives in Neon, not in the container.
  How I checked: created an event, ran Manual Deploy, the event was still there.
- Render deploys only commits that passed CI.
  How I checked: Auto-Deploy is "After CI Checks Pass"; the coverage gate went red once and green again.

## 2. Environment variables
- Required: `DATABASE_URL`, `SESSION_SECRET`. Optional: `PORT`, `NODE_ENV`, `PUBLIC_BASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `MCP_TOKEN`. All are in `.env.example`.
  How I checked: `SESSION_SECRET= npm start` stops with "missing SESSION_SECRET: see .env.example".
- Real values are only in Render and my git-ignored `.env`, without quotes.
  How I checked: with quotes the container failed (`ENOTFOUND base`); without them it reached Neon.
- No secret is committed.
  How I checked: grep of the git history for `.env` and key patterns found nothing.

## 3. What happens when things fail

| What fails | What the user sees | What the app does |
| --- | --- | --- |
| Database unreachable | Signing in shows "Internal server error" | `/health` answers 503 `{"status":"error","db":"down"}`; details in the log |
| Bad deploy | The new heading until rollback | Rollback in Render took 25 s; change reverted in git |
| Broken JSON to `POST /api/events` | "Invalid JSON in request body" (400) | Error handler answers 400; stack trace only in the log |
| Valid body, not signed in | "Unauthorized" (401), or redirect to `/login` with `Accept: */*` | `requireAuth` stops the request |
| Unknown address | "Page not found" | 404 handler |

How I checked: ran each case on 2026-12-02 (wrong `DATABASE_URL` in Docker, Render rollback, `curl`).

## 4. Four states of one screen
- `/event-signups` shows loading, content, empty and error.
  How I checked: Slow 4G for loading, a new event for empty, a member sign-up for content, a blocked request for error. Screenshots in `docs/ui/`.

## 5. Request waterfall
- `/events`: 6 requests, 8.8 kB, DOMContentLoaded 164 ms, Load 170 ms, Finish 321 ms.
  How I checked: DevTools Network, cache disabled, warm instance.
- Rendered in the browser: HTML, then CSS and JS, then `/api/me` twice, then `/api/events`.
  How I checked: the Waterfall column.

## 6. Security basics checked
- A member cannot cancel an organizer's event.
  How I checked: `fetch('/api/events/N/cancel', {method:'POST'})` as a member returned 403.
- API routes need a session.
  How I checked: `curl` without a session returned 401; AC-1 and AC-43 tests.
- Errors never show a stack trace to the user.
  How I checked: broken JSON and a too-large body return one sentence.
- Passwords are bcrypt hashes; the role is read on every request.
  How I checked: AC-10, AC-36, AC-41 tests.
- Every service rule has a test.
  How I checked: `npm run coverage`: services 100% lines and branches, locally and in CI.
- The seed accounts on the live site no longer use the default password from the seed script.
  How I checked: the old password is refused on the live site; the new one works.
- Google sign-in uses state and PKCE (S256).
  How I checked: PKCE tests pass; signed in with Google on the live site.
- Sign-up rejects passwords over 72 bytes and e-mails that are not addresses (R100, R101).
  How I checked: on the live site both requests return 400 and no user is created.

## 7. Known gaps, ranked by risk
1. No limit on sign-in attempts.
   How I checked: no rate limiting in `src/routes/auth.js`.
2. Sessions are kept in memory: every deploy signs everyone out.
   How I checked: `session()` in `src/app.js` has no `store`.
3. The free Render instance sleeps after 15 minutes; the first visit is slow.
   How I checked: the first request after a break took much longer than the next.
4. No limit on how many posters a user can upload; each upload is a paid model call, so many uploads could use up the Gemini credits.
   How I checked: `grep` in the poster route and service finds only the 4 MB size limit, nothing that counts uploads.
5. When the database is down, users see "Internal server error".
   How I checked: the database drill in section 3.


## 8. Model feature
- Gemini 3.8 Flash reads a poster and fills in title, start time and location; only the image is sent.
  How I checked: uploaded a poster on the live site and the form was filled in.
- Every failure shows "Could not read the poster. Please type the details" and saves nothing.
  How I checked: AC-50 to AC-53 tests (no key, timeout, 429, invalid JSON).
- Data that leaves the app: only the uploaded poster image and a fixed prompt go to Google. No user data leaves the app: no e-mails, names, passwords or session ids.
  How I checked: `readPosterService` builds the request body from the image and the prompt only.
- Cost of one poster call: about $0.002 (≈ 1,500 input tokens, ≈ 300 output tokens), at $0.75 per 1M input and $3.75 per 1M output tokens, Gemini API pricing page, checked 2026-12-02. The rates double on 2027-01-01.
  How I checked: 1,500 × $0.75/1M + 300 × $3.75/1M ≈ $0.0023.

## 9. MCP
- `npm run mcp:club` exposes three tools that call the same services as the API.
  How I checked: sent `tools/list` and called all three tools with an organizer's token.
- It keeps the user's permissions and refuses the admin.
  How I checked: `list_event_registrations` for another user's event returned "You do not have permission"; `mcp:token` refused the admin; a wrong token stopped the server.
- `list_upcoming_events` returns event ids for the other tools.
  How I checked: the list had no ids at first; fixed, now each line starts with `Id: N`.

## Checked

- [x] `/health` on the live site returns `{"status":"ok","db":"ok"}`.
- [x] Data survives a redeploy: created "Persistence test 2026-12-02" on the live site, ran Manual Deploy → Deploy latest commit, the event was still there after "Your service is live" (data is in Neon, not in the container).
- [x] CI gates the deploy: Auto-Deploy is "After CI Checks Pass"; a commit with a failing test got a red CI and no new deploy in Render.
- [x] Required env vars are checked at startup: `SESSION_SECRET= npm start` stops with "missing SESSION_SECRET: see .env.example".
- [x] The sign-up list screen shows all four states: loading (Slow 4G), content, empty, and error; screenshots in `docs/ui/`.
- [x] Waterfall (live `/events`, signed in, cache disabled, no throttling, warm instance): 6 requests, 8.8 kB transferred (26.2 kB resources), DOMContentLoaded 164 ms, Load 170 ms, Finish 321 ms. Order: the HTML, then `style.css` and `app.js` in parallel, then `/api/me` twice (header and page script), and `/api/events` only after `/api/me` has finished, so the API calls run in sequence.

## Failure drills

| What fails | What the user sees | What the app does |
| --- | --- | --- |
| Database unreachable (container with a wrong `DATABASE_URL`) | The login page loads; signing in shows "Internal server error" | `/health` answers 503 `{"status":"error","db":"down"}`; the error and stack trace go to the terminal log |
| Bad deploy (visible change "Upcoming Events v2") | The changed heading, until the rollback | Rollback in Render Events brought back the previous version in 25 s; Auto-Deploy was checked and set back to "After CI Checks Pass"; the change was reverted in git |
| Broken JSON to `POST /api/events` on the live site | One sentence: "Invalid JSON in request body" (400) | `express.json` rejects the body; the central error handler answers 400 and logs the stack trace only on the server |
| Valid body `{}`, not signed in, `Accept: application/json` | "Unauthorized" (401) | `requireAuth` stops the request before the service runs |
| Same request without `Accept: application/json` (`*/*`) | A redirect to `/login` (302) | `requireAuth` treats it as a browser request; no 500 or stack trace |
| Sign-up list API unreachable (request blocked in DevTools) | Message in place of the list; the header and page still work | The fetch fails, the page shows the error state instead of a blank screen |
| A member tries to cancel an organizer's event (`POST /api/events/:id/cancel` from the browser console) | "You do not have permission" (403); the event is not cancelled | The service checks the caller's role and ownership on every request |