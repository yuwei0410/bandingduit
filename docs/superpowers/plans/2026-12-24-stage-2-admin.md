# Stage 2: Admin Area Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner signs in with GitHub to add, edit and hide cards and guides; reviewers can open a read-only demo admin.

**Architecture:** The website runs the GitHub sign-in and keeps an 8-hour signed session token in an http-only cookie. Its server passes that token to the API, which alone decides what the caller may do (owner, demo or nobody). After a save, the website marks the affected public pages for refresh.

**Tech Stack:** as stage 1, plus `jose` 6.3.1 (signed tokens, both apps) and `zod` 4.6.7 (input checks, API). Both MIT-licensed.

**Spec:** `docs/superpowers/specs/2026-12-23-card-comparison-site-design.md` (sections 5, 9 and 11, stage 2)

**Later plans:** stage 3 (callback form, masking, reveal log, webhook), stage 4 (Ask box). The demo admin's "masked sample data" arrives with stage 3, because nothing personal is stored before then.

## Global Constraints

- Everything in stage 1's Global Constraints and in `CLAUDE.md` still applies: free services only, the demo notice on every page (admin included), only `apps/api` touches the database, server failures answer 503, no edits to migrations on `main`.
- Permission checks live in the API. The website hides or disables controls only as a courtesy.
- Secrets (`SESSION_SECRET`, `GITHUB_CLIENT_SECRET`) live in hosting settings, never in the repository, logs, browser code or chat.
- No delete. Content is hidden instead, so a mistake can be undone.
- A card or guide keeps its web address (slug) when renamed.
- Public pages stay prebuilt: only `/admin` and `/api/auth` read cookies.
- `/admin` is marked `noindex`.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Who is the owner? | API setting `ADMIN_GITHUB_IDS`, comma-separated numeric GitHub IDs. `render.yaml` sets it to `149868963` (`yuwei0410`) | Usernames can be renamed and reused; IDs cannot. The ID is public |
| What does sign-in ask GitHub for? | No scope: public ID and username only. The GitHub token is used once and dropped | Least access |
| Can the demo admin see hidden items? | Yes, labelled "Hidden" | Shows the feature. The owner must not put private text in a hidden item |
| When do edits appear publicly? | `revalidateTag(tag, 'max')`: the next visitor may still see the old page once, then the new one | Keeps the last good page if the API is down; `updateTag` would not |
| New banks? | Not in this stage; choose from the 4 demo banks | Not in the spec |

## Review Focus

1. The session ends while the owner is editing: the typed text stays on screen with a message (Task 5).
2. The API is asleep when admin opens or saves: "waking up" is shown, and a save is never sent twice (Tasks 1, 5).
3. The new settings are missing in Render or Vercel: the public site works, and admin says it is not set up (Tasks 2, 4).
4. GitHub sign-in is cancelled, or a stranger signs in: a clear message and no access (Tasks 2, 4).
5. A guide is pasted from Word, with Windows line endings, extra blank lines or `<script>`: clean paragraphs, shown as plain text (Task 3).

## File structure

```
apps/api/src/auth.ts            who is calling: token check, roles
apps/api/src/admin/input.ts     input rules (zod), slugs
apps/api/src/admin/repo.ts      admin reads and writes
apps/api/src/admin/graphql.ts   admin types and resolvers, merged into graphql.ts
apps/web/src/lib/session.ts     create and read the session cookie
apps/web/src/lib/github.ts      GitHub sign-in requests
apps/web/src/lib/admin-api.ts   signed-in requests to the API
apps/web/src/app/api/auth/{login,callback,demo,logout}/route.ts
apps/web/src/app/admin/         layout, page, loading, actions, new-card, new-guide, cards/[slug], guides/[slug]
apps/web/src/components/{CardForm,GuideForm}.tsx
e2e/admin.spec.ts
```

---

### Task 1: A more patient website and a closed API door

**Files:** Modify `apps/web/src/lib/api.ts`, `apps/api/src/graphql.ts`. Test `apps/web/test/api.test.ts`, `apps/api/test/graphql.test.ts`.

**Why:** Render answered 502 once while waking after an hour, and took up to 29 s. Today's 3 tries, 2 s apart, could fail a Vercel build.

**Interfaces:** Produces `request<T>(query, variables, tag: 'cards' | 'guides')`, which sends `next: { revalidate: 300, tags: [tag] }`.

- [ ] **Step 1: Failing web tests.** Change the expected calls in `a failing API throws...` from 3 to 6. Add:

```ts
test('keeps trying for 42 seconds while the API wakes', async () => {
  const start = Date.now();
  fetchMock.mockImplementation(async () =>
    Date.now() - start < 40_000
      ? new Response('', { status: 502 })
      : Response.json({ data: { cards: [] } }));
  expect((await settle(fetchCards())).value).toEqual([]);
});
test('pages are tagged so an edit can refresh them', async () => {
  fetchMock.mockImplementation(async () => Response.json({ data: { cards: [] } }));
  await settle(fetchCards());
  expect(fetchMock.mock.calls[0][1]).toMatchObject({ next: { revalidate: 300, tags: ['cards'] } });
});
```

- [ ] **Step 2:** Run `npm test -w @bandingduit/web`. Expected: these 3 fail.
- [ ] **Step 3:** Pauses between tries become `[2_000, 4_000, 8_000, 12_000, 16_000]` (6 tries). Add tags.
- [ ] **Step 4: Failing API test** `other websites cannot read the API from a browser`: POST with `origin: https://example.com`; expect no `access-control-allow-origin` header. Implement with `cors: false` in `createYoga`.
- [ ] **Step 5:** Both suites pass. Commit.

### Task 2: The API knows who is asking

**Files:** Create `apps/api/src/auth.ts`, `apps/api/src/admin/{repo,graphql}.ts`. Modify `graphql.ts`, `server.ts`, `start.ts`, `render.yaml`, `.env.example`. Test `apps/api/test/auth.test.ts`, `apps/api/test/admin.test.ts`.

**Interfaces:** Produces
- `AdminConfig = { sessionSecret: string; ownerIds: string[] }`
- `readAdminConfig(env: NodeJS.ProcessEnv): AdminConfig | undefined`: undefined, with one log line that never prints the secret, when `SESSION_SECRET` is missing or under 32 characters
- `Viewer = { role: 'OWNER' | 'DEMO' | 'NONE'; login: string | null }`, `readViewer(authorization: string | null, config?: AdminConfig): Promise<Viewer>`
- `createApp(db: Db, admin?: AdminConfig): Server`
- Token: HS256, issuer `bandingduit-web`, audience `bandingduit-api`, expiry required, `sub` = GitHub ID or `demo`, `login` = username
- GraphQL: `enum Role { OWNER DEMO NONE }`, `type Viewer { role: Role! login: String }`, `type AdminCard { card: Card! visible: Boolean! }`, `type AdminGuide { guide: Guide! visible: Boolean! }`; queries `viewer`, `banks`, `adminCards`, `adminCard(slug)`, `adminGuides`, `adminGuide(slug)`
- Error codes: `UNAUTHENTICATED` (no token, or a bad or expired one), `FORBIDDEN` (valid token, not allowed)

- [ ] **Step 1: Failing tests** in `auth.test.ts` for `readViewer`: owner ID gives `OWNER`; `demo` gives `DEMO`; another ID gives `NONE` with its login; each of expired, wrong secret, wrong audience, no expiry, `alg: none`, `Bearer junk` and `null` gives `{ role: 'NONE', login: null }`; a missing config gives `NONE` even for a well-signed token.
- [ ] **Step 2: Failing tests** in `admin.test.ts`:

```ts
test('visitors cannot read admin data', ...)      // adminCards without a token: UNAUTHENTICATED
test('a stranger with a GitHub account cannot', ...) // sub "1": FORBIDDEN
test('owner and demo see hidden cards', ...)      // hide awan-lite: 12 rows, awan-lite visible false
test('hidden cards stay out of the public list', ...) // cards: 11 rows, even with an owner token
test('without a secret the public site still works', ...) // createApp(db): cards 12 rows, adminCards UNAUTHENTICATED
```

- [ ] **Step 3:** Run and see them fail. Implement. All pass, and the stage 1 API tests still pass.
- [ ] **Step 4:** `render.yaml`: `ADMIN_GITHUB_IDS` with value `"149868963"`, `SESSION_SECRET` with `sync: false`. Commit.

### Task 3: The API can save

**Files:** Create `apps/api/src/admin/input.ts`. Modify `admin/{repo,graphql}.ts`, `limits.ts` (`MAX_BODY_BYTES` becomes 32,000 so the longest guide fits). Test `apps/api/test/admin-save.test.ts`.

**Interfaces:** Produces
- Mutations `createCard(input: CardInput!)`, `updateCard(slug: String!, input: CardInput!)`, `createGuide(input: GuideInput!)`, `updateGuide(slug: String!, input: GuideInput!)`, all returning `type SaveResult { slug: String problems: [Problem!]! }`, `type Problem { field: String! message: String! }`
- `CardInput`: `name bankSlug annualFeeRm cashbackPercent hasTravelPerks minAnnualIncomeRm interestRatePercent summary perks visible`. `GuideInput`: `title summary body visible`
- `slugify(name: string): string`

| Field | Rule |
|---|---|
| name | 1 to 60 characters with at least one letter a-z or digit; a repeated slug gives the problem `A card with this name already exists.` |
| title | 1 to 100, same rules (`A guide with this title already exists.`) |
| bankSlug | an existing bank |
| annualFeeRm / minAnnualIncomeRm | whole number, 0 to 100,000 / 0 to 10,000,000 |
| cashbackPercent, interestRatePercent | 0 to 100, at most 2 decimals |
| summary | 1 to 200 |
| perks | 1 to 6 items of 1 to 80; empty lines dropped |
| body | 1 to 8,000; `\r\n` becomes `\n`, lines trimmed, 3 or more line breaks become 2 |

- [ ] **Step 1: Failing tests:**

```ts
test('demo cannot save', ...)            // every mutation: FORBIDDEN, and the row is unchanged
test('owner adds a card', ...)           // "Awan Demo Café 2" gives slug awan-demo-cafe-2, in cards
test('owner edits and hides a card', ...) // rename awan-lite: slug unchanged; visible false: card(slug) null
test('4.35% is stored exactly', ...)     // cashback_bps 435, reads back 4.35
test('all mistakes are reported at once', ...) // empty name, fee -1, 101%: 3 problems, nothing saved
test('two cards cannot share a name', ...) // problem on name, including two requests at the same time
test('an unknown slug is refused', ...)  // updateCard("nope"): problem, no new row
test('text pasted from Word is cleaned', ...) // "A\r\n\r\n\r\n  B  " is stored as "A\n\nB"
test('the longest guide fits', ...)      // 8,000 three-byte characters are saved
test('edits survive a restart', ...)     // edit, then seed(db) again: the edit is kept
```

- [ ] **Step 2:** Run and see them fail. Implement; take a slug with `onConflictDoNothing().returning()` so simultaneous saves are safe.
- [ ] **Step 3:** All API tests pass. Commit.

### Task 4: Signing in on the website

**Files:** Create `apps/web/src/lib/{session,github}.ts`, the four routes under `apps/web/src/app/api/auth/`. Test `apps/web/test/{session,github,auth-routes}.test.ts`.

**Interfaces:** Produces
- `createSession(who: { id: string; login: string }): Promise<string>`, token as in Task 2, 8 hours
- `SESSION_COOKIE = 'session'`: http-only, `SameSite=Lax`, path `/`, `Secure` on https
- `signInReady(): { github: boolean; demo: boolean }`: demo needs `SESSION_SECRET` (32 characters or more); github also needs `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`
- `GET /api/auth/login` and `GET /api/auth/callback`; `POST /api/auth/demo` and `POST /api/auth/logout`
- Problems are shown by redirecting to `/admin?problem=` `cancelled`, `expired`, `github` or `setup`

- [ ] **Step 1: Failing tests** (GitHub replaced by a stubbed `fetch`): login redirects to GitHub with `state`, an S256 `code_challenge`, no `scope` and no `redirect_uri` (GitHub then uses the registered address); state and verifier are in http-only cookies lasting 10 minutes; a wrong or missing state gives `expired` and contacts nobody; `error=access_denied` gives `cancelled`; a GitHub failure gives `github`; success sets the session cookie, clears the other two and goes to `/admin`; the GitHub token appears in no cookie or redirect; missing settings give `setup`; demo and logout refuse a request whose `Origin` is another site.
- [ ] **Step 2:** Run and see them fail. Implement. All pass. Commit.

### Task 5: Admin screens

**Files:** Create `apps/web/src/lib/admin-api.ts`, `apps/web/src/app/admin/**`, `apps/web/src/components/{CardForm,GuideForm}.tsx`. Modify `layout.tsx` (footer link `Admin (demo available)`), `globals.css`. Test `apps/web/test/admin.test.ts`.

**Interfaces:** Produces
- `adminRequest<T>(query, variables?): Promise<T>`: sends the cookie's token, `cache: 'no-store'`. Queries retry like Task 1. Before a mutation it sends the `viewer` query, which wakes a sleeping API; the mutation itself is sent once. Throws `SignedOutError`, `NotAllowedError` or `ApiError`
- Server actions `saveCard(slug: string | null, previous: FormState, form: FormData): Promise<FormState>` and `saveGuide(...)`; `FormState = { values: Record<string, string>; problems: Record<string, string>; message: string }`

**Screens**
- `/admin`, signed out: `Sign in with GitHub` and `View demo admin`. Signed in: cards and guides with `Hidden` labels, `Add card`, `Add guide`, `Sign out`. Stranger: `The GitHub account <login> is not on the owner list.` and `Sign out`.
- Forms: labelled fields, problems beside each field, `Show on the website` box, `Save`. Benefits are one per line.
- Demo: the same screens with fields disabled, no Add or Save, and `Demo admin: you can look, but not change anything.`
- `loading.tsx`: `Waking up the service. This can take a minute.` Save shows `Saving…` and cannot be pressed twice.
- Admin routes set `maxDuration = 120`; check that Vercel Hobby allows it, or use the highest value it does.

- [ ] **Step 1: Failing tests** for the actions and `adminRequest` (stubbed `fetch`): success calls `revalidateTag('cards', 'max')` and redirects to `/admin?saved=<slug>`; problems return the typed values and do not refresh anything; `UNAUTHENTICATED` returns the typed values and `Your session has ended. Sign in again in a new tab, then press Save.`; an API that answers 502 twice to `viewer` still gets the save, once; a 502 to the save itself is not retried and returns `The service did not answer. Check the list before saving again.`; `abc` as a fee gives a problem beside the fee, not a crash.
- [ ] **Step 2:** Run and see them fail. Implement. All pass.
- [ ] **Step 3:** `npm run build -w @bandingduit/web`: every public page is still listed as static. Look at the screens at 360 px and 1280 px. Commit.

### Task 6: Browser tests, local setup and instructions

**Files:** Create `e2e/admin.spec.ts`. Modify `playwright.config.ts` (`workers: 1`), `docker-compose.yml`, `.env.example`, `lighthouserc.json` (add `/admin`), `README.md`, `docs/deploy.md`, `CLAUDE.md`.

Compose gets a `SESSION_SECRET` and `ADMIN_GITHUB_IDS` marked as local only. Owner tests sign a token with that secret and are skipped when `BASE_URL` is not localhost, so they can never edit the live site.

- [ ] **Step 1: Tests:** demo admin opens from the footer, lists 12 cards, has no Save, and signs out; the owner edits a card's summary and the public page shows it, then restores it; the owner hides a card, the public list shows 11, then restores it; a guide containing `<script>` is shown as text; `/admin` fits 360 px.
- [ ] **Step 2:** Run the whole site here with a temporary local database: all browser tests, and Lighthouse 90 or more.
- [ ] **Step 3:** `docs/deploy.md` gets a "Turn on admin" section with Task 7's steps. Commit, open the pull request, both checks pass.
- [ ] **Step 4:** One fresh review of the whole branch, security first. Fix what it finds.

### Task 7: Switch it on (needs the owner)

Merging first is safe: until the settings exist, admin says it is not set up.

- [ ] **Step 1 (owner):** GitHub, **Settings**, **Developer settings**, **OAuth Apps**, **New OAuth App** (or **Register a new application**). Homepage `https://bandingduit.vercel.app`; callback `https://bandingduit.vercel.app/api/auth/callback`; leave Device Flow off. Then **Generate a new client secret**.
- [ ] **Step 2 (owner):** Make a random password of 40 or more letters and digits with a password manager. Save the same value as `SESSION_SECRET` in Render and in Vercel.
- [ ] **Step 3 (owner):** In Vercel, for **Production** only, add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Redeploy.
- [ ] **Step 4:** Check on the live site: the demo admin works and cannot save; the owner signs in, edits a card and sees it publicly; signing out works; the stage 1 browser tests still pass. Record the results in `docs/deploy.md`.
