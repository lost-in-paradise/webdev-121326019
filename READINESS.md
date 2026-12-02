## Checked
- [x] `/health` on the live site returns `{"status":"ok","db":"ok"}`.
- [x] Data survives a redeploy: created "Persistence test 2026-12-02" on the live site, ran Manual Deploy → Deploy latest commit, the event was still there after "Your service is live" (data is in Neon, not in the container).
- [x] CI gates the deploy: Auto-Deploy is "After CI Checks Pass"; a commit with a failing test got a red CI and no new deploy in Render.
- [x] Required env vars are checked at startup: `SESSION_SECRET= npm start` stops with "missing SESSION_SECRET: see .env.example".
