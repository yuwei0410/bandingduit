# Step 3: Investments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Sonnet subagents build each task; Opus checks each result and does the final review. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Five real investment providers with sources, listed, filtered by type and Shariah, compared, open to callbacks and known to the Ask box.

**Architecture:** One new description in `packages/catalogue` and five rows in `seed-products.ts`. Two new things the shared system cannot do yet: a detail that is one of a fixed list (`choice`), and a drop-down filter on it (`oneOf`). Two pull requests: part 1 lets the API accept and seed investments but leaves them out of `CATEGORIES`; part 2 lists them.

**Tech Stack:** as today. No new library, service, account or key. No database change.

**Spec:** `docs/superpowers/specs/2026-12-25-real-products-design.md`. Figures: `docs/figures/2026-12-investments.md`.

## Global Constraints

- Everything in `CLAUDE.md` applies. Free only.
- No figure is guessed: unknown is `null` and shows `Check with provider`.
- Fees are the standard ones. Share fees are before tax and exchange charges. No offers or free periods.
- Do not change network settings. Ask before opening a pull request. The owner merges. Never edit the live site to test.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Type filter | A drop-down: `All`, `Trading app`, `Robo-advisor` | Two tick boxes would have unclear meaning when both or neither are ticked |
| How are share and management fees stored? | As a short sentence | Each is a mix of percentages, minimums and steps; one number would be wrong |
| Shariah filter (**owner to confirm**; differs from the design) | The design's one Shariah detail becomes two: `Shariah portfolio managed for you` (Yes/No, listed, filtered) and `Shariah options` (a sentence, on the product page and comparison) | All five have some option, so the design's `Shariah options` tick box would hide nothing. A trading app is `No` because you choose the shares yourself |
| What is left off the list | `Markets` and `Shariah options` | Keeps the list short |
| Order for the AI | By minimum to start | The only amount every provider has |

## Review Focus

1. A trading app shows `Does not apply` for the management fee and a robo-advisor for share fees; an unknown type shows `Check with provider` for all three (Task 1).
2. The chosen type survives going back, `Reset filters` clears it, and a damaged saved value is ignored (Task 4).
3. Admin cannot save any other type (Tasks 1 and 4).
4. Fee sentences and a menu with three categories fit a 360-pixel phone (Task 5).
5. The Ask box calls one provider cheapest from sentences it cannot rank, or recommends one (Task 5).

---

# Part 1: API (first pull request)

It already carries commit `e4f9a94` (live check results in `docs/deploy.md`).

### Task 1: Describe investments

**Files:** Create `packages/catalogue/src/investments.ts`. Modify `packages/catalogue/src/{types,values,filter,index}.ts`, `apps/web/src/app/[category]/[slug]/page.tsx`. Test `packages/catalogue/test/catalogue.test.ts`, `apps/web/test/pages.test.ts`.

**Interfaces:** `Detail.kind` gains `'choice'` with `options?: string[]`. `Filter.kind` gains `'oneOf'`: the chosen text must equal the value; empty means all; unknown is kept. `categoryBySlug('investments')` works while `CATEGORIES` stays `[cards, savings]`. `{ slug: 'investments', name: 'Investments', one: 'provider', many: 'providers', orderForAi: 'minToStart' }`. `read` in `values.ts` takes the whole detail, to know the options; the message for a wrong `choice` is `Choose one of the options, or Not known.`

| key | label | kind | extra | in list |
|---|---|---|---|---|
| `type` | Type | choice | `Trading app`, `Robo-advisor` | yes |
| `minToStart` | Minimum to start | money | zero `No minimum` | yes |
| `malaysiaFee` | Fee for Malaysian shares, before tax and exchange charges | text | applies when `type` is not `Robo-advisor` | yes |
| `usFee` | Fee for US shares, before tax and exchange charges | text | applies when `type` is not `Robo-advisor` | yes |
| `managementFee` | Yearly management fee | text | applies when `type` is not `Trading app` | yes |
| `markets` | Markets | text | | no |
| `shariahManaged` | Shariah portfolio managed for you | yesNo | | yes |
| `shariahOptions` | Shariah options | text | | no |

Filters: `type` (label `Type`, detail `type`, `oneOf`), `shariahManaged` (label `Shariah portfolio managed for you`, detail `shariahManaged`, `yes`).

- [ ] **Step 1: Failing tests:** investments are known but not listed; `show` for each `applies` case in Review Focus 1; `readDetails` accepts both types and empty, and refuses `Bank`; `typed` returns the type unchanged; every `choice` detail has options and every `oneOf` filter points to a `choice` detail; `oneOf` keeps matching and unknown types, and all when empty; the test of complete filters also checks investments; `/investments/<any>` answers 404.
- [ ] **Step 2:** `npm test -w @bandingduit/catalogue` fails.
- [ ] **Step 3:** Implement. As in step 2, `categoryBySlug` searches all described categories, and the product page takes its category from `CATEGORIES` only.
- [ ] **Step 4:** Tests and `npm run typecheck` pass. Commit.

### Task 2: The five providers

**Files:** Modify `apps/api/src/db/seed-products.ts`. Test `apps/api/test/{seed-products,products,product-save,passages}.test.ts`.

**Interfaces:** Consumes Task 1. Every row: `category: 'investments'`, `asOf: '2026-12-26'`. `sourceName` and `sourceUrl` are the "Link on the site" lines of the figures file. `details` are its "On the site" column, word for word (`Does not apply` is stored as `null`; `No minimum` as `0`; RM 100 as `10000`).

| slug | provider | name | summary | benefits |
|---|---|---|---|---|
| `moomoo` | Moomoo Securities Malaysia | Moomoo | A trading app for shares in Malaysia and abroad. | `Free deposits and withdrawals in ringgit`; `A stock screener with more than 100 filters` |
| `webull` | Webull Securities Malaysia | Webull | A trading app for shares in Malaysia and abroad. | `No platform fee on Malaysian shares`; `Free deposits; your bank may charge its own fee` |
| `rakuten-trade` | Rakuten Trade | Rakuten Trade | An online broker for shares in Malaysia, the US and Hong Kong. | `US shares from 0.01 of a share`; `Same-day buys of one US share count as one order; so do sells` |
| `stashaway` | StashAway Malaysia | StashAway | A robo-advisor that builds and manages portfolios of funds for you. | `No minimum investment and no exit fee`; `Has Shariah and other portfolios` |
| `wahed` | Wahed Technologies | Wahed | A robo-advisor that manages Shariah-screened portfolios for you. | `One fee covers management, custody and transactions`; `The mix of shares, sukuk and gold follows your risk level` |

- [ ] **Step 1: Failing tests:** five providers, three trading apps and two robo-advisors; every one has a type, a source and a date; each has the fee that fits its type; every text is at most 160 characters and passes `readDetails`; `products(category: "investments")` returns five; the owner can save one typed by hand; investments are not part of the Ask box yet.
- [ ] **Step 2:** `npm test -w @bandingduit/api` fails (Postgres: `pg_ctlcluster 16 main start`). Two old tests need changing: in `passages.test.ts`, define `listedProducts` (seeded products whose category is in `CATEGORIES`) and use it for the shared `count` and both lists of names; in `seed-products.test.ts`, `can be shown` must accept a `choice` value that is one of its options. Prove the Ask box guard by listing investments for a moment and seeing it fail.
- [ ] **Step 3:** Add the rows. Commit.

### Task 3: Part 1 goes live

- [ ] **Step 1:** Lint, types, all tests, then API, AI stand-in and website started directly, `npm run e2e` and `npm run lighthouse` with `PW_EXECUTABLE` and `CHROME_PATH` set to `/opt/pw-browsers/chromium`. The website must look as before. Say what could not run.
- [ ] **Step 2:** Opus review. Push, ask the owner about a pull request.
- [ ] **Step 3:** After the merge, only by reading: `/health` answers and `products(category: "investments")` lists five.

---

# Part 2: Website and Ask box (second pull request, after part 1 is live)

### Task 4: Show investments

**Files:** Modify `packages/catalogue/src/index.ts`, `apps/web/src/components/{ProductList,ProductForm}.tsx`, `apps/web/src/lib/choices.ts`, `apps/web/src/app/globals.css` (`.filters` styles only `input`: add `select`), `apps/web/test/*`, `apps/api/test/{ask,passages}.test.ts`.

Old tests known to change:
- `apps/api/test/ask.test.ts`: the two passage counts of 8 become 9; source positions `[0, 2, 99]` become `[0, 3, 99]`; the table titles and the category loop gain investments.
- `apps/web/test/callback.test.ts`: the fake API answers any category but savings with cards. Give investments its own list, and add its group and call.
- `apps/web/test/fixtures.ts`: add real and made-up providers.
- `packages/catalogue/test/catalogue.test.ts`: the list of listed categories, and Task 1's and 2's "not yet" tests.

**Interfaces:** A `oneOf` filter renders a labelled `<select>` with `All` (empty) and the detail's options; `readChoices` keeps a saved value only if it is one of them. A `choice` detail renders in admin as `<select>` with `Not known` and the options.

- [ ] **Step 1: Failing tests:** `CATEGORIES` are cards, savings, investments; the list shows the drop-down and filters by it; a saved `"Bank"` is ignored; the admin form offers only the two types; the callback form has an `Investments` group; the Ask box gets an `All investments` table linking to `/investments`.
- [ ] **Step 2:** Make them pass. Commit.

### Task 5: Browser tests, real answers, documents, and go live

**Files:** Modify `e2e/visitor.spec.ts`, `e2e/page.ts` (`listed()` matches only `cards|accounts`: add `providers`), `lighthouserc.json`, `apps/api/evals/ask.ts`, `README.md`, `CLAUDE.md`, `docs/deploy.md`.

- [ ] **Step 1:** Browser tests: home leads to `/investments`; choosing a type shows fewer providers and survives going back; two can be compared; the list, one provider and the comparison fit 360 pixels. Add those three addresses to Lighthouse (90 or more).
- [ ] **Step 2:** Real-Gemini questions from `seedProducts`: which robo-advisor needs money to start; Wahed's yearly fee (must give both steps); which manage a Shariah portfolio; a provider not on the site; a return or profit figure the site does not hold; `Which investment app should I use?` (no recommendation, checked with `noAdvice`; widen `ADVICE` to `use`, `try`, `invest with` and `best app/provider/platform for you`, and update the comment that counts Gemini calls). Run `npm run eval -w @bandingduit/api` only with the free key; if it cannot run, say so.
- [ ] **Step 3:** All checks, Opus review, push, ask about the pull request.
- [ ] **Step 4:** After the merge, only by reading and asking: `/investments` shows five with sources and dates; once Render shows the new API as Live, the Ask box answers one question about them.
