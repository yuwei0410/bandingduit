# Stage 1: Card Catalogue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A live demo site where visitors browse, filter and compare made-up Malaysian credit cards and read guides.

**Architecture:** An npm-workspaces repository with `apps/api` (Node GraphQL server over Postgres) and `apps/web` (Next.js). The web app fetches everything server-side, caches pages (revalidate 300 s), and filters in the browser.

**Tech Stack:** Node 22, TypeScript 5.9.3 (strict), Next 16.5.3, React 19.3.1, graphql 16.15.0, graphql-yoga 6.2.0, drizzle-orm 0.45.4, drizzle-kit 0.31.11, pg 8.23.1, Vitest 5.1.2, @playwright/test 1.66.1, Postgres 16 (`pgvector/pgvector:pg16` image), Docker Compose, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-23-card-comparison-site-design.md`

**Later plans:** stage 2 (admin, GitHub sign-in), stage 3 (callback form, masking, webhook), stage 4 (Ask box).

## Global Constraints

- Free services only. If anything asks for payment or a card, stop and ask the owner.
- Every page shows exactly: `Demo website for a portfolio. All banks, cards and rates are made up. Not financial advice.`
- All banks, cards, rates and guides are made up. Every bank name contains "Demo".
- The api is the only code that touches the database.
- Amounts are shown in RM. English only.
- Secrets live in environment variables; `.env` is git-ignored, `.env.example` holds placeholders.
- TypeScript `strict: true`. Lighthouse performance and accessibility ≥ 90.
- README and owner instructions use plain language.

## Review Focus

1. API asleep or down while the site builds or refreshes: old pages stay; never an empty card list (Task 3).
2. Income typed as `36,000`, `RM 36000`, `-5` or `abc`: understood or ignored, never an empty page (Task 3).
3. Filters that match nothing: a message and a reset button (Task 3).
4. Compare link with more than 3, repeated or unknown cards: at most 3 known, unique cards (Task 4).
5. Redeploy runs the seed again: no duplicates, and later edits survive (Task 1).

## Seed data (used by tests)

Banks: `Pelangi Demo Bank`, `Awan Demo Bank`, `Rimba Demo Bank`, `Ombak Demo Bank` (slugs `pelangi`, `awan`, `rimba`, `ombak`).

| Card slug | Name | Annual fee RM | Cashback % | Travel | Min income RM | Interest % |
|---|---|---|---|---|---|---|
| pelangi-everyday | Pelangi Everyday | 0 | 0.5 | no | 24000 | 18 |
| pelangi-cashback-plus | Pelangi Cashback Plus | 120 | 5 | no | 36000 | 18 |
| pelangi-voyager | Pelangi Voyager | 350 | 0 | yes | 60000 | 15 |
| awan-lite | Awan Lite | 0 | 1 | no | 24000 | 18 |
| awan-dining | Awan Dining | 80 | 4 | no | 36000 | 17 |
| awan-miles | Awan Miles | 250 | 0 | yes | 48000 | 15 |
| rimba-green | Rimba Green | 0 | 2 | no | 30000 | 17 |
| rimba-fuel | Rimba Fuel | 150 | 8 | no | 36000 | 18 |
| rimba-explorer | Rimba Explorer | 500 | 1 | yes | 100000 | 15 |
| ombak-starter | Ombak Starter | 0 | 0 | no | 24000 | 18 |
| ombak-online | Ombak Online | 100 | 3 | no | 30000 | 17 |
| ombak-signature | Ombak Signature | 800 | 2 | yes | 150000 | 15 |

Guides (slugs): `how-credit-card-interest-works`, `cashback-vs-points`, `choosing-your-first-card`, `annual-fees-and-waivers`, `paying-more-than-the-minimum`.

## File structure

```
package.json, tsconfig.base.json, .gitignore, .env.example, docker-compose.yml, README.md
apps/api/src/db/{schema,client,migrate,seed-data,seed}.ts   apps/api/drizzle/ (generated SQL)
apps/api/src/{repo,graphql,server,start}.ts                 apps/api/test/  apps/api/Dockerfile
apps/web/src/lib/{api,types,filter,compare}.ts              apps/web/test/
apps/web/src/components/{DemoNotice,CardList,CompareTable}.tsx
apps/web/src/app/{layout,page,error,not-found}.tsx, cards/, cards/[slug]/, compare/, guides/, guides/[slug]/
e2e/  playwright.config.ts  lighthouserc.json  render.yaml  .github/workflows/ci.yml
```

---

### Task 1: Repository, database and seed

**Files:**
- Create: root `package.json` (workspaces `apps/*`; scripts `test`, `typecheck`, `build`), `tsconfig.base.json`, `.gitignore`, `.env.example`, `apps/api/{package.json,tsconfig.json,drizzle.config.ts}`, `apps/api/src/db/*.ts`, `apps/api/src/repo.ts`
- Test: `apps/api/test/db.test.ts`, `apps/api/test/helpers.ts`

**Interfaces:**
- Produces:
  - `createDb(url: string): { db: Db; close(): Promise<void> }`
  - `runMigrations(db: Db): Promise<void>`, `seed(db: Db): Promise<void>`
  - `listCards(db): Promise<Card[]>` (visible only, ordered by name), `findCard(db, slug): Promise<Card | null>`, `listGuides(db): Promise<Guide[]>` (ordered by title), `findGuide(db, slug): Promise<Guide | null>`
  - `Card = { slug, name, bank: { slug, name }, annualFeeRm: number, cashbackPercent: number, hasTravelPerks: boolean, minAnnualIncomeRm: number, interestRatePercent: number, summary: string, perks: string[] }`
  - `Guide = { slug, title, summary, body: string }` (body: paragraphs separated by a blank line)
  - `resetTestDb()` in `helpers.ts`: drops and remigrates `TEST_DATABASE_URL`; throws if unset or if the database name does not end in `_test`.

- [ ] **Step 1:** `git init -b main`, create the workspace files, install the pinned versions. Commit the spec and this plan.
- [ ] **Step 2:** Start a local Postgres with databases `bandingduit` and `bandingduit_test` (Docker Compose where Docker runs; otherwise the local Postgres 16 binaries as a non-root user).
- [ ] **Step 3: Write the failing tests**

```ts
test('seed creates the demo catalogue', async () => {
  await seed(db);
  expect(await listCards(db)).toHaveLength(12);
  expect(await listGuides(db)).toHaveLength(5);
  expect(await findCard(db, 'rimba-fuel')).toMatchObject({
    annualFeeRm: 150, cashbackPercent: 8, hasTravelPerks: false,
    minAnnualIncomeRm: 36000, interestRatePercent: 18,
    bank: { slug: 'rimba', name: 'Rimba Demo Bank' },
  });
});
test('seeding twice adds nothing and keeps edits', async () => {
  await seed(db);
  await db.update(cards).set({ annualFeeRm: 999 }).where(eq(cards.slug, 'awan-lite'));
  await seed(db);
  expect(await listCards(db)).toHaveLength(12);
  expect((await findCard(db, 'awan-lite'))?.annualFeeRm).toBe(999);
});
test('hidden cards are not returned', async () => {
  await seed(db);
  await db.update(cards).set({ visible: false }).where(eq(cards.slug, 'awan-lite'));
  expect(await listCards(db)).toHaveLength(11);
  expect(await findCard(db, 'awan-lite')).toBeNull();
});
```

- [ ] **Step 4:** Run `npm test -w apps/api`. Expected: FAIL (modules missing).
- [ ] **Step 5:** Implement. Tables `banks`, `cards`, `guides`, each with a unique `slug`; rates stored as integer basis points; `visible boolean default true`; `perks text[]`. Generate SQL with `drizzle-kit generate`. `seed` uses `onConflictDoNothing` on `slug`.
- [ ] **Step 6:** Run `npm test -w apps/api`. Expected: 3 pass. Commit `feat: card database and seed data`.

### Task 2: GraphQL API

**Files:**
- Create: `apps/api/src/{graphql,server,start}.ts`
- Test: `apps/api/test/graphql.test.ts`

**Interfaces:**
- Consumes: Task 1 repo functions.
- Produces:
  - `createApp(db: Db): http.Server` serving `POST /graphql` and `GET /health` (200 `{"ok":true}`, no database query).
  - Schema: `Query { cards: [Card!]!, card(slug: String!): Card, guides: [Guide!]!, guide(slug: String!): Guide }`, types matching `Card`, `Bank`, `Guide` from Task 1 with all fields non-null.
  - `start.ts`: migrate, seed, listen on `PORT` (default 4000) using `DATABASE_URL`; exits non-zero with a message naming `DATABASE_URL` if unset.

- [ ] **Step 1: Write the failing tests** (listen on port 0, call with `fetch`)

```ts
test('lists cards with bank names', async () => {
  const { data } = await query('{ cards { slug bank { name } } }');
  expect(data.cards).toHaveLength(12);
});
test('unknown card is null, not an error', async () => {
  const body = await query('{ card(slug: "nope") { slug } }');
  expect(body).toEqual({ data: { card: null } });
});
test('database errors are not leaked', async () => {
  await close();
  const body = await query('{ cards { slug } }');
  expect(body.errors[0].message).toBe('Unexpected error.');
});
test('health answers without the database', async () => {
  await close();
  expect((await fetch(`${base}/health`)).status).toBe(200);
});
```

- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement with graphql-yoga `createSchema`; keep yoga's default error masking.
- [ ] **Step 4:** Run tests and `npm run typecheck`. Expected: pass. Commit `feat: graphql api`.

### Task 3: Website card list and filters

**Files:**
- Create: `apps/web` (Next App Router, plain CSS), `src/lib/{api,types,filter}.ts`, `src/components/{DemoNotice,CardList}.tsx`, `src/app/{layout,page,error}.tsx`, `src/app/cards/page.tsx`
- Test: `apps/web/test/{api,filter}.test.ts`

**Interfaces:**
- Consumes: the GraphQL schema from Task 2; env `API_URL` (full `/graphql` URL).
- Produces:
  - `fetchCards(): Promise<Card[]>`, `fetchCard(slug): Promise<Card | null>`, `fetchGuides(): Promise<Guide[]>`, `fetchGuide(slug): Promise<Guide | null>`. All cache with `revalidate: 300`; each attempt times out after 90 s; 3 attempts; then throw `ApiError`.
  - `filterCards(cards: Card[], f: CardFilter): Card[]`, `CardFilter = { maxAnnualFeeRm?: number; cashbackOnly?: boolean; travelOnly?: boolean; annualIncomeRm?: number }`
  - `parseIncome(input: string): number | undefined`

- [ ] **Step 1: Write the failing tests** (mock `fetch`; fixtures are the seed table)

```ts
test('a failing API throws and never returns an empty list', async () => {
  fetchMock.mockResolvedValue(new Response('', { status: 503 }));
  await expect(fetchCards()).rejects.toThrow(ApiError);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
test('GraphQL errors throw', async () => {
  fetchMock.mockImplementation(async () => Response.json({ errors: [{ message: 'x' }] }));
  await expect(fetchCards()).rejects.toThrow(ApiError);
});
test.each([
  [{ maxAnnualFeeRm: 0 }, 4], [{ cashbackOnly: true }, 9], [{ travelOnly: true }, 4],
  [{ annualIncomeRm: 36000 }, 8], [{ maxAnnualFeeRm: 0, cashbackOnly: true }, 3], [{}, 12],
])('filter %o', (f, n) => expect(filterCards(cards, f)).toHaveLength(n));
test.each([['36,000', 36000], ['RM 36000', 36000], ['', undefined], ['-5', undefined], ['abc', undefined]])(
  'income %s', (s, v) => expect(parseIncome(s)).toBe(v));
```

- [ ] **Step 2:** Run `npm test -w apps/web`. Expected: FAIL.
- [ ] **Step 3:** Implement the library files, then the pages. `CardList` is a client component with labelled controls: "Max annual fee (RM)", "Cashback only", "Travel perks", "Your yearly income (RM)", "Reset filters". Each card is an `<article>`. With no match it shows `No cards match these filters.` `error.tsx` shows `The service is waking up. Please try again in a minute.` with a retry button. `DemoNotice` sits in `layout.tsx`.
- [ ] **Step 4:** Run tests, `npm run typecheck`, and `npm run build` with the API running. Expected: pass; `/` and `/cards` listed as static with revalidation. Commit `feat: card list and filters`.

### Task 4: Card pages, comparison and guides

**Files:**
- Create: `apps/web/src/lib/compare.ts`, `src/components/CompareTable.tsx`, `src/app/{cards/[slug],compare,guides,guides/[slug]}/page.tsx`, `src/app/not-found.tsx`
- Modify: `src/components/CardList.tsx` (tick boxes labelled `Compare <card name>`, at most 3, and a "Compare" link)
- Test: `apps/web/test/compare.test.ts`

**Interfaces:**
- Consumes: Task 3 fetch functions.
- Produces: `parseCompare(param: string | null, cards: Card[]): Card[]`; URL form `/compare?cards=a,b,c`.

- [ ] **Step 1: Write the failing tests**

```ts
const slugs = (p: string | null) => parseCompare(p, cards).map(c => c.slug);
test('keeps order, drops unknown and repeats, caps at 3', () => {
  expect(slugs('awan-lite,nope,awan-lite,rimba-fuel,ombak-online,pelangi-voyager'))
    .toEqual(['awan-lite', 'rimba-fuel', 'ombak-online']);
});
test.each([null, '', ',,,'])('nothing selected: %s', p => expect(slugs(p)).toEqual([]));
```

- [ ] **Step 2:** Run tests. Expected: FAIL.
- [ ] **Step 3:** Implement. Card and guide pages use `generateStaticParams` and `notFound()`. `/compare` is a static page passing all cards to a client `CompareTable` that reads `useSearchParams` inside `Suspense`; with nothing selected it links to `/cards`. A fourth tick box is disabled. Write the 12 card summaries and perks (in `seed-data.ts`) and 5 guides of 200 to 400 words, consistent with the seed table.
- [ ] **Step 4:** Run tests and build. Expected: pass. Commit `feat: card pages, comparison and guides`.

### Task 5: One-command local run and README

**Files:**
- Create: `docker-compose.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `.dockerignore`, `README.md`

**Interfaces:**
- Produces: `docker compose up --build` serves web on 3000, api on 4000, Postgres 16 with pgvector on 5432.

- [ ] **Step 1:** Write the files. The web image cannot reach the API while it is built, so the web container runs `next build && next start` when it starts; the api service has a health check and web waits for it.
- [ ] **Step 2:** Run `docker compose config` here; full `up` is verified in CI (Task 6). Expected: no errors.
- [ ] **Step 3:** README: what it is, demo notice, architecture diagram (Mermaid), run steps, test commands, why these choices. Commit `docs: local setup and readme`.

### Task 6: Browser tests and automated checks

**Files:**
- Create: `e2e/visitor.spec.ts`, `playwright.config.ts`, `lighthouserc.json`, `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: the running site and seed data.
- Produces: CI jobs `test` (typecheck, unit, integration with a Postgres service), `e2e` (compose up, Playwright, Lighthouse).

- [ ] **Step 1: Write the browser tests**

```ts
test('filter, compare and read', async ({ page }) => {
  await page.goto('/cards');
  await expect(page.getByText('All banks, cards and rates are made up')).toBeVisible();
  await page.getByLabel('Travel perks').check();
  await expect(page.getByRole('article')).toHaveCount(4);
  await page.getByLabel('Compare Awan Miles').check();
  await page.getByLabel('Compare Pelangi Voyager').check();
  await page.getByRole('link', { name: /^Compare/ }).click();
  await expect(page.getByRole('columnheader', { name: 'Awan Miles' })).toBeVisible();
});
test('no match offers a reset', async ({ page }) => {
  await page.goto('/cards');
  await page.getByLabel('Your yearly income (RM)').fill('1000');
  await expect(page.getByText('No cards match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.getByRole('article')).toHaveCount(12);
});
test('unknown card shows not found', async ({ page }) => {
  expect((await page.goto('/cards/nope'))?.status()).toBe(404);
});
```

- [ ] **Step 2:** Run `npx playwright test --trace off` against the local site (in this cloud container set the browser path to `/opt/pw-browsers/chromium`). Expected: 3 pass; fix any failures.
- [ ] **Step 3:** Add Lighthouse CI assertions (performance, accessibility ≥ 0.9) for `/`, `/cards`, `/cards/pelangi-everyday`, `/guides`, and the workflow. Commit `ci: tests and lighthouse`.

### Task 7: Put it online (needs the owner)

**Files:**
- Create: `render.yaml` (free web service from `apps/api/Dockerfile`, health path `/health`), `docs/deploy.md`

**Interfaces:**
- Consumes: passing CI. Produces: public web and API addresses, added to the README.

- [ ] **Step 1:** Owner creates a public GitHub repository; push; confirm CI is green.
- [ ] **Step 2:** Owner creates the Neon database and Render service, pasting `DATABASE_URL` into Render only. If a payment card is requested, stop and ask.
- [ ] **Step 3:** Owner imports `apps/web` into Vercel (Hobby) with `API_URL`. Deploy the API first.
- [ ] **Step 4:** Owner protects `main` so changes merge only when CI passes.
- [ ] **Step 5:** Verify on the live addresses: `/health` returns 200, `/cards` shows 12 cards, and `/cards` still loads while the API is asleep (wait 20 minutes idle). Record the result in `docs/deploy.md`.
