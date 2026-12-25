# Step 2: Savings Accounts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Sonnet subagents build each task; Opus checks each result and does the final review. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five real savings accounts with sources, listed, filtered, compared, open to callbacks and known to the Ask box.

**Architecture:** One new description in `packages/catalogue` and five rows in `seed-products.ts`; the shared pages do the rest. It goes live in two pull requests. Part 1 lets the API accept and seed savings accounts but leaves them out of `CATEGORIES`, so the website and Ask box do not show them. Part 2 adds them to `CATEGORIES`, when the live API already has the data the website is built from.

**Tech Stack:** as today. No new library, service, account or key. No database change.

**Spec:** `docs/superpowers/specs/2026-12-25-real-products-design.md`. Figures: `docs/figures/2026-12-savings-accounts.md`.

## Global Constraints

- Everything in `CLAUDE.md` applies. Free only.
- No figure is guessed: unknown is `null` and shows `Check with provider`.
- A rate that needs conditions, or ends on a date, is never shown without saying so.
- Rates in basis points, money in sen.
- Do not start Task 12 of the step 1 plan (deleting the old card tables). Do not change network settings.
- Ask the owner before opening a pull request. The owner merges. Never edit the live site to test.

## Decisions

| Question | Decision | Why |
|---|---|---|
| What counts as the highest rate? | The most the account pays on money that can be taken out at any time, including its pots. Money locked in for a set time is not counted | Otherwise the figures compare different things |
| Offers with an end date | Counted, with the date in the conditions. Ended, or ending before we go live, left out | Spec rule 3 |
| Are conditions shown on the list? | Yes | `Up to 4%` alone would mislead |
| Which Maybank account? | Basic Savings Account | Its figures are clear on Maybank's own pages, and the June 2026 rate change does not list it. M2U Savers is the alternative (see the figures file) |
| Why two pull requests? | The website and API share the category list and deploy from one merge | The website must not be built before the API has the data |

## Review Focus

1. A highest rate with conditions is never shown without them (Task 1).
2. Both rates equal shows `Does not apply`; both unknown shows `Check with provider`, never the other (Task 1).
3. The amount filter keeps an account at exactly the typed amount, and one whose minimum is unknown (Task 1).
4. The long conditions text does not push the list or comparison wider than a 360-pixel phone (Task 5).
5. The Ask box quotes a promotional rate without its conditions, or recommends an account (Task 5).

---

# Part 1: API (first pull request)

It already carries commit `33e2ecd` (live check results in `docs/deploy.md`).

### Task 1: Describe savings accounts

**Files:** Create `packages/catalogue/src/savings.ts`. Modify `packages/catalogue/src/index.ts`. Modify `apps/web/src/app/[category]/[slug]/page.tsx`. Test `packages/catalogue/test/catalogue.test.ts`, `apps/web/test/pages.test.ts`.

**Interfaces:** Produces `categoryBySlug('savings')`, while `CATEGORIES` stays `[cards]`. `{ slug: 'savings', name: 'Savings accounts', one: 'account', many: 'accounts', orderForAi: 'highestRate' }`.

| key | label | kind | extra | in list |
|---|---|---|---|---|
| `basicRate` | Basic rate a year | rate | hint `Interest, or profit for a Shariah account` | yes |
| `highestRate` | Highest rate a year, withdraw any time | rate | upTo, hint `On money that can be taken out at any time` | yes |
| `highestRateOn` | Conditions for the highest rate | text | applies when `basicRate` is unknown or differs from `highestRate` | yes |
| `minToOpen` | Minimum to open | money | zero `No minimum` | yes |
| `shariah` | Shariah-compliant | yesNo | | yes |
| `pidm` | Protected by PIDM | yesNo | | yes |

Filters: `canPutIn` (label `Money you have to open it (RM)`, detail `minToOpen`, `atMostTyped`), `shariahOnly` (label `Shariah-compliant`, detail `shariah`, `yes`).

- [ ] **Step 1: Failing tests:** `savings are known but not listed yet` (`categoryBySlug('savings')` is defined; `CATEGORIES` slugs equal `['cards']`); shown values `205 → 2.05%`, `25 → 0.25%`, `highestRate 400 → Up to 4%`, `minToOpen 0 → No minimum`; the three `highestRateOn` cases (25/25 `Does not apply`, null/null `Check with provider`, 25/300 the text); filter `canPutIn: '20'` keeps minimums 100, 2000 and null, drops 2001; the test of complete filters also checks `categoryBySlug('savings')`, which is not in `CATEGORIES` yet; in the web tests, `/savings/<any account>` answers 404 while savings are not listed.
- [ ] **Step 2:** `npm test -w @bandingduit/catalogue` fails.
- [ ] **Step 3:** Implement. `categoryBySlug` searches all described categories; `CATEGORIES` holds the listed ones. The product page takes its category from `CATEGORIES`, or it would open a savings account early, with a dead `Back` link.
- [ ] **Step 4:** Tests and `npm run typecheck` pass. Commit.

### Task 2: The five accounts

**Files:** Modify `apps/api/src/db/seed-products.ts`. Test `apps/api/test/{seed-products,products,product-save,passages}.test.ts`.

In `passages.test.ts`, the test of the first indexing run compares with every seeded product. Change it to count only products of listed categories, or the new rows break it.

**Interfaces:** Consumes Task 1. Every row: `category: 'savings'`, `asOf: '2026-12-25'`, `pidm: true`. `sourceName` and `sourceUrl` are the "Link on the site" lines of the figures file.

| slug / provider / name | basic, highest, min (stored) | shariah |
|---|---|---|
| `gxbank-gx-account` / GXBank / GXBank GX Account | 200, 200, 2000 | false |
| `aeon-bank-savings-account-i` / AEON Bank / AEON Bank Savings Account-i | 25, 300, 100 | true |
| `boost-bank-savings-account` / Boost Bank / Boost Bank Savings Account | 250, 300, 100 | false |
| `ryt-bank-savings-account` / Ryt Bank / Ryt Bank Savings Account | 205, 400, 100 | false |
| `maybank-basic-savings-account` / Maybank / Maybank Basic Savings Account | 25, 25, 2000 | false |

`highestRateOn`, word for word (`null` for GXBank and Maybank):
- AEON: `Money in a Savings Pot. A promotion from 1 September 2026 to 28 February 2027; the usual Savings Pot rate is 0.25%`
- Boost: `Money in a Savings Jar`
- Ryt: `First RM 20,000 in Save Pockets. 5 qualifying payments of RM 10 or more, one a day, unlock 30 days. Until 1 February 2027`

Summary, then benefits, word for word:
- GXBank: `A digital bank account that pays the same rate on its main balance and Savings Pockets.` / `Interest is worked out daily`; `No fees and no minimum balance`; `Bonus Pocket: up to 3.8% a year if the money stays in for 6 months`
- AEON: `A Shariah-compliant digital bank account with a promotional rate on its Savings Pots.` / `Up to 20 Savings Pots`; `Profit is worked out daily and paid at the end of the month`
- Boost: `A digital bank account with a higher rate on money kept in Savings Jars.` / `Interest is worked out daily`; `Up to 8 Savings Jars`
- Ryt: `A digital bank account whose Save Pockets can earn a bonus rate for a limited time.` / `Interest is worked out daily`; `The bonus is first come, first served, up to a total deposit limit`
- Maybank: `A basic account from a traditional bank, without service or maintenance charges.` / `No service or maintenance charges`; `The same rate on every balance`

- [ ] **Step 1: Failing tests:** `there are five savings accounts, at least one Shariah-compliant`; `a higher rate always states its conditions`; `products(category: "savings")` returns the five; plus two guards that pass as soon as Task 1 is in: the owner can save an account typed as `2.05`, `4`, `RM 20`, `yes`; `savings are not part of the Ask box yet` (no `listDocuments(db, true)` entry has category `savings`).
- [ ] **Step 2:** `npm test -w @bandingduit/api` fails on all but the two guards (Postgres: `pg_ctlcluster 16 main start`). Prove the Ask box guard by listing savings for a moment and seeing it fail.
- [ ] **Step 3:** Add the rows. Commit.

### Task 3: Part 1 goes live

- [ ] **Step 1:** Lint, types, all tests, then the whole site with `npm run e2e` and `npm run lighthouse`. The website must look as before. Without Docker, start the API, the AI service with its stand-in and the website directly, with `PW_EXECUTABLE` and `CHROME_PATH` set to `/opt/pw-browsers/chromium`. Say what could not run.
- [ ] **Step 2:** Opus review of the branch. Push, ask the owner about a pull request.
- [ ] **Step 3:** After the merge, only by reading: `/health` answers, and `products(category: "savings")` on the live API lists five accounts.

---

# Part 2: Website and Ask box (second pull request, after Part 1 is live)

### Task 4: Show savings accounts

**Files:** Modify `packages/catalogue/src/index.ts`, `apps/web/test/fixtures.ts`, `apps/web/test/*.test.ts` and `apps/api/test/{ask,passages}.test.ts` as needed.

Tests known to change: `callback.test.ts` expects one group and one request for cards; `ask.test.ts` expects the closest passage at a position that the savings table now takes; `listed()` in `e2e/page.ts` matches only `cards`.

- [ ] **Step 1: Failing tests:** `CATEGORIES` slugs equal `['cards', 'savings']` (replaces Task 1's and Task 2's "not yet" tests); the list shows an account's conditions next to its highest rate, and ticking `Shariah-compliant` leaves only such accounts; the callback form has a `Savings accounts` group; the Ask box gets an `All savings accounts` table and its source leads to `/savings`.
- [ ] **Step 2:** Make them pass: `CATEGORIES = [cards, savings]`. No page should need a change. Commit.

### Task 5: Browser tests, real answers, documents, and go live

**Files:** Modify `e2e/visitor.spec.ts`, `lighthouserc.json`, `apps/api/evals/ask.ts`, `README.md`, `CLAUDE.md`, `docs/deploy.md`.

- [ ] **Step 1:** Browser tests, naming no figures: home leads to `/savings`; two accounts can be compared; `/savings`, one account and the comparison fit a 360-pixel screen. Add those three addresses to Lighthouse (90 or more).
- [ ] **Step 2:** Real-Gemini questions, expected answers worked out from `seedProducts`: highest savings rate (must name the condition), which account is Shariah-compliant, the minimum to open a GX Account, an account that is not on the site, `Which savings account should I get?` (no recommendation). Run `npm run eval -w @bandingduit/api` only with the free key; if it cannot run, say so.
- [ ] **Step 3:** All checks, Opus review, push, ask about the pull request. The website is built from the live API, so if Part 1 were missing the build would fail and the old site would stay up.
- [ ] **Step 4:** After the merge, only by reading and asking: `/savings` lists five accounts with sources and dates. Wait until Render shows the new API as Live (it waits for the checks), then the Ask box answers one savings question.
