# Defence notes

## What it does

Club members see upcoming events and sign up for an event or cancel their sign-up for an event. Organizers create and edit their events and see who is coming. The creation of an event can be done by uploading a poster and the fields for the event are filled in automatically from the poster. The admin could manage all organizers' events and remove members from an event.

## The three files I will open

1. `src/services/events.js`, because it enforces the rules: `signUpForEvent` (lines 43–83) refuses organizers and admins, cancelled or started events, a second sign-up and a full event; `updateEventService` (lines 164–168) lets only the owner or an admin change an event.
2. `src/data/events.js`, because it is the boundary to the database: all SQL is here, the service calls these functions, and the routes do not touch the database (the one exception is `/health`, which calls `pingDb` directly). Line 41 locks the event row with `FOR UPDATE`, so two sign-ups for the last place cannot both succeed (AC-14).
3. `src/services/google.js`, because it holds the Google sign-in steps: `generatePkcePair` makes a one-time secret and its hash, `getGoogleAuthUrl` sends the user to Google with the state and the hash, and `getGoogleUser` exchanges Google's code for the user's email, sending the secret to prove it is the same app.

## Decisions I can defend

- Stack: Node + Express, PostgreSQL and plain HTML/CSS/JS, as the course set. I did not use React or an ORM: the pages are small and plain SQL is easier to read and test. A much bigger UI would make me add a framework.
- Where the rules live: only in `src/services/`. Routes read the request and send the answer; `src/data/` only runs SQL. One exception: `/health` calls `pingDb` directly, because it has no rule to check.
- Authentication and authorization: sign-in with a password (bcrypt hash) or with Google (state + PKCE, on the server); the session is a cookie from express-session. `requireAuth` checks that you are signed in; the services check role and owner and answer 403. I rejected JWT: a session cookie is simpler for one server.
- The model, and why that one: `src/services/poster.js` sends the poster image to `gemini-3.8-flash` (line 63, can be changed with `GEMINI_MODEL`) and fills in the event form from the answer; only allowed image types are accepted (line 45), and without `GEMINI_API_KEY` it does not call the model and the organizer types the fields. I chose Flash because it reads images and is cheap and fast for one poster. If it made too many mistakes, I would set `GEMINI_MODEL` to a bigger model.
- What the MCP server exposes, and what it deliberately does not: three read-only tools (`list_upcoming_events`, `get_event`, `list_event_registrations`), run as the user behind the token, through the same services as the website. It has no tools that sign up, cancel or change events, so an agent cannot change data. The token is stored only as a SHA-256 hash.
- The database shape: four tables. `users` (email and google_id unique), `events` (organizer_id points to users), `registrations` (user + event, UNIQUE together, so a double sign-up is blocked even in the database), `mcp_tokens` (only the hash).

## How I know it works

- 114 tests pass (`npm test`); each AC in SPEC.md has a test that names it.
- Coverage: services 100% lines and branches, all of src 94.7%. It shows the code ran in a test, not that the test checks the right thing, and it says nothing about how the pages look.
- CI runs the tests with a real Postgres; Render deploys only after CI is green.
- By hand: DB down gives 503 on /health; broken JSON 400; a member cancelling an organizer's event 403; rollback in 25 s; Lighthouse accessibility 100; MCP tools tried with a token.


## What is wrong with it

1. No sign-in rate limit: passwords can be guessed without slowing down.
2. No limit on how many posters a user can upload; each upload is a paid model call.
3. Sessions are in memory: a restart or a second server signs everyone out.
4. When the DB is down, sign-in shows "Internal server error" instead of a clear message.
5. Render free tier sleeps: the first request can take up to a minute.

## The thing in this repository I did not write and cannot explain

How `withTransaction` in `src/data/db.js` works inside (BEGIN, COMMIT, ROLLBACK and releasing the client). I know what it is for, but I could not explain each line. I will read it with the tests before the defence.
