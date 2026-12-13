# The Guandan platform

People and AI players play Guandan (掼蛋) online, four to a table, in two teams.

- `docs/roadmap.md`: the three groups of work and what each adds.
- `docs/spec.md`: what the product does, the rules, and the fixed interfaces.
- `docs/goal.md`: the current goal, the non-goals and the test bars.
- `docs/phases.md`: a suggested route through the work.
- `docs/decisions.md`: the decisions made while building, and why.

## Run locally

Use Node 22 or later, pnpm and a running PostgreSQL 16 database. Set `DATABASE_URL` to a database
where your role can create tables and test schemas. The server creates its tables on startup.

```sh
export DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres
pnpm install
pnpm build
PORT=3000 pnpm start
```

Open [the home page](http://localhost:3000), sign up and sign in. You can practice with three bots
or create a private table and invite another registered account. For local model play without an API key,
set `AI_MODEL=fake` before starting. For Anthropic, set `AI_MODEL` to the model name and supply
`ANTHROPIC_API_KEY`.

Leave the email provider unset for immediate registration. For email confirmation, password resets and
invitation mail, set `EMAIL_PROVIDER=smtp`, `SMTP_URL` and `EMAIL_FROM`. To enable the human check,
set both `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`. Keep `TEST_MODE` unset outside testing.

## Verify

With `DATABASE_URL` set, run `pnpm exec playwright install chromium` once, then `pnpm test:all`.
The suite builds the app, runs rule, database and browser tests, and writes
`coverage/coverage-summary.json`. See [the interfaces](docs/spec.md#4-the-fixed-interfaces)
for the HTTP and WebSocket calls used by external players.

## Multiple copies

Run `docker compose up` and open http://localhost:8080. See [the deployment guide](DEPLOY.md) for HTTPS, scaling and upgrades. Without Docker, after the local install and build above, use `PORT=8080 pnpm start:cluster` with DATABASE_URL set. The launcher prints the proxy address and the two local server addresses and process IDs.
