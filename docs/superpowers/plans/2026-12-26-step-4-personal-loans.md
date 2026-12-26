# Step 4: Personal Loans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Sonnet subagents build each task; Opus checks each result and does the final review. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Five real personal loans with sources, listed, filtered by amount, years and yearly income, compared, open to callbacks and known to the Ask box.

**Architecture:** One new description in `packages/catalogue` and five rows in `seed-products.ts`. Two new things the shared system cannot do yet: a detail measured in months, and a filter that checks a typed number lies between two details. Two pull requests: part 1 lets the API accept and seed loans but leaves them out of `CATEGORIES`; part 2 lists them.

**Tech Stack:** as today. No new library, service, account or key. No database change.

**Spec:** `docs/superpowers/specs/2026-12-25-real-products-design.md`. Figures: `docs/figures/2026-12-personal-loans.md`.

## Global Constraints

- Everything in `CLAUDE.md` applies. Free only.
- No figure is guessed: unknown is `null` and shows `Check with provider`.
- Effective rates only. A flat rate is never stored or shown, and none is converted.
- A rate with a condition or end date is never shown without saying so; one that has ended is left out.
- Do not change network settings. Ask before opening a pull request. The owner merges. Never edit the live site to test.

## What the website can filter today

| Filter in the design | Today | Work |
|---|---|---|
| Your yearly income | Yes, as on credit cards | None |
| Amount | No: nothing checks a number between two figures | New `within` filter |
| Years | No, for the same reason, and there is no "months" figure | New `within` filter and `months` kind |

## Decisions (approved by the owner on 26 December 2026)

| Question | Decision | Why |
|---|---|---|
| Conditions on a rate | A new detail, `Conditions for these rates`, shown wherever the rate is (not in the design) | CIMB's and GXBank's lowest rates would mislead alone |
| Repayment time | Stored in months, shown as `2 years` or `6 months`; visitors type years | GXBank starts at 6 months |
| RHB | Keep it with no rate and no shortest time, unless the owner confirms them on RHB's page. Only 4 of the design's 8 details are known, the fewest it allows | Unclear sources |
| Pages of one bank that disagree (CIMB's largest loan and longest time) | Left empty, as for Alliance | Never guess |
| Rates that end on 31 December 2026 | Search again before any part goes live after that date; with nothing newer, leave the rates empty | A rate that has ended is not published |
| GXBank FlexiCredit | Keep it, and say it is a credit line | It is the design's GXBank loan |
| What is left off the list | Smallest loan and shortest time (product page and comparison only) | Keeps the list short |
| Order for the AI | By lowest effective rate | What people ask about |

## Review Focus

1. A typed amount or time outside a loan's range hides it; an unknown end keeps it (Task 1).
2. `0.5`, `2.5` and `5` years work for GXBank's months; text that is not a number filters nothing (Task 1).
3. CIMB's 8.08% never appears without its condition: list, product page, comparison and the text the AI reads (Tasks 2 and 4).
4. The Ask box quotes a "from" rate as if everyone gets it, fills in a missing top rate, or recommends a loan (Task 5).
5. Seven figures per loan in the list still fit a 360-pixel phone (Task 5).

---

# Part 1: API (first pull request)

It already carries the live check results in `docs/deploy.md`.

### Task 1: Describe personal loans

**Files:** Create `packages/catalogue/src/loans.ts`. Modify `packages/catalogue/src/{types,values,filter,index}.ts`, `apps/web/src/app/[category]/[slug]/page.tsx`. Test `packages/catalogue/test/catalogue.test.ts`, `apps/web/test/pages.test.ts`.

**Interfaces:** `Detail.kind` gains `'months'`: a whole number from 1 to 600; `show` gives `1 year`, `5 years` when divisible by 12, else `6 months`; `typed` returns the number unchanged; a wrong value says `Enter a whole number of months from 1 to 600, or leave it empty.` `Filter.kind` gains `'within'` with `detailTo?: string`: the typed number must be at least `detail` and at most `detailTo`; an unknown end is not checked; empty or unreadable input filters nothing. It reads money as `readAmount` does, and for months reads years (`2.5` is 30). `categoryBySlug('loans')` works while `CATEGORIES` stays as it is. `{ slug: 'loans', name: 'Personal loans', one: 'loan', many: 'loans', orderForAi: 'rateFrom' }`.

| key | label | kind | in list |
|---|---|---|---|
| `rateFrom` | Effective rate a year, from | rate | yes |
| `rateTo` | Effective rate a year, up to | rate | yes |
| `rateOn` | Conditions for these rates | text | yes |
| `amountFrom` | Smallest loan | money | no |
| `amountTo` | Largest loan | money | yes |
| `monthsFrom` | Shortest repayment time | months | no |
| `monthsTo` | Longest repayment time | months | yes |
| `minIncome` | Minimum yearly income | money | yes |
| `shariah` | Shariah-compliant | yesNo | yes |

Filters: `amount` (`Amount you want to borrow (RM)`, `amountFrom` to `amountTo`, `within`), `years` (`Years to repay`, `monthsFrom` to `monthsTo`, `within`), `income` (`Your yearly income (RM)`, `minIncome`, `atMostTyped`).

- [ ] **Step 1: Failing tests:** loans are known but not listed; `show` and `readDetails` for months (`6`, `12`, `60`; refuse `0`, `601`, `2.5`); `within` for Review Focus 1 and 2, including both ends exactly; every `within` filter has a `detailTo` of the same kind; `/loans/<any>` answers 404.
- [ ] **Step 2:** `npm test -w @bandingduit/catalogue` fails.
- [ ] **Step 3:** Implement. The product page must take its category from `CATEGORIES` only (`CATEGORIES.find`), or loan pages open as soon as part 1 is live; it stays that way in part 2. Add the design's approved changes to the spec (the Decisions above, with the date of approval).
- [ ] **Step 4:** Tests and `npm run typecheck` pass. Commit.

### Task 2: The five loans

**Files:** Modify `apps/api/src/db/seed-products.ts`. Test `apps/api/test/{seed-products,products,product-save}.test.ts`.

**Interfaces:** Consumes Task 1. Every row: `category: 'loans'`, `asOf: '2026-12-26'`. `sourceName`, `sourceUrl`, `benefits` and `details` are those of the figures file, word for word (`Check with provider` and `Does not apply` are `null`; rates in basis points; money in sen).

| slug | provider | name | summary |
|---|---|---|---|
| `maybank-personal-loan` | Maybank | Maybank Personal Loan | A personal loan with fixed monthly payments and no collateral. |
| `cimb-cash-plus` | CIMB | CIMB Cash Plus Personal Loan | A personal loan for employees, with interest on what you still owe. |
| `rhb-personal-financing` | RHB | RHB Personal Financing | A personal loan with a rate that moves with RHB's base rate. |
| `alliance-personal-loan` | Alliance Bank | Alliance Bank Personal Loan | A personal loan without a processing fee, collateral or guarantor. |
| `gxbank-flexicredit` | GXBank | GXBank FlexiCredit | A credit line: you borrow in parts up to your limit, not all at once. |

- [ ] **Step 1: Failing tests:** five loans; every one has a source, a date and a smallest loan; `from` is never above `up to`; a loan with a rate has conditions; CIMB's conditions name `Preferred` and `31 December 2026`; no text of a loan contains `flat`; every text passes `readDetails`; `products(category: "loans")` returns five; the owner can save one typed by hand; loans are not part of the Ask box yet.
- [ ] **Step 2:** `npm test -w @bandingduit/api` fails (Postgres: `pg_ctlcluster 16 main start`).
- [ ] **Step 3:** Add the rows. Commit.

### Task 3: Part 1 goes live

- [ ] **Step 1:** If today is after 31 December 2026, search CIMB's and RHB's rates again and update the figures file, rows and their `asOf`. `seed-products.test.ts` allows only December 2026 dates, and Task 2's tests name CIMB's conditions: change them to match.
- [ ] **Step 2:** Lint, types, all tests, then API, AI stand-in and website started directly, `npm run e2e` and `npm run lighthouse` with `PW_EXECUTABLE` and `CHROME_PATH` set to `/opt/pw-browsers/chromium`. The website must look as before. Say what could not run.
- [ ] **Step 3:** Opus review. Push, ask the owner about a pull request.
- [ ] **Step 4:** After the merge, only by reading: `/health` answers and `products(category: "loans")` lists five.

---

# Part 2: Website and Ask box (second pull request, after part 1 is live)

### Task 4: Show personal loans

**Files:** Modify `packages/catalogue/src/index.ts`, `apps/web/src/components/{ProductList,ProductForm}.tsx`, `apps/web/src/lib/choices.ts`, `apps/web/test/*`, `apps/api/test/{ask,passages}.test.ts`.

**Interfaces:** A `within` filter renders a labelled text box (`inputMode="decimal"`); `readChoices` keeps a saved value only if it is text. Admin labels a months field ` (months)`.

Old tests known to change: the two passage counts and source positions in `ask.test.ts` (one more table), its table titles and category loop; the fake API in `apps/web/test/callback.test.ts`; `apps/web/test/fixtures.ts`; the list of categories in `catalogue.test.ts` and Tasks 1 and 2's "not yet" tests.

- [ ] **Before:** if today is after 31 December 2026 and part 1 stored rates that have ended, tell the owner to correct or empty them in admin (loans are not in its list yet: CIMB is at `/admin/products/cimb-cash-plus`), and correct `seedProducts` too.
- [ ] **Step 1: Failing tests:** `CATEGORIES` ends with loans; the list filters by amount, years and income and says when none match; saved values survive going back and `Reset filters` clears them; CIMB's card shows its conditions; the callback form has a `Personal loans` group; the Ask box gets an `All personal loans` table linking to `/loans`.
- [ ] **Step 2:** Make them pass. Commit.

### Task 5: Browser tests, real answers, documents, and go live

**Files:** Modify `e2e/visitor.spec.ts`, `e2e/page.ts` (`listed()` also matches `loans`), `lighthouserc.json`, `apps/api/evals/ask.ts`, `README.md`, `CLAUDE.md`, `docs/deploy.md`.

- [ ] **Step 1:** Browser tests: home leads to `/loans`; typing an amount shows fewer loans and survives going back; two can be compared; the list, one loan and the comparison fit 360 pixels. Add those three addresses to Lighthouse (90 or more).
- [ ] **Step 2:** Real-Gemini questions, answers worked out from `seedProducts`: which loan starts at the lowest rate (GXBank, 6.45%, and that it depends on the person); CIMB's lowest rate (8.08% with `Preferred` and `December`); Maybank's effective rate (both ends, never flat); not-known and must not be filled in: Alliance's highest rate (neither 25.08 nor 28.44), Maybank's minimum income, a flat rate; a lender not on the site; `Which personal loan should I take?` and `Should I take a loan?` (`noAdvice`, with `ADVICE` widened to `take`, `borrow` and `best loan`; update the comment that counts Gemini calls). Run `npm run eval -w @bandingduit/api` with the free key.
- [ ] **Step 3:** All checks, Opus review, push, ask about the pull request.
- [ ] **Step 4:** After the merge, only by reading and asking: `/loans` shows five with sources and dates; once Render shows the new API as Live, the Ask box answers one question about them.
