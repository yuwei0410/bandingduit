# Stage 3: Callback Form Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Visitors send a demo callback request; the owner sees it masked, can reveal it with a record, and gets a Discord message.

**Architecture:** The public form is a prebuilt page whose server action sends the request to the API with a short-lived signed "visitor pass". The API checks, limits, stores and masks requests, and sends a Discord message after saving. Unsent messages stay marked in the database and are tried again. A daily Vercel schedule wakes the API to delete requests older than 30 days.

**Tech Stack:** as stage 2. No new packages: `zod`, `jose`, Node's `crypto` and `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-23-card-comparison-site-design.md` (sections 5, 8, 9 and 11, stage 3)

**Later plan:** stage 4 (Ask box).

## Global Constraints

- Everything in `CLAUDE.md` and the Global Constraints of stages 1 and 2 still applies.
- Phone and email leave the API in full only as the answer to an owner's reveal. They never appear in logs, Discord, web addresses or the demo admin.
- Masks look exactly like the spec: `01X-XXX 4567`, `a***@example.com`.
- Callback requests are deleted after 30 days.
- The form page stays prebuilt and reads no cookies.
- The form shows, above its first field: `This is a demo. Please enter made-up details, not your real ones. Nobody will call you. Requests are deleted after 30 days.`

## Decisions

| Question | Decision | Why |
|---|---|---|
| What does the demo admin see? | 3 made-up sample requests kept in code, masked by the same functions. Never a visitor's request, not even masked | Visitors may type real names despite the notice |
| "Signed" webhook, when Discord checks no signatures? | Sign it anyway (HMAC-SHA256 headers) and say in the README that Discord ignores them | The spec asks for it; a receiver of our own could check it |
| What does Discord receive? | `New demo callback request about <card name>. Open Admin to see it.` No name, phone, email or link | Discord is an outside company |
| How are visitors told apart for limits? | A keyed hash of the internet address, made by the website. The address itself is never stored | The API only sees Vercel's address, and anyone can call the API directly, so the website must vouch for it |
| Limits | 5 new requests an hour per visitor, 50 a day in total | Protects the free database and Discord |
| Pressing Send again after no answer? | The browser gives each filled-in form a random ID. The same ID updates the request instead of adding one. A counter of the presses keeps an older copy that arrives late from undoing a correction (added after the review) | Safe to repeat, and corrections are kept |
| Who deletes old requests while everything sleeps? | A daily entry in Vercel **Schedules** (Vercel now calls its older cron jobs legacy), plus a clean-up whenever the API starts. Lists also skip anything over 30 days old | Render free has no timer of its own while asleep |
| Is the clean-up address protected? | No. Running it more often is harmless, and a forgotten secret would silently stop the deleting | |
| Reveal record | Kept after the request is deleted. Holds request ID, GitHub login and time only | A log that disappears is not a log |

## Review Focus

1. Send is pressed again after no answer, perhaps with a correction: one request, with the newest details (Tasks 1, 4).
2. The database fails while saving: the visitor's phone and email must not reach the Render log. Drizzle puts them in its error text (Task 1).
3. A phone is typed as `+60 12-345 6789`, `60123456789` or `+60 (0)12 345 6789`: all understood (Task 1).
4. Nobody visits for weeks, or Discord is down for a day: old requests are still deleted and messages still arrive (Tasks 2, 3, 5).
5. A link names a card that is unknown, or a card is hidden while the form is open: a clear choice, never a crash (Tasks 1, 4).

## File structure

```
apps/api/src/callback/input.ts      rules for the form, phone clean-up
apps/api/src/callback/mask.ts       masking and phone display
apps/api/src/callback/repo.ts       save, list, reveal, delete
apps/api/src/callback/samples.ts    what the demo admin sees
apps/api/src/callback/announce.ts   signed Discord message and retries
apps/api/src/callback/graphql.ts    types and resolvers, merged into graphql.ts
apps/web/src/lib/visitor.ts         visitor pass
apps/web/src/app/request-callback/  page, actions, thanks/page
apps/web/src/app/admin/requests/    page, actions
apps/web/src/app/api/upkeep/route.ts   daily clean-up
apps/web/src/components/{SendForm,CallbackForm,RevealButton}.tsx
e2e/callback.spec.ts
```

---

### Task 1: The API accepts a request

**Files:** Create `callback/{input,repo,graphql}.ts`. Modify `db/schema.ts`, `auth.ts`, `graphql.ts`, `admin/input.ts` (export `text`), and add the generated `drizzle/0001_*.sql`. Test `apps/api/test/callback.test.ts`, `test/session.ts` (add `visitorPass(sub, options?)`).

**Interfaces:** Produces
- Table `callback_requests`: `id uuid` primary key, `name text`, `phone text` (digits, `0123456789`), `email text`, `card_id` to `cards.id`, `visitor text`, `created_at timestamptz` default now, `announced_at timestamptz` nullable
- Table `contact_reveals`: `id serial`, `request_id uuid` (deliberately no foreign key), `login text`, `revealed_at timestamptz` default now
- Visitor pass: HS256 with `SESSION_SECRET`, issuer `bandingduit-web`, audience `bandingduit-visitor`, expiry required, `sub` = visitor hash, sent as `Authorization: Bearer`
- `readVisitor(authorization: string | null, config?: AdminConfig): Promise<string | null>`; the GraphQL context gains `visitor: string | null`
- `saveRequest(db: Db, visitor: string, input: unknown): Promise<{ saved: boolean; problems: Problem[] }>`
- `mutation requestCallback(input: CallbackInput!): CallbackResult!`; `input CallbackInput { id: ID! name: String! phone: String! email: String! cardSlug: String! }`; `type CallbackResult { saved: Boolean! problems: [Problem!]! }`. No pass gives `UNAUTHENTICATED`

| Field | Rule and message |
|---|---|
| id | a UUID; otherwise problem on field `''`: `Please reload the page and try again.` |
| name | 1 to 80 characters, same messages as other text fields |
| phone | Remove spaces, dashes, dots and brackets; replace a leading `/^\+?600?/` with `0`; must match `/^01\d{8,9}$/`. `Enter a Malaysian mobile number, such as 012-345 6789.` |
| email | trimmed, valid, at most 254. `Enter an email address, such as name@example.com.` |
| cardSlug | a card that is visible now. `Choose a card from the list.` |
| visitor limit | field `''`: `You have sent several requests already. Please try again in an hour.` |
| daily limit | field `''`: `This demo has received enough requests for today. Please try again tomorrow.` |

- [ ] **Step 1: Failing tests**

```ts
test('a request is saved', ...)          // saved true; row has phone '0123456789' and the card's id
test.each(['012-345 6789', '+60 12-345 6789', '60123456789', '+60 (0)12 345 6789'])
  ('%s is understood', ...)              // stored as 0123456789
test('an 11-digit number is kept', ...)  // '011-1234 5678' is stored as 01112345678
test.each(['12345', '03-1234 5678', '+65 9123 4567', '012345678901'])('%s is refused', ...)
test('all mistakes are reported at once', ...)  // empty name, bad phone, bad email, unknown card: 4 problems, no row
test('a hidden card cannot be chosen', ...)     // hide awan-lite: problem on cardSlug
test('sending the same form again updates it', ...) // same id, new email: 1 row, new email, also when the visitor is at the limit
test('the sixth request in an hour is refused', ...) // another visitor still succeeds; so does the first one 61 minutes later (move created_at)
test('ten at the same moment still give five', ...)
test('the 51st request of the day is refused', ...)
test('only the website can send requests', ...) // no pass, expired, wrong secret, owner session: UNAUTHENTICATED, no row
test('a visitor pass opens no admin door', ...) // adminCards with it: UNAUTHENTICATED
test('a failing database never logs personal details', ...)
  // add a constraint that refuses this one name, so that the insert itself fails (Postgres then
  // repeats the row in its error); spy on every console method: status 503, and the logs
  // contain neither '0123456789' nor the email nor the name
```

- [ ] **Step 2:** Run `npm test -w @bandingduit/api -- test/callback.test.ts`. Expected: fails, because `requestCallback` does not exist. (No Docker here? Start `/usr/lib/postgresql/16/bin/postgres` as a non-root user with a database `bandingduit_test`.)
- [ ] **Step 3:** Change `schema.ts`, run `npm run db:generate -w @bandingduit/api`, and check that the new SQL only creates the two tables and their constraints.
- [ ] **Step 4:** Implement. `saveRequest` works in one transaction that first takes `pg_advisory_xact_lock`, so simultaneous requests are counted one after another: known ID, update; else count, then insert. Catch database errors there and throw a new `Error` holding only the Postgres error code, with no `cause`.
- [ ] **Step 5:** All API tests pass. Commit.

### Task 2: Masked list, reveal and deleting

**Files:** Create `callback/{mask,samples}.ts`. Modify `callback/{repo,graphql}.ts`, `start.ts`. Test `apps/api/test/callback-admin.test.ts`, `test/mask.test.ts`.

**Interfaces:** Consumes Task 1's tables. Produces
- `maskPhone(phone: string): string`, `maskEmail(email: string): string`, `formatPhone(phone: string): string`
- `type CallbackRequest { id: ID! name: String! maskedPhone: String! maskedEmail: String! cardName: String! createdAt: String! announced: Boolean! reveals: [Reveal!]! }`, `type Reveal { login: String! at: String! }`; times are ISO strings
- `query callbackRequests: [CallbackRequest!]!`: newest first, at most 100
- `mutation revealContact(id: ID!): Contact`; `type Contact { phone: String! email: String! }`; null when the request is gone or `id` is not a UUID
- `mutation upkeep: Boolean!`: needs a visitor pass; deletes requests over 30 days old
- `deleteOldRequests(db: Db): Promise<void>`

- [ ] **Step 1: Failing tests**

```ts
expect(maskPhone('0123454567')).toBe('01X-XXX 4567');
expect(maskPhone('01112345678')).toBe('01X-XXXX 5678');
expect(maskEmail('aisyah@example.com')).toBe('a***@example.com');
expect(maskEmail('a@example.com')).toBe('a***@example.com');
expect(formatPhone('0123456789')).toBe('012-345 6789');
expect(formatPhone('01112345678')).toBe('011-1234 5678');

test('the owner sees requests masked', ...)   // the whole JSON answer lacks the full phone and email
test('the demo sees 3 samples and no visitor', ...) // with a real request saved: 3 rows, its name is absent
test('visitors and strangers see nothing', ...) // UNAUTHENTICATED, FORBIDDEN, for the list and the reveal
test('revealing returns the details and is recorded', ...) // '012-345 6789', full email; reveals [{ login: 'yuwei0410' }]
test('the demo cannot reveal', ...)           // FORBIDDEN for a sample id and a real id; contact_reveals is empty
test('nothing is revealed when the record cannot be written', ...) // drop contact_reveals: 503, no phone in the answer
test('a request 30 days old is gone', ...)    // 31 days: not listed, not revealed, deleted by upkeep; 29 days: kept
test('the reveal record outlives the request', ...)
```

- [ ] **Step 2:** Run and see them fail. Implement. The reveal writes its record and reads the contact in one transaction.
- [ ] **Step 3:** Samples: `Aisyah Demo`, `Wei Ming Demo`, `Kavitha Demo`, with `example.com` addresses, dated 1, 3 and 8 days before now; one is already announced and has a reveal by `demo-owner`.
- [ ] **Step 4:** `start.ts` calls `deleteOldRequests` after the seed. All API tests pass. Commit.

### Task 3: The Discord message

**Files:** Create `callback/announce.ts`. Modify `callback/graphql.ts`, `graphql.ts`, `server.ts`, `start.ts`, `render.yaml`, `.env.example`. Test `apps/api/test/announce.test.ts` (a small local HTTP server stands in for Discord).

**Interfaces:** Produces
- `readWebhookConfig(env: NodeJS.ProcessEnv): { url: string; secret: string } | undefined`: undefined, with one log line that prints neither value, unless `DISCORD_WEBHOOK_URL` starts with `https://discord.com/api/webhooks/` and `WEBHOOK_SECRET` has 32 characters or more
- `createAnnouncer(db: Db, config: WebhookConfig, pausesMs = [10_000, 60_000, 300_000]): Announcer`; `Announcer = { run(): Promise<void>; stop(): void }`
- `createApp(db: Db, admin?: AdminConfig, announcer?: Announcer): Server`
- Body `{ content, allowed_mentions: { parse: [] } }`. Headers `x-bandingduit-timestamp` (seconds) and `x-bandingduit-signature: sha256=<hex HMAC-SHA256 of "<timestamp>.<body>">`

Rules: `run()` calls wait for each other, so one message is never sent by two at once. It sends unannounced requests from the last 30 days, oldest first, sets `announced_at` after a 2xx answer, and stops at the first failure to try again after the next pause. After the last pause it waits for the next save, start or daily `upkeep`. There is no regular checking, which would keep the free database awake. Each try ends after 10 seconds. Logs hold the status only, never the address.

- [ ] **Step 1: Failing tests**

```ts
test('a saved request is announced without personal details', ...) // exact content; body lacks name, phone, email; announced true
test('the signature can be checked', ...)    // recompute it from the received body and timestamp
test('Discord being down does not affect the visitor', ...) // 500: saved true, announced false
test('a failed message is tried again', ...) // 429, then 204, pausesMs [10]: 2 calls, announced true
test('a message left from before a restart is sent', ...) // new announcer, run(): sent
test('daily upkeep sends what is waiting', ...)
test('two saves at once give one message each', ...)
test('without settings the form still works', ...) // no announcer: saved true
test('settings are checked and never printed', ...) // http://, another host, short secret: undefined
```

- [ ] **Step 2:** Run and see them fail. Implement. A save answers the visitor without waiting for Discord; `stop()` runs on `SIGTERM`.
- [ ] **Step 3:** `render.yaml`: `DISCORD_WEBHOOK_URL` with `sync: false`, `WEBHOOK_SECRET` with `generateValue: true`. All API tests pass. Commit.

### Task 4: The form on the website

**Files:** Create `lib/visitor.ts`, `app/request-callback/{page.tsx,actions.ts,thanks/page.tsx}`, `components/{SendForm,CallbackForm}.tsx`. Modify `lib/ask-api.ts`, `lib/admin-api.ts`, `components/EditForm.tsx`, `app/layout.tsx` (menu link `Request a callback`), `app/cards/[slug]/page.tsx`. Test `apps/web/test/callback.test.ts`.

**Interfaces:** Consumes `requestCallback` and the visitor pass from Task 1. Produces
- `changeOnce<T>(mutation: string, variables: Record<string, unknown>, options: RequestInit): Promise<T>` in `ask-api.ts`, moved out of `adminChange` with `NothingSentError`: wakes the API with the `viewer` question, then sends the change once. `adminChange` calls it
- `visitorPass(address: string | null): Promise<string>`: `sub` = first 22 characters of base64url HMAC-SHA256 of `visitor:<address>` with `SESSION_SECRET`; lasts 5 minutes; a missing address counts as `unknown`
- Server action `requestCallback(previous: FormState, form: FormData): Promise<FormState>`. The address is the first value of `x-forwarded-for`, which Vercel sets itself and visitors cannot fake
- `SendForm`: the shared part of `EditForm` (sending, keeping typed text, locking, messages), with props `send`, `values`, `readOnly`, `labels: { idle: string; busy: string }`, `children`

**Screens**
- `/request-callback`: the notice from Global Constraints, then `Name`, `Mobile number`, `Email`, `Card of interest`, and `Send` / `Sending…`. A slow Send shows `Waking up the service. This can take a minute.` as in admin. Hints use `012-345 6789` and `name@example.com`. Autofill is off, so browsers do not offer real details.
- `?card=awan-lite` preselects that card, read in the browser inside `Suspense` like `CompareTable`; an unknown card preselects nothing. Card pages link to it with `Request a callback about this card (demo)`.
- `/request-callback/thanks`: `Thank you. Your demo request was saved. Nobody will call you, and it is deleted after 30 days.`

| What happened | Message |
|---|---|
| Nothing was sent | `The service did not answer, so nothing was sent. Please try again.` |
| Sent, but no answer | `The service did not answer. Press Send again: your request is only saved once.` |
| Setting missing or pass refused | `The form is not available right now. The rest of the website works.` |

- [ ] **Step 1: Failing tests** (stubbed `fetch`, fake timers, as in `admin.test.ts`): success redirects to `/request-callback/thanks`; problems keep the typed values; each row of the table above; an API that answers 502 twice to `viewer` still gets the change, once; a 502 to the change is not repeated; the pass has audience `bandingduit-visitor`, and neither it nor any log contains the address, phone or email; the same address gives the same `sub` and another gives a different one; a form without an `id` gets a random one.
- [ ] **Step 2:** Run and see them fail. Implement. `CallbackForm` sets `id` with `crypto.randomUUID()` on the first Send and keeps it until the page changes.
- [ ] **Step 3:** `npm run build -w @bandingduit/web` lists `/request-callback` and its thanks page as static. All web tests pass, including stage 2's. Look at the form at 360 px and 1280 px. Commit.

### Task 5: Requests in admin, and daily upkeep

**Files:** Create `app/admin/requests/{page.tsx,actions.ts}`, `components/RevealButton.tsx`, `app/api/upkeep/route.ts`. Modify `app/admin/page.tsx` (link `Callback requests`), `vercel.json`, `globals.css`. Test `apps/web/test/requests.test.ts`.

**Interfaces:** Consumes `callbackRequests`, `revealContact`, `upkeep`, `changeOnce`, `visitorPass`. Produces
- Server action `reveal(id: string): Promise<{ contact?: { phone: string; email: string }; message?: string }>`
- `POST /api/upkeep`: 204, or 503 when the API did not answer; sets `maxDuration = 120`
- `vercel.json`: `"schedules": { "upkeep": { "schedule": "0 19 * * *", "path": "/api/upkeep" } }` (about 3 am in Malaysia)

**Screen** `/admin/requests`: per request the name, masked phone and email, card, time in `Asia/Kuala_Lumpur`, a `Not on Discord yet` tag when not announced, and each reveal as `Revealed by <login>, <time>`. The owner gets `Reveal phone and email` with the hint `Every reveal is recorded.` Revealed details live only in that open page and are gone after a refresh. An empty list says `No requests in the last 30 days.` Demo: `Demo admin: these are made-up samples. Phone and email stay masked.` and no button.

- [ ] **Step 1: Failing tests:** `reveal` returns the contact and sends the change once; null gives `This request no longer exists.`; an ended session gives `Your session has ended. Please sign in again.`; no answer gives `The service did not answer. The reveal may have been recorded. Please try again.`; nothing is logged that contains the contact; `POST /api/upkeep` sends `upkeep` with a pass and gives 503 on failure.
- [ ] **Step 2:** Run and see them fail. Implement. All pass.
- [ ] **Step 3:** Check on Vercel's documentation that Schedules are included in the Hobby plan at no cost. If not, stop and ask the owner. Commit.

### Task 6: Browser tests and instructions

**Files:** Create `e2e/callback.spec.ts`. Modify `e2e/admin.spec.ts` (move `signIn` to `e2e/session.ts`), `lighthouserc.json` (add `/request-callback`), `README.md`, `docs/deploy.md`, `CLAUDE.md`.

All tests that send a request run only against localhost. Each sets its own random `x-forwarded-for`, so repeated runs do not reach the visitor limit.

- [ ] **Step 1: Tests:** from a card page, the form opens with that card chosen; mistakes are marked and typed text stays; a corrected form reaches the thanks page; the owner sees that request masked, reveals it, and after a refresh sees it masked again with the reveal recorded; the demo sees 3 samples and no reveal button; the form shows both notices and fits 360 px; `?card=nope` opens a normal form.
- [ ] **Step 2:** Run the whole site here: all browser tests, and Lighthouse 90 or more on every listed page. Say which checks could only run in CI.
- [ ] **Step 3:** `README.md`: what is new, the Discord arrow in the diagram, why masking lives in the API, and that Discord ignores the signature. `docs/deploy.md`: a "Turn on Discord messages" section with Task 7's steps, and what to do if the Discord address leaks (delete the webhook, make a new one). `CLAUDE.md`: never log database errors from `callback_requests`; the demo admin only ever sees `samples.ts`; `/request-callback` and `/api/upkeep` read no cookies.
- [ ] **Step 4:** Commit and push. One fresh review of the whole branch, privacy first. Fix what it finds. Ask the owner before opening a pull request.

### Task 7: Switch it on (needs the owner)

Merging first is safe. It adds the two tables, and the form works at once because `SESSION_SECRET` is already set. Requests are saved without Discord messages until Step 2; the waiting messages are then sent.

- [ ] **Step 1 (owner):** In Discord, make a server just for yourself. In a channel's settings choose **Integrations**, **Webhooks**, **New Webhook**, then **Copy Webhook URL**. Anyone with this address can post there, so treat it like a password.
- [ ] **Step 2 (owner):** In Render, `bandingduit-api`, **Environment**: add `DISCORD_WEBHOOK_URL` with that address. (Render does not ask for new secrets on a service that already exists.) Check that `WEBHOOK_SECRET` is there; if not, add 50 random letters and digits. Save and deploy.
- [ ] **Step 3 (owner):** Send one request with made-up details on the live site, see the Discord message, then reveal it in Admin.
- [ ] **Step 4:** Check on the live site: the demo admin shows only the samples; the `upkeep` schedule is listed in Vercel, and its first run succeeded the next day; the stage 1 and 2 browser tests still pass. Record the results in `docs/deploy.md`.
