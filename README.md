# BandingDuit

A portfolio project: a Malaysian credit card comparison website.

**Live site:** <https://bandingduit.vercel.app>

> **Demo only.** All banks, cards and rates are made up. Nothing here is financial advice.

## What it does

- Lists 12 made-up credit cards, with filters for annual fee, income, cashback and travel perks.
- Compares up to 3 cards side by side.
- Offers 5 short guides about using credit cards.

Planned next: an admin area with GitHub sign-in, a demo callback form with data masking and
webhooks, and an AI question box (retrieval-augmented generation with pgvector).

## How it fits together

```mermaid
flowchart LR
  B[Browser] --> W[web: Next.js]
  W -->|GraphQL| A[api: Node]
  A --> D[(Postgres)]
```

| Folder | What is in it |
|---|---|
| `apps/web` | The website (Next.js, React, TypeScript) |
| `apps/api` | The GraphQL API and the database code (Node, TypeScript, Drizzle) |
| `e2e` | Tests that drive the website in a real browser |
| `docs` | The design and the build plans |

## Run it on your computer

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (free for personal use).

```bash
docker compose up --build
```

The first run takes a few minutes. Then open <http://localhost:3000>.
Stop it with `Ctrl+C`.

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

The browser tests need the whole site running (`docker compose up`), then:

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
- **Only the API touches the database**, so rules such as hiding a card live in one place.
- **Rates are stored as whole numbers** (basis points) to avoid rounding errors.
- **Starting data is only added when missing**, so later edits survive a redeploy.
