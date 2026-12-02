# Readiness

Live: https://webdev-121326019.onrender.com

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