# BandingDuit

A portfolio project: a Malaysian website that compares financial products: credit cards, savings
accounts and investments so far.

**Live site:** <https://bandingduit.vercel.app>

> **Demo only.** Not connected to any company shown. Rates and fees may be wrong or out of date:
> check with the provider. Not financial advice.

## What it does

- Lists real Malaysian credit cards, with filters for annual fee, income, cashback and travel perks.
- Lists real Malaysian savings accounts, with filters for the money needed to open one and for
  Shariah-compliant accounts. A highest rate that takes conditions is shown with them.
- Lists five real investment providers (trading apps and robo-advisors), with filters for the type and
  for a Shariah portfolio managed for you. Fees are the standard ones, without offers.
- Shows one main source and the date for each product ([docs/figures](docs/figures) lists where each
  figure came from). What could not be confirmed says `Check with provider`.
- Compares up to 3 cards, 3 accounts or 3 providers side by side.
- Offers 5 short guides about using credit cards.
- Has an admin area where the owner, signed in with GitHub, adds, edits and hides products and guides.
  Anyone can open a read-only demo of it from the bottom of every page.
- Has a demo "Request a callback" form. The owner sees the requests with phone and email masked, can
  reveal them one at a time, and gets a Discord message for each. The demo admin shows made-up
  samples only.
- Has an Ask box (retrieval-augmented generation with pgvector and Gemini). It answers only from the
  site's own products and guides, links its sources, and says so when it does not know.

## How it fits together

```mermaid
flowchart LR
  B[Browser] --> W[web: Next.js]
  W -->|GraphQL| A[api: Node]
  W -.->|owner signs in| G[GitHub]
  A --> D[(Postgres + pgvector)]
  A -->|shared secret| I[ai: Python]
  I -->|redacted question| M[Gemini]
  A -->|signed webhook| C[Discord]
  V[Daily schedule] -.->|tidy up| W
```

| Folder | What is in it |
|---|---|
| `apps/web` | The website (Next.js, React, TypeScript) |
| `apps/api` | The GraphQL API and the database code (Node, TypeScript, Drizzle) |
| `apps/ai` | The AI service, the only part that talks to Gemini (Python, FastAPI) |
| `packages/catalogue` | What each product category holds and how it is shown (TypeScript) |
| `e2e` | Tests that drive the website in a real browser |
| `docs` | The design and the build plans |

## Run it on your computer

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (free for personal use).

```bash
docker compose up --build
```

The first run takes a few minutes. Then open <http://localhost:3000>.
Stop it with `Ctrl+C`. The Ask box gives made-up "stand-in" answers here, so no key is needed.

## Run the tests

You also need [Node.js](https://nodejs.org/) 22 or newer.

1. Install the packages:

   ```bash
   npm install
   ```

2. Copy `.env.example` to a new file named `.env`.

3. Start the database and create an empty one for tests (first time only for the second command):

   ```bash
   docker compose up -d db
   ```

   ```bash
   docker compose exec db createdb -U postgres bandingduit_test
   ```

4. Run the tests, type checks and code checks:

   ```bash
   npm test
   ```

   ```bash
   npm run typecheck
   ```

   ```bash
   npm run lint
   ```

   ```bash
   npm run check:ai
   ```

   The last one checks the AI service and also needs [uv](https://docs.astral.sh/uv/), which fetches
   Python by itself.

The browser tests need the whole site running (`docker compose up`). They edit cards on your
computer, put them back, and leave a hidden test guide and a few callback requests behind. Against
any other address the tests that change something are skipped.

```bash
npx playwright install chromium
```

```bash
npm run e2e
```

## Why it is built this way

- **Pages are built ahead of time and refreshed every 5 minutes.** Free hosting sleeps when idle;
  visitors still get pages immediately.
- **The website never shows a half-loaded list.** If the API fails, the previous page stays.
- **Only the API touches the database**, so rules such as hiding a product live in one place.
- **The API alone decides who may change things.** The website passes on a signed session that lasts
  8 hours; hiding buttons is only a courtesy.
- **Signing in asks GitHub for nothing private**, and GitHub's token is thrown away after one use.
- **Nothing is deleted, only hidden**, so a mistake can be undone.
- **Phone and email are masked in the API**, so the browser never receives them unless the owner
  asks, and asking is recorded. Without the record, nothing is revealed.
- **A visitor's internet address is never stored.** To limit how often one visitor can send the form,
  the website passes on a keyed hash of it in a signed note, which also keeps other programs out.
- **Pressing Send twice saves one request**, because the browser gives each form its own ID.
- **Discord being down loses nothing.** Requests are saved first; messages wait in the database until
  they are sent. They hold no personal details.
- **The webhook is signed** (HMAC-SHA256 over a timestamp and the message). Discord ignores the
  signature; it is there for a receiver that can check it.
- **Requests are deleted after 30 days** by a daily schedule, which also wakes the sleeping API.
- **The Ask box may only use the site's own text.** The API finds the closest passages and adds a table
  of all products in each category, so "which has the highest cashback?" looks at every card. An
  answer that cannot name its source is not shown.
- **The AI service has no database.** It turns text into vectors and writes answers. What visitors may
  see, such as hidden products, stays the API's decision.
- **Phone numbers, emails and IC numbers are removed from questions** before they go to Google, and
  questions are never stored or logged.
- **Passages are indexed when somebody asks**, and only what changed since. An edit counts from the
  next question, and nothing keeps the free services awake.
- **The AI service has a public address but needs a secret**, because free Render services cannot
  receive private traffic.
- **The visitor's browser wakes the sleeping services** when somebody clicks into the Ask or callback
  form. Calls from our own servers did not always start them. The browser sends nothing that was typed.
- **The Ask box is closed in the EEA, UK and Switzerland**, where Google allows only its paid service.
- **Tests use a stand-in for Gemini**, so they are free and give the same result every time. Real
  answers are checked with `npm run eval -w @bandingduit/api`.
- **Rates and money are stored as whole numbers** (basis points and sen) to avoid rounding errors.
- **Starting data is only added when missing**, so later edits survive a redeploy.
