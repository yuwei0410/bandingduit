# Real products in five categories: design

Size: a project, in five steps. Status: approved on 25 December 2026.
It builds on `2026-12-23-card-comparison-site-design.md` and replaces that design's rule that everything is made up.

## 1. Why

BandingDuit compares 12 made-up credit cards. You want it to cover banking, loans, insurance and investments too, with
real services available in Malaysia, so that it feels like a real, useful product. Our reading: it is still a portfolio
piece, and nobody earns money from it.

## 2. Goals, non-goals, anti-goals

**Goals**
- Five categories: credit cards, savings accounts, investments, personal loans, travel insurance.
- About five real products in each. The made-up cards leave the public site.
- Every category has the same list, filters, comparison of up to 3, callback form and Ask box.
- Everything stays free.

**Not included:** automatic rate updates, reminders to recheck, live prices, other kinds of loans or insurance, comparing
across categories, new guides, calculators, company logos, links that earn money, applying for a product.

**Anti-goals (these make it a failure)**
- A guessed or made-up figure beside a real company's name.
- Looking as if we work for, or with, a company shown.
- Telling a visitor what to buy.
- Anything that costs money.

## 3. What you decided

- Real services, with real rates and a date. A snapshot of today's figures is enough.
- Real credit cards replace the made-up ones.
- One shared system for all categories.

## 4. Approaches

| Approach | Trade-off | Decision |
|---|---|---|
| A. One shared system. Each category is a short description that every page works from | Same behaviour everywhere, and one fix covers all. The working card pages must move onto it first | **Picked by you** |
| B. Cards stay as they are, and the four new categories share a system | Cards are barely touched, but callback, Ask box and admin must handle two systems for good | Not picked |
| C. Each category built separately | Five copies of everything to fix and test | Ruled out |

## 5. What visitors see

**Home page:** one tile for each category that is ready. The menu lists the same categories.

**Notice on every page.** The current one would be untrue, so it becomes, word for word:

> Demo website for a portfolio, not connected to any company shown. Rates and fees may be wrong or out of date: check
> with the provider. Not financial advice.

**List, product page and comparison** work like the card pages today. Every product also shows:

```
Rates as of 25 December 2026. Source: <name of the page, as a link>
```

**What each category compares**

| Category, address | Details | Filters |
|---|---|---|
| Credit cards, `/cards` | Annual fee, cashback up to, what earns it, travel perks, minimum yearly income, interest a year | As today |
| Savings accounts, `/savings` | Basic rate, highest rate, conditions for the highest rate, minimum to open, Shariah-compliant, protected by PIDM | Money you have to open it, Shariah-compliant |
| Investments, `/investments` | Type (trading app or robo-advisor), minimum to start, fee for Malaysian shares, fee for US shares, yearly management fee, markets, Shariah options | Type, Shariah options |
| Personal loans, `/loans` | Effective rate from and to, amount from and to, years from and to, minimum yearly income, Shariah-compliant | Amount, years, your yearly income |
| Travel insurance, `/insurance` | Price of the example trip, medical cover, cancellation cover, lost baggage cover, takaful or conventional | Highest price, takaful |

- **Loans show the effective rate**, because the "flat" rate that lenders advertise looks lower than the true cost. If
  only a flat rate can be found, the effective rate counts as missing.
- **The example trip** is one adult aged 30, 7 days in Thailand, bought directly, on the insurer's cheapest plan that
  includes medical cover. The insurance pages say so.
- **Investments, approved by the owner on 26 December 2026:** the Shariah filter is `Shariah portfolio managed
  for you`, and `Shariah options` is shown as a sentence.
- **Personal loans, approved by the owner on 26 December 2026:**
  - A new detail, `Conditions for these rates`, is shown wherever the rate is.
  - Repayment time is stored in months and shown as `2 years` or `6 months`; visitors type years.
  - The amount and years filters keep a loan when the typed number lies within its range.
  - RHB is kept with no rate and no shortest time, unless the owner confirms them on RHB's page.
  - Where pages of one bank disagree, the figure is left empty.
  - Rates that end on 31 December 2026 are searched again before any part goes live after that date; with
    nothing newer, they are left empty.
  - GXBank FlexiCredit is kept, and described as a credit line.
  - Smallest loan and shortest time appear only on the product page and in the comparison.
  - The AI gets the loans in order of their lowest effective rate.

**Missing figures.** There are three cases, and the site never mixes them up:
- A figure, including a real zero such as "No fee".
- "Check with provider": we could not find it, or sources disagree.
- "Does not apply": for example, a management fee on a trading app.

A filter does not hide a product because its figure is missing. It stays in the list, showing "Check with provider".

**Callback form.** It offers the products of all categories, in groups. Its notice becomes:

> This is a demo. Please enter made-up details, not your real ones. Nobody will call you. We are not connected to any
> company listed here, and nothing is sent to them. Requests are deleted after 30 days.

Limits, masking, Discord messages and the 30-day deletion stay as they are.

**Ask box.** It answers about every category, only from what the site holds, and links its sources. It mentions that
figures have a date, says so when one is missing, and does not recommend products. The AI already "knows" real companies,
so answering about one that is not on the site, or filling in a missing figure, counts as a failure.

## 6. Which products

The first candidates. One is swapped or left out if it is no longer offered in Malaysia, if we cannot confirm that it is
licensed, or if fewer than half of its details can be found.

| Category | Candidates |
|---|---|
| Credit cards | One card each from about five of Maybank, CIMB, Public Bank, RHB, Hong Leong Bank, UOB, including one without an annual fee, one for cashback and one for travel |
| Savings accounts | GXBank, AEON Bank, Boost Bank, Ryt Bank, Maybank |
| Investments | Moomoo, Webull, Rakuten Trade, StashAway, Wahed |
| Personal loans | Maybank, CIMB, RHB, Alliance Bank, GXBank |
| Travel insurance | Zurich, AIG, Etiqa, Allianz, Tune Protect |

**Rules for figures**
1. The provider's own page or document comes first, then a comparison site that shows a date in 2026.
2. If sources disagree and the provider's own page does not settle it, the figure is left out.
3. A rate that needs conditions, or ends on a date, is never shown without saying so. One that has ended is left out.
4. Every product has one main source link and the date on which its figures were collected.

**Known limit:** the workspace where this is built cannot open the providers' websites, so many figures will come from
search results and comparison sites. Before each step goes live you get a table of every figure and its source. Checking
it is your choice; the notice tells visitors that figures may be wrong.

## 7. Admin

- Products are listed by category. The form asks for that category's details.
- A detail may be left empty, and then shows "Check with provider". Source link and date are always required.
- The provider's name is typed in, so you can add a product from any company.
- Sign-in, the read-only demo admin and hiding instead of deleting stay the same.

## 8. How it is built

- **Category descriptions** live in one small shared package that both the website and the API use. Each lists its
  details (name, kind of value, whether it can be left out, when it does not apply) and its filters. It holds no
  database or website code, so the existing separation rules stay in force.
- **Database:** one new `products` table with category, web name (unique across categories), provider, product name,
  summary, benefits, details, source name, source link, date and visibility. The API checks the details against the
  category description on every save. Rates stay in basis points; money is stored in sen, because fees such as RM 2.50
  exist.
- **Addresses:** `/cards` stays. Comparison moves to one page per category, such as `/compare/cards`, and the old
  `/compare` leads to the card list. All these pages stay prebuilt and keep their last good version while the API sleeps.
- **Ask box:** products are indexed as cards are today. Each category's overview table becomes its own source, linking to
  that category's list. The AI service accepts 8 passages at a time today, which must rise to fit five tables.
- **Made-up cards** are copied into the new table as hidden, so nothing is lost and earlier callback requests still show
  their name.
- **One guide** ends by saying that the site's figures are made up. That sentence is corrected, but only if you have not
  edited the guide yourself.

## 9. Changing the live site safely

The API and the website go live separately, and the website cannot be built before the API has the new data. So step 1
goes live in three parts:

1. **API and AI service:** the new table and new answers are added. The old ones keep working, so the current website
   notices nothing.
2. **Website:** real cards, the new notice and the new form text appear together, so the notice is never untrue.
3. **Clean-up:** the old answers and tables go, once part 2 has worked on the live site.

During parts 1 and 2, no callback request may be lost, and the Ask box must answer from the same products that the
website shows. Steps 2 to 5 only add to the system: API first, then website.

## 10. Steps

Each ends with a live site that works.

1. Shared system, real credit cards and the new notice.
2. Savings accounts.
3. Investments.
4. Personal loans.
5. Travel insurance.

## 11. How we know it works

- The current tests for lists, comparison, callback, admin and the Ask box are kept and moved to the new system, not
  dropped. Shared behaviour is tested for every category.
- New tests: missing and not-applicable details, filters with missing figures, every starting product has a source and a
  date, the old website's questions still work during the switch, and earlier callback requests survive the move.
- The check with the real Gemini gets questions about each category, about a real company that is not on the site and
  about a missing figure. An invented answer fails it.
- Lighthouse covers the list page of every category, with 90 or more as now.
- The project rules in `CLAUDE.md`, the README and the deployment notes are updated to match.

## 12. Cost

No new service, account or key. The data is small, and the free limits of Vercel, Render, Neon and Gemini stay the same.
The first question after each step uses a few more Gemini calls, to index the new products.

## 13. Risks

- **Wrong figures about real companies.** Reduced by the rules in section 6 and the notice, but not removed.
- **Rules for comparison sites.** Bank Negara has proposed formally recognising online comparison platforms. We could not
  confirm what applies to a demo site, and this is not legal advice. The site stays non-commercial, gives no advice and
  takes no applications. If a company or regulator objects, a product can be hidden in admin.
- **Step 1 touches everything that works today.** That is why it goes live in three parts, with nothing new beside it.

## 14. Left to the builder

Layout within the current style, code structure, exact wording not quoted here, database details, and the choice of
card at each bank within section 6.
