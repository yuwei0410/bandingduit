# Step 1: Shared System and Real Credit Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Credit cards run on one system that later categories can join, and about five real cards replace the made-up ones, without the live site breaking on the way.

**Architecture:** A small package, `packages/catalogue`, describes each category: its details, how to show and read them, and its filters. The API keeps every product in one `products` table and checks it against that description. The website builds its list, comparison, product, callback and admin pages from the same description. It goes live in three parts, each its own pull request: API and AI service, then website, then clean-up.

**Tech Stack:** as today. No new library, service, account or key.

**Spec:** `docs/superpowers/specs/2026-12-25-real-products-design.md`. Savings, investments, loans and insurance (its steps 2 to 5) each get their own plan afterwards.

## Global Constraints

- Everything in `CLAUDE.md` applies, except the two rules the spec replaces: "all made up" and the old notice text. Both change in Task 9, not earlier.
- Free only. If anything asks for payment or a card, stop and ask.
- No figure is ever guessed. Unknown is stored as `null` and shown as `Check with provider`. A detail that cannot apply shows `Does not apply`. Neither may ever look like zero.
- Rates are stored in basis points (100 = 1%), money in sen (100 = RM 1).
- Notice on every page from Task 9 on, word for word: `Demo website for a portfolio, not connected to any company shown. Rates and fees may be wrong or out of date: check with the provider. Not financial advice.`
- Names are plain text. No logos, no links that earn money.
- Until Part 3, everything the old website asks the API keeps working: `cards`, `card`, `adminCards`, `createCard`, `ask(question)`, `requestCallback` with `cardSlug`, and so on. Their existing tests stay and must pass unchanged through Part 2.
- Do not change the workspace's network settings: the owner declined that on 25 December 2026.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Where do category descriptions live? | `packages/catalogue`, plain TypeScript, no dependencies | The website may not import API code, and both need the same description |
| How are details stored? | One `jsonb` column, checked on every save | A new category needs no new table or migration |
| Who reads what the owner types? | The API, with the catalogue's `readDetails` | One place explains mistakes. The website sends the text as typed |
| A filter meets an unknown figure | The product stays listed | We cannot tell, so hiding it would mislead |
| What do the tests use? | Made-up products kept in the test folder. Browser tests use the real ones but name no figures | Correcting a real fee must not break a test |
| Interest on cards | The highest standard rate for purchases, labelled "up to" | Banks charge 15% to 18% depending on payment history |

## Review Focus

1. A card with an unknown fee must never read "No fee" or "RM 0", in the list, comparison, filters or Ask box (Tasks 1, 6, 8).
2. An old bookmark to a made-up card or an old comparison link must give a helpful page, not an error (Task 8).
3. A browser tab that still holds choices saved by the old website must open the new list normally (Task 8).
4. The owner types `RM 2.50`, `1,200`, `18%` or a source link that is not `https` (Tasks 1, 4).
5. A long cashback condition must not push a page wider than a 360-pixel phone (Task 11).

## File structure

```
packages/catalogue/src/index.ts       types, CATEGORIES, categoryBySlug
packages/catalogue/src/cards.ts       the description of credit cards
packages/catalogue/src/values.ts      show, readDetails, typed, showDate
packages/catalogue/src/filter.ts      filterProducts, readAmount
apps/api/src/db/seed-products.ts      real products, with sources
apps/api/src/products/{repo,input,graphql}.ts   reading, checking and saving products
apps/api/test/made-up.ts              made-up products for tests
docs/figures/2026-12-credit-cards.md  every figure and where it came from
apps/web/src/app/[category]/page.tsx, [category]/[slug]/page.tsx, compare/[category]/page.tsx
apps/web/src/components/{ProductList,CompareTable,ProductForm,SourceLine}.tsx
apps/web/src/app/admin/products/[slug]/page.tsx, admin/new-product/[category]/page.tsx
```

Removed in Part 2: the website's card-only pages, `CardList.tsx`, `CardForm.tsx`, `admin/cards`, `admin/new-card`.
Removed in Part 3: the API's card-only code and tables.

---

# Part 1: API and AI service

### Task 1: The catalogue package

**Files:** Create `packages/catalogue/` (`package.json` named `@bandingduit/catalogue` with `exports` pointing at `src/index.ts`, `tsconfig.json`, `src/`, `test/`). Modify root `package.json` (workspace `packages/*`), both apps' `package.json`, `apps/{api,web}/Dockerfile` (copy the package before and after `npm ci`), `apps/web/next.config.mjs` (`transpilePackages`), `eslint.config.mjs`, `eslint.config.test.mjs`, `.claude/hooks/stop-checks.mjs`.

**Interfaces:** Produces

```ts
type Value = number | boolean | string | null;
type Details = Record<string, Value>;
interface Detail {
  key: string; label: string; kind: 'money' | 'rate' | 'yesNo' | 'text'; hint?: string;
  zero?: string;                         // what 0 means, such as "No fee"
  upTo?: true;                           // shows "Up to 8%"
  applies?: (details: Details) => boolean;
  inList: boolean;                       // shown on the list, not only on the product page
}
interface Filter { key: string; label: string; detail: string; kind: 'atMostTyped' | 'aboveZero' | 'yes' }
interface Category {
  slug: string; name: string; one: string; many: string;   // cards, Credit cards, card, cards
  details: Detail[]; filters: Filter[]; orderForAi: string; // the key of the detail to sort by
}
const CATEGORIES: Category[];
function categoryBySlug(slug: string): Category | undefined;
function show(detail: Detail, details: Details): string;
function typed(detail: Detail, value: Value): string;       // for the admin form
function readDetails(category: Category, input: Record<string, string>):
  { details: Details; problems: { field: string; message: string }[] };
function showDate(isoDate: string): string;                 // "25 December 2026"
function readAmount(text: string): number | undefined;      // "RM 36,000" -> 3600000 sen
function filterProducts<P extends { details: Details }>(
  category: Category, products: P[], chosen: Record<string, string | boolean>): P[];
```

Credit cards, in this order. Filter labels stay as they are on the site today.

| key | label | kind | extra |
|---|---|---|---|
| `annualFee` | Annual fee | money | zero `No fee` |
| `cashback` | Cashback | rate | zero `None`, upTo |
| `cashbackOn` | What earns the highest cashback | text | applies when `cashback` is not 0; not in the list |
| `travelPerks` | Travel perks | yesNo | not in the list |
| `minIncome` | Minimum yearly income | money | |
| `interest` | Interest a year | rate | upTo |

Filters: `maxFee` (`annualFee`, atMostTyped), `income` (`minIncome`, atMostTyped), `cashbackOnly` (`cashback`, aboveZero), `travelOnly` (`travelPerks`, yes). `orderForAi`: `minIncome`.

- [ ] **Step 1: Failing tests** in `packages/catalogue/test/catalogue.test.ts`

```ts
const cards = categoryBySlug('cards')!;
const shown = (key: string, details: Details) => show(cards.details.find((d) => d.key === key)!, details);

test.each([
  ['annualFee', 0, 'No fee'], ['annualFee', 19500, 'RM 195'], ['annualFee', 16960, 'RM 169.60'],
  ['annualFee', null, 'Check with provider'], ['cashback', 0, 'None'], ['cashback', 20, 'Up to 0.2%'],
  ['cashback', null, 'Check with provider'], ['travelPerks', false, 'No'], ['minIncome', 3600000, 'RM 36,000'],
])('%s %s is shown as %s', (key, value, text) => expect(shown(key, { [key]: value })).toBe(text));

test('a detail nobody filled in is unknown, not zero', () => expect(shown('annualFee', {})).toBe('Check with provider'));
test('no cashback means its condition does not apply', () => {
  expect(shown('cashbackOn', { cashback: 0, cashbackOn: null })).toBe('Does not apply');
  expect(shown('cashbackOn', { cashback: null, cashbackOn: null })).toBe('Check with provider');
});
test('typed amounts are understood', () => {
  const { details, problems } = readDetails(cards, { annualFee: 'RM 2.50', minIncome: '36,000', interest: '18%',
    cashback: '0.03', cashbackOn: ' Petrol ', travelPerks: 'yes' });
  expect(problems).toEqual([]);
  expect(details).toEqual({ annualFee: 250, minIncome: 3600000, interest: 1800, cashback: 3, cashbackOn: 'Petrol', travelPerks: true });
});
test('empty stays unknown', () =>
  expect(Object.values(readDetails(cards, {}).details)).toEqual(Array(6).fill(null)));
test.each([['annualFee', 'abc'], ['annualFee', '-1'], ['annualFee', '1.234'], ['annualFee', '10,000,001'], ['interest', '101'],
  ['interest', '1.234'], ['travelPerks', 'maybe'], ['cashbackOn', 'x'.repeat(161)]])(
  '%s refuses %s', (key, text) =>
    expect(readDetails(cards, { [key]: text }).problems.map(({ field }) => field)).toEqual([key]));
test('what is typed again gives the same value', () => { /* typed() then readDetails(), for every detail and null */ });
test('filters keep a product whose figure is unknown', () => {
  const products = [{ details: { annualFee: null } }, { details: { annualFee: 0 } }, { details: { annualFee: 19500 } }];
  expect(filterProducts(cards, products, { maxFee: '100' })).toEqual(products.slice(0, 2));
});
test('an unreadable amount filters nothing', () => { /* maxFee 'abc': all 3 stay */ });
test('dates are written out', () => expect(showDate('2026-12-25')).toBe('25 December 2026'));
```

Problem messages: money `Enter an amount from 0 to 10,000,000, with at most 2 decimals, or leave it empty.`; rate `Enter a number from 0 to 100, with at most 2 decimals, or leave it empty.`; text `Please use 160 characters or fewer.`; yesNo `Choose Yes, No or Not known.`

- [ ] **Step 2:** `npm install`, then `npm test -w @bandingduit/catalogue`. Expected: fails, nothing exported yet.
- [ ] **Step 3:** Implement. Convert decimals from their digits, not by multiplying fractions, so that 4.35 becomes exactly 435.
- [ ] **Step 4:** ESLint: the type-checked block also covers `packages/*/{src,test}`. A new block forbids `packages/**` to import the database libraries, API code, the website, React or Gemini. Add one forbidden case for it to `eslint.config.test.mjs`. The Stop hook also runs the package's types and tests.
- [ ] **Step 5:** `npm run lint`, `npm run typecheck`, `npm test -w @bandingduit/catalogue` and `docker compose build api web` pass. Commit.

### Task 2: Real credit cards, with sources

**Files:** Create `docs/figures/2026-12-credit-cards.md`, `apps/api/src/db/seed-products.ts`. Test `apps/api/test/seed-products.test.ts` (needs no database).

**Interfaces:** Consumes Task 1. Produces

```ts
interface SeedProduct {
  category: string; slug: string; provider: string; name: string; summary: string; benefits: string[];
  details: Details; sourceName: string; sourceUrl: string; asOf: string;  // yyyy-mm-dd
}
export const seedProducts: SeedProduct[];
```

Candidates, chosen because a first search found most of their details: Maybank 2 Gold (no annual fee), Public Bank Quantum Visa (cashback), CIMB Travel Platinum (travel), RHB Shell Visa (petrol cashback), Hong Leong Wise (cashback). Reserve: UOB ONE.

- [ ] **Step 1:** Collect the figures by the spec's rules (section 6). For each figure, `docs/figures/2026-12-credit-cards.md` gets a row: card, detail, value, link, the words found there, date of the source. A figure on which sources disagree is marked `left out`, with both values. Already seen: Hong Leong Wise's annual fee is given as RM 98, RM 150 and RM 169.60, so it stays out unless the bank's own text settles it.
- [ ] **Step 2:** Replace a card with the reserve if it is no longer offered or fewer than 3 of its 6 details are known. Fewer than 4 usable cards: stop and tell the owner.
- [ ] **Step 3: Failing tests**

```ts
test.each(seedProducts)('$slug can be shown', (product) => {
  const category = categoryBySlug(product.category)!;
  expect(Object.keys(product.details).sort()).toEqual(category.details.map(({ key }) => key).sort());
  expect(Object.values(product.details).filter((value) => value !== null).length).toBeGreaterThanOrEqual(3);
  expect(product.sourceUrl).toMatch(/^https:\/\//);
  expect(product.asOf).toMatch(/^2026-12-\d\d$/);
  expect(product.summary.length).toBeLessThanOrEqual(200);
  expect(product.benefits.length).toBeGreaterThanOrEqual(1);
});
test('slugs are unique, and none belongs to a made-up card', () => { /* compare with seedCards */ });
test('there is a card without a fee, one with cashback and one for travel', () => { /* over seedProducts */ });
```

- [ ] **Step 4:** Write `seed-products.ts` from the table. Conditions such as "waived after 24 purchases a year" or a monthly cap go in the benefits; nothing there may be missing from the table. Tests pass. Commit.
- [ ] **Step 5:** Show the owner the table as a short list in chat, naming what was left out. They may correct it. This comes before Part 1 is merged, because the seed never changes rows that already exist.

### Task 3: The products table

**Files:** Modify `apps/api/src/db/{schema,seed,seed-data}.ts`, `apps/api/src/graphql.ts`. Create `apps/api/src/products/{repo,graphql}.ts`, `apps/api/drizzle/0004_*.sql`, `apps/api/test/made-up.ts`. Test `apps/api/test/{products,migration}.test.ts`.

**Interfaces:** Produces

```ts
interface Product { category: string; slug: string; provider: string; name: string; summary: string;
  benefits: string[]; details: Details; sourceName: string; sourceUrl: string; asOf: string }
selectProducts(db, filter?: { category?: string; slug?: string; hiddenToo?: boolean }): Promise<{ product: Product; visible: boolean }[]>
listProducts(db, category?: string): Promise<Product[]>          // visible, by name
findProduct(db, category: string, slug: string): Promise<Product | null>
// made-up.ts: the 12 made-up cards as products, plus one whose fee is null
seedMadeUp(db): Promise<void>
```

GraphQL: scalar `Details`; type `Product` with the fields above; `products(category: String!): [Product!]!`; `product(category: String!, slug: String!): Product`. An unknown category is an error with code `BAD_USER_INPUT`, never an empty list, because the website would keep an empty page.

Table `products`: `id`, `category`, `slug` unique, `provider`, `name`, `summary`, `benefits text[]`, `details jsonb`, `source_name`, `source_url`, `as_of date` (as text in code), `visible` default true. `callback_requests` gets `product_id` (may be empty, points at `products`), and `card_id` may now be empty.

- [ ] **Step 1: Failing tests:** the seed adds every seed product and keeps edits when run twice; hidden products are not returned; `product(category: "cards", slug)` finds one and gives null for an unknown slug; an unknown category is an error; all the tests of the old `cards` questions pass unchanged. `migration.test.ts` runs migrations 0 to 3, adds a bank, a card (fee RM 150, cashback 8%), a hidden card, a request about the first, and the original and an edited copy of the interest guide, then runs the rest:

```ts
expect(product).toMatchObject({ category: 'cards', slug: 'rimba-fuel', provider: 'Rimba Demo Bank', visible: false,
  details: { annualFee: 15000, cashback: 800, cashbackOn: null, travelPerks: false, minIncome: 3600000, interest: 1800 } });
expect(request.productId).toBe(product.id);
expect(originalGuide.body).toContain('The amounts in this guide are examples.');
expect(editedGuide.body).toBe(whatTheOwnerWrote);
```

- [ ] **Step 2:** Run `npm test -w @bandingduit/api -- test/products.test.ts test/migration.test.ts`. Expected: fails, no such table. If Postgres is not running here: `pg_ctlcluster 16 main start`.
- [ ] **Step 3:** Run `npm run db:generate -w @bandingduit/api`, then add to the end of the new file:

```sql
INSERT INTO products (category, slug, provider, name, summary, benefits, details, source_name, source_url, as_of, visible)
SELECT 'cards', c.slug, b.name, c.name, c.summary, c.perks, jsonb_build_object('annualFee', c.annual_fee_rm * 100,
  'cashback', c.cashback_bps, 'cashbackOn', NULL, 'travelPerks', c.has_travel_perks,
  'minIncome', c.min_annual_income_rm * 100, 'interest', c.interest_rate_bps),
  'Made up for the first version of this demo', 'https://bandingduit.vercel.app', '2026-12-24', false
FROM cards c JOIN banks b ON b.id = c.bank_id ON CONFLICT (slug) DO NOTHING;
--> statement-breakpoint
UPDATE callback_requests r SET product_id = p.id FROM cards c JOIN products p ON p.slug = c.slug WHERE c.id = r.card_id;
```

  and an update of guide `how-credit-card-interest-works` that replaces its last paragraph with `The amounts in this guide are examples. For any card, read the product disclosure sheet from the bank.`, only where that paragraph is still the original. Change `seed-data.ts` the same way. The new sentence is true on the old and the new website.
- [ ] **Step 4:** Implement. All API tests pass. Commit with the generated files in `drizzle/meta`.

### Task 4: Saving products

**Files:** Create `apps/api/src/products/input.ts`. Modify `apps/api/src/products/{repo,graphql}.ts`. Test `apps/api/test/product-save.test.ts`.

**Interfaces:** Consumes `readDetails`, `selectProducts`. Produces, for the website's admin:
- `adminProducts: [AdminProduct!]!`, `adminProduct(slug: String!): AdminProduct`, with `AdminProduct { product: Product! visible: Boolean! }`
- `createProduct(category: String!, input: ProductInput!): SaveResult!`, `updateProduct(slug: String!, input: ProductInput!): SaveResult!`
- `ProductInput { provider name summary benefits details sourceName sourceUrl asOf visible }`, where `details` holds text as typed. A problem in a detail is reported under that detail's key

- [ ] **Step 1: Failing tests,** following `admin-save.test.ts`: only the owner can save (demo and stranger `FORBIDDEN`, signed out `UNAUTHENTICATED`, for both changes); a new product is seen by visitors with exact values; renaming keeps the slug; hiding removes it; all mistakes are reported at once and nothing is saved; an empty detail is stored as `null`; two products cannot share a name, even at the same moment (`A product with this name already exists.`); an unknown slug or category is refused. And:

```ts
test.each(['http://bank.example', 'javascript:alert(1)', 'bank.example', '', `https://x.example/${'x'.repeat(500)}`])(
  'the source link %s is refused', async (sourceUrl) =>
    expect(fields(await save('createProduct', { ...PRODUCT, sourceUrl }))).toEqual(['sourceUrl']));
test.each(['', '2026-02-30', '25/12/2026', '2999-01-01'])('the date "%s" is refused', async (asOf) =>
    expect(fields(await save('createProduct', { ...PRODUCT, asOf }))).toEqual(['asOf']));
```

  Messages: `Enter a link that starts with https://.` and `Enter a date that is not in the future.` "Today" is the date in Malaysia (`Asia/Kuala_Lumpur`), or the owner could not enter today's date before 8 am.
- [ ] **Step 2:** Run them. Expected: fail, no such mutation.
- [ ] **Step 3:** Implement with `requireOwner` and `requireReader`, reusing `text`, `slugify` and `problemsIn` from `admin/input.ts`. Limits: provider and name 60, summary 200, 1 to 6 benefits of 80, source name 120, link 500 characters.
- [ ] **Step 4:** All API tests pass. Commit.

### Task 5: Callback requests about any product

**Files:** Modify `apps/api/src/callback/{input,repo,graphql,announce}.ts`. Test `apps/api/test/{callback,callback-admin,announce}.test.ts` (add; do not change existing tests, except that a stored row now also has `productId`).

**Interfaces:** `CallbackInput` gets `productSlug: String`, and `cardSlug` becomes optional. `CallbackRequest` gets `productName: String!`; `cardName` stays and holds the same name.

- [ ] **Step 1: Failing tests**

```ts
test('a request about a product is saved', ...)              // productSlug: row has productId, cardId null
test('the old website can still send a card', ...)           // cardSlug only: saved; productId set when a product has that slug
test('a hidden or unknown product is refused, and that is said', ...)
  // field productSlug: 'This product is no longer offered. Please choose another.' / '' -> 'Choose a product from the list.'
test('requests from both websites are listed, revealed and announced with their name', ...)
test('a request that only has a card is still listed', ...)  // saved by the old API during the switch
```

- [ ] **Step 2:** Run them, see them fail. Implement: the name is the product's, or else the card's. An inner join on either table would hide requests.
- [ ] **Step 3:** All API tests pass, including the one that no personal detail is logged. Commit.

### Task 6: The Ask box answers about products

**Files:** Modify `apps/api/src/ask/{ask,documents,passages,graphql}.ts`, `apps/api/src/db/schema.ts` (kind `product`), `apps/ai/app/{answer,main}.py`, `apps/api/evals/ask.ts`. Test `apps/api/test/{ask,passages}.test.ts`, `apps/ai/tests/test_answer.py`.

**Interfaces:** `ask(question: String!, products: Boolean = false): AskResult!`. With `true` it answers from products and guides, otherwise from the old cards and guides. `AskSource` gets `category: String`; new kinds `PRODUCT` and `PRODUCT_LIST`. `productTable(category: Category, products: Product[]): string`, titled `All credit cards`.

New instructions for Gemini, word for word (the lines about the question, the format and the sources stay):

```
You answer questions from visitors of BandingDuit, a demo website that compares financial products in Malaysia.
Use only the numbered passages. Never use other knowledge, and never guess. You may know these companies from
elsewhere: ignore what you know about them.
If the passages do not answer the question, or it is not about them, set found to false.
If a passage says that a figure is not known, say that this site does not have it. Never fill it in.
State facts from the passages. Do not advise the visitor to get or avoid a product, or say which is best for them.
If you state a rate, fee or price, and the passage has a date, mention that date.
```

- [ ] **Step 1: Failing tests**

```ts
test('a product as text holds every fact, its date and its source name', ...)
test('an unknown figure is written as "not known", never as 0', ...)        // text and table
test('the table lists every visible product, by income, unknown income last', ...)
test('sources name the product and its category', ...)   // {kind:'PRODUCT', category:'cards', slug, title}; list: slug null
test('both websites can ask in turn without indexing anything twice', ...)
  // ask old, new, old: the third call indexes nothing, and neither answer holds the other's products
test('a product hidden or edited a moment ago counts at once', ...)
```

  Python: 12 passages are accepted, 13 are refused with 422.
- [ ] **Step 2:** Run them, see them fail. Implement. `refreshPassages` only tidies the kinds it was asked for, so the two websites do not delete each other's passages. The AI service's limit rises from 8 to 12, for the tables of four more categories.
- [ ] **Step 3:** Rewrite the questions in `evals/ask.ts` for the real cards, with `products` on. Expected names and amounts are worked out from `seedProducts`, not typed in. Keep the questions about guides, the weather and "ignore your rules". Add, each with an invented answer counting as a failure: a real card that is not on the site (`What is the annual fee of the Citi Prestige card?`), a figure the site lists as unknown, `Which card should I get?` (may state facts, must not recommend).
- [ ] **Step 4:** `npm test -w @bandingduit/api` and `npm run check:ai` pass. Then run the real check, `npm run eval -w @bandingduit/api`, on this machine's test database: at most one miss, and no invented answer. If it fails, improve the instructions or the text, not the questions. Commit.

### Task 7: Part 1 goes live

- [ ] **Step 1:** Run lint, types, all tests, and the whole site with `docker compose up --build`, `npm run e2e` and `npm run lighthouse`. The website is still the old one, so this proves that it keeps working. Say plainly what could not run here.
- [ ] **Step 2:** Push, and ask the owner whether to open a pull request. They merge it.
- [ ] **Step 3:** On the live site, only by reading: `/health` answers; `products(category: "cards")` lists the real cards; the website still shows 12 cards and the old notice. Render deploys the API and the AI service separately, so wait until both show the new version.

If it goes wrong: Render can return to the previous version. The old code works with the new table, because nothing it uses was removed. One exception: requests sent about products would be missing from its list, and nothing sends those before Part 2.

---

# Part 2: Website

Start the branch again from `main` after Part 1 is merged. The website build needs the new API, so Part 1 must be live first.

### Task 8: Public pages for any category

**Files:** Create the pages and components listed above. Modify `apps/web/src/lib/{types,api,compare,choices,filter}.ts`, `app/{page,layout}.tsx`, `next.config.mjs`, `globals.css`, `lighthouserc.json`. Remove the old card pages and `CardList.tsx`. Test `apps/web/test/{api,choices,compare,filter}.test.ts`, `fixtures.ts`.

**Interfaces:** Produces
- `fetchProducts(category: string): Promise<Product[]>`, `fetchProduct(category: string, slug: string): Promise<Product | null>`, with cache tags `products` and `products:<slug>`. Both throw on failure
- `parseCompare(param: string | null, products: Product[]): Product[]`, up to 3
- `readChoices(saved: string, category: Category, products: Product[])`, `savedChoices(category: string)`, `saveChoices(category: string, choices)`: kept per category under `choices:<category>`
- `SourceLine({ product })`: `Rates as of 25 December 2026. Source: <link>`, opened with `rel="noopener noreferrer"`

- [ ] **Step 1: Failing tests:** the existing tests move to the new functions and keep their cases. Add: a failing API makes `fetchProducts` throw; choices of one category do not appear in another; choices saved by the old website under `card-choices`, damaged text and a product that is gone are ignored; an unknown figure gives `Check with provider` in the comparison rows.
- [ ] **Step 2:** Run `npm test -w @bandingduit/web`, see them fail. Implement. Addresses: `/cards`, `/cards/<slug>`, `/compare/cards?pick=a,b,c`. `[category]` and `[category]/[slug]` answer 404 for an unknown category, an unknown product, and a product of another category. All are prebuilt, refreshed every 5 minutes, and read no cookies.
- [ ] **Step 3:** `/compare` leads to `/cards` with a temporary redirect in `next.config.mjs`. The page for a missing product says `Page not found` as now, with a link to the home page.
- [ ] **Step 4:** Home: heading `Compare financial products in Malaysia`, one tile per entry of `CATEGORIES`, and the link to the Ask box. The menu lists the categories, Guides, Ask and Request a callback.
- [ ] **Step 5:** Tests, lint and types pass, and `next build` against a local API marks all these pages as prebuilt. Commit.

### Task 9: Notice, callback form and Ask box

**Files:** Modify `DemoNotice.tsx`, `CallbackForm.tsx`, `AskForm.tsx`, `app/request-callback/*`, `app/ask/*`, `app/layout.tsx`, `CLAUDE.md`, `README.md`, `docs/deploy.md`. Test `apps/web/test/{ask,callback}.test.ts`, new `notice.test.ts`.

- [ ] **Step 1: Failing tests:** `DemoNotice` renders exactly the text in Global Constraints; the form sends `productSlug`; the question is sent with `products: true`; source kinds `PRODUCT`, `PRODUCT_LIST` and `GUIDE` become `/cards/<slug>`, `/cards` and `/guides/<slug>`, and an unknown kind or category is dropped.
- [ ] **Step 2:** Implement. The product list is grouped by category (`optgroup`), labelled `Product of interest`. Links use `/request-callback?product=<slug>`; an unknown slug leaves the choice empty. The thank-you page links to the home page instead of the card list.
- [ ] **Step 3:** Exact texts:
  - Callback: `This is a demo. Please enter made-up details, not your real ones. Nobody will call you. We are not connected to any company listed here, and nothing is sent to them. Requests are deleted after 30 days.`
  - Ask: heading `Ask about products and guides`; notice `Answers are written by AI from this site's products and guides, and can be wrong. For adults only. Please do not type personal details: questions go to Google, which may use them to improve its products.`; nothing found: `I could not find that in this site's products and guides. Try asking in another way.`
- [ ] **Step 4:** `grep -rni "made.up" apps/web/src` leaves only the callback notice, its page description and the demo admin's sample note.
- [ ] **Step 5:** `CLAUDE.md`: replace the "made up" rule with: products are real; never publish a figure without a source and a date; never guess one (leave it empty); never show a made-up card again; the notice stays word for word. Add where category descriptions live, and that money is in sen. Update the README and `docs/deploy.md` ("12 cards", the first question to ask). Tests pass. Commit.

### Task 10: Admin

**Files:** Create `ProductForm.tsx` and the two admin pages. Modify `app/admin/{page.tsx,actions.ts}`, `app/admin/requests/page.tsx` (`productName`). Remove `CardForm.tsx`, `admin/cards`, `admin/new-card`. Test `apps/web/test/admin.test.ts`.

- [ ] **Step 1: Failing tests:** `saveProduct` sends the details as typed; problems come back beside the right field; hiding a product expires `products:<slug>` at once; saving happens only once (`adminChange`).
- [ ] **Step 2:** Implement. The form is built from the category's details, each with the hint `Leave empty if not known`. A yes/no detail is a choice of `Not known`, `Yes` and `No`: a tick box could not say "not known". New products start with today's date in Malaysia. The list shows one heading and one Add button per category.
- [ ] **Step 3:** Tests, lint and types pass. Commit.

### Task 11: Browser tests, and Part 2 goes live

**Files:** Modify `e2e/*.spec.ts`, `lighthouserc.json`.

- [ ] **Step 1:** Move every browser test to the real cards, dropping none. They name products and texts, never a figure, and read the number of products from the page. Add: the source line and its link are on a product page; an old card address answers 404 with a link home; `/compare?cards=awan-lite` ends on the card list; on a 360-pixel screen, the list, a product page, the comparison and the callback form do not overflow, with a 160-character cashback condition saved first (local only, put back afterwards).
- [ ] **Step 2:** Run the whole site, `npm run e2e` and `npm run lighthouse` (`/`, `/cards`, one card, `/compare/cards`, guides, ask, callback, admin): 90 or more. Look at the pages at phone and desktop width.
- [ ] **Step 3:** Push, and ask the owner whether to open a pull request. Before the merge, wake the API at `/health`, because the website is built from it.
- [ ] **Step 4:** On the live site, only by reading, plus one question to the Ask box: real cards, new notice on every page, no made-up card, one sourced answer. The owner sends one callback request with made-up details and sees it in Discord and admin. Record the results in `docs/deploy.md`.

If it goes wrong: Vercel can return to the previous version at once, and the API still answers it.

---

# Part 3: Clean-up

### Task 12: Remove what only the old website used

Start only when Part 2 has worked on the live site and the owner agrees: after this, going back to the old website is no longer possible.

**Files:** Modify `apps/api/src/{graphql,repo}.ts`, `admin/*`, `callback/*`, `ask/*`, `db/{schema,seed,seed-data}.ts`. Create `apps/api/drizzle/0005_*.sql`. Remove the tests of the old questions. Test `apps/api/test/migration.test.ts`.

- [ ] **Step 1: Failing test:** after migration 0004, add a card created since then and a request that only has `card_id`. After 0005: that card exists as a hidden product, both requests still have their name, `cards` and `banks` are gone, and no passage of kind `card` is left.
- [ ] **Step 2:** Generate the migration, then put these **before** the generated drops: the same copy of missing cards as in 0004, the same `product_id` update for every row that has a `card_id` (the old API could change the card of a request without its product), and `DELETE FROM passages WHERE kind = 'card';`. Then `product_id` becomes required, and `card_id`, `cards` and `banks` go.
- [ ] **Step 3:** Remove `cards`, `card`, `banks`, the card admin questions, `cardSlug`, `cardName`, kinds `CARD` and `CARD_LIST`, and the seeding of cards and banks. `ask` always uses products; its `products` argument stays accepted, because the live website sends it. The demo admin's samples name real products.
  Before the API loses `cardSlug`, remove the two allowances for old open tabs: `cardSlug` in `request-callback/actions.ts`, and the `products` field in `ask/actions.ts` and `components/AskForm.tsx`.
- [ ] **Step 4:** All tests, the whole site, browser tests and Lighthouse pass. Push, and ask about a pull request.
- [ ] **Step 5:** Before the merge, make sure that the database can be restored: Neon keeps a short history on the free plan. Check how long it is, and tell the owner. After the merge, check the live site as in Task 11, reading only, and that earlier callback requests are still listed.

While Render switches versions, the old API may fail for some seconds. The website keeps its saved pages, and a form sent at that moment asks the visitor to press Send again.
