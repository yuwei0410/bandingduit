# BandingDuit

Demo Malaysian comparison site for credit cards, savings accounts and investments. Design: `docs/superpowers/specs/`. Plans: `docs/superpowers/plans/`.
The owner relies on tests rather than reading code. Explain changes, choices and risks in plain language.

# Commands
- Lint, types: `npm run lint`, `npm run typecheck`
- Web tests (no setup needed): `npm test -w @bandingduit/web`
- API tests: `npm test -w @bandingduit/api`. They need Postgres and `TEST_DATABASE_URL`, and wipe that database.
- AI service (Python, needs uv): `npm run check:ai`
- One test file: `npm test -w @bandingduit/web -- test/filter.test.ts`
- Whole site: `docker compose up --build`, then `npm run e2e` and `npm run lighthouse`
- A Stop hook runs lint, types, web tests and, if uv is installed, the AI service's checks. API, browser and Lighthouse checks run in CI:
  if you could not run them locally, say so.

# Product rules
- Free services only. If something asks for payment or a card, stop and ask.
- Products are real. Never publish a figure without a source and a date (`seed-products.ts`, `docs/figures/`).
- Never guess a figure: leave it empty, and the site says `Check with provider`.
- The old made-up cards stay hidden: never make one visible again. Only the admin, including its demo, lists them.
- Names are plain text: no logos, no links that earn money, nothing that suggests we work with or recommend a company.
- The demo notice in `DemoNotice.tsx` stays on every page, word for word.
- Lighthouse performance and accessibility stay at 90 or more.

# Easy to get wrong
- ESLint enforces the database, cookie and Gemini rules below (`eslint.config.mjs`, tried by
  `eslint.config.test.mjs`). Never switch them off to get a build through.
- Only `apps/api` touches the database.
- API failures must answer 503, never 200: the website caches 200 answers for 5 minutes.
- `apps/web/src/lib/api.ts` must throw on failure, never return partial or empty data. That keeps the
  last good page online while the API is down.
- `/health` must not touch the database, or hosting checks would keep it awake.
- The website build fetches from the API, so `API_URL` must point to a running one.
- Each category (its details, how they are read and shown, its filters) is described in `packages/catalogue`.
- Rates are stored in basis points (100 = 1%), money in sen (100 = RM 1).
- `seed-data.ts` holds the guides; real products are in `seed-products.ts`. The made-up cards are only in
  the database, as hidden products, and in `apps/api/test/made-up.ts`.
- The seed only adds missing rows. Editing either file does not change rows that already exist.
- After changing `schema.ts`, run `npm run db:generate -w @bandingduit/api` and commit the new SQL.
  Never edit a migration that is already on `main`: it runs by itself when the API starts.
- Render redeploys the API from `main` once checks pass, so merging can change the live site.
- Permission checks for admin live in `apps/api` (`requireOwner`, `requireReader`). Disabled buttons on
  the website are only a courtesy.
- The website may repeat a question to the API, but must send a change only once (`adminChange`).
- Only `/admin` and `/api/auth` may read cookies: a public page that does is no longer prebuilt.
- Only `apps/ai` calls Gemini, and questions pass through `redact` first. Its Google project has no
  billing, so it cannot cost money. Keep it that way.
- A question to the Ask box is never stored or logged. `AiError` holds a status only.
- Raise `INDEX_VERSION` in `apps/api/src/ask/documents.ts` after changing the embedding model or
  `split.py`; otherwise old vectors stay.
- `AI_URL` in Render must be our own service: it receives `AI_SECRET` and the questions.
- Local and CI answers come from `apps/ai/stand_in`. Check real quality with
  `npm run eval -w @bandingduit/api` (needs a Gemini key, wipes the test database).
- Calls from Vercel or Render do not always wake a sleeping Render service, so the visitor's browser does
  it (`WakeOnUse`, `/wake` in the API). `/health` and `/wake` are open to every website: never put more
  than `{"ok":true}` there.
- Never log what visitors type, or a database error from saving it: Drizzle and Postgres repeat the
  values. `saveRequest` in `apps/api/src/callback/repo.ts` shows how.
- The demo admin only ever sees `callback/samples.ts`, never a visitor's request, not even masked.
- `revealContact` must write its record before it returns anything.
- `/api/upkeep` is open to everyone on purpose. Keep it harmless to repeat.
- `SESSION_SECRET` must be the same in Render and Vercel. Never put its online value,
  `GITHUB_CLIENT_SECRET` or `DISCORD_WEBHOOK_URL` in the repository, logs or chat.
- Browser tests that edit content run only against localhost. Never edit the live site to test.
