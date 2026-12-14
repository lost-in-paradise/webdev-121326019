# Instructions for the agent

Read this file at the start of every session. Keep it short and correct; update it when the project changes.

## Project
Club events. Members sign in, see the upcoming events and the details of an event, and sign up or withdraw. Organizers create, edit or cancel their events, read a poster with the model to fill in the form, and see who signed up. The admin manages any event and the users' roles.
See `SPEC.md` for goals, non-goals and acceptance criteria.

## Commands
- Start the database (after every Codespace restart): sudo service postgresql start
- Use the local database for tests: export DATABASE_URL=postgres://postgres:postgres@localhost:5432/club_events
- Install: npm install
- Migrate: npm run migrate
- Seed test data (local only, never against Neon): npm run seed
- Run: npm start
- Test: npm test
- Coverage: npm run coverage
- Project MCP server: npm run --silent mcp:club
- New MCP token: npm run mcp:token -- <email>
- Exercise 1 MCP server: npm run --silent mcp

## Conventions
- Three layers, and they do not skip each other: `routes/` → `services/` → `data/`. No SQL outside `src/data/`.
- Every schema change is a new numbered file in `migrations/`. Never edit one that has run.
- Business rules go in `src/services/`, and every rule gets a test that names it.
- Services throw `Error('message')`; the route turns the message into a status code and `{ error }`.

## Layers
Requests arrive two ways and both end in the same place:

- HTTP route handler (`src/routes/`) → service (`src/services/`) → data access (`src/data/`) → database
- MCP tool (`src/mcp/tools.js`) → **the same service** → data access → database

A route handler reads the request and turns a result into a status code. A service holds the
rules and knows nothing about HTTP or about MCP. Only the data layer writes SQL. An MCP tool
that talks to the database directly is a second, unguarded way into your data: never add one.

## The model feature
- The provider is named in exactly one file: `src/services/poster.js` (Gemini, model from `GEMINI_MODEL`, default `gemini-3.8-flash`).
- The key comes from `GEMINI_API_KEY` and is never committed or logged.
- Every call has a timeout (10 s) and a deterministic fallback, so the app still works when the provider is down or rate-limited.
- The model's output is checked before it is shown: fields must be strings and the start time a valid date, otherwise they stay empty.
- Tests never call the provider: they pass in a fake client.

## The MCP server
- Lives in `src/mcp/` (`server.js`, `tools.js`); it grew out of the Exercise 1 server in `mcp-server/`.
- It acts as one user through `MCP_TOKEN` (stored only as a SHA-256 hash in `mcp_tokens`) and never as the admin.
- Every tool calls a service function; none touches the data layer or the database directly.
- It enforces exactly the same authorization rules as the HTTP API.
- Adding a tool means adding a row to the table in `SPEC.md` too.

## Tests and coverage
- Every acceptance criterion in `SPEC.md` has an id like `AC-3`, and a test whose title contains that id.
- The coverage gate runs in CI: 100% of the service layer, 80% overall.
- A test is evidence. Changing a test so the code passes destroys the evidence.

## Always ask before
- deleting files or folders
- editing a migration that has already run
- installing or removing dependencies
- tagging or changing CI
- anything that touches secrets or `.env`
- changing an authentication or authorization rule
- adding, renaming or removing an MCP tool
- changing a coverage threshold
- sending user data to a third-party model

## Never
- run `git commit`, `git push`, `git diff`, `git status` or any other git command; the user commits manually, so when a step is done, stop and suggest a commit message
- read or print `.env`
- commit secrets, passwords, API keys or an OAuth client secret
- weaken or delete a test to make it pass
- lower a coverage threshold or switch off a CI job to make the build green
- add an MCP tool that reaches past the service layer
- log a prompt that contains somebody's personal data
- edit SPEC.md, AGENT_LOG.md or docs/UI.md; the user maintains them