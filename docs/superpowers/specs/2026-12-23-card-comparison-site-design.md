# BandingDuit: design

*BandingDuit is a working name ("banding" means compare). Rename it freely.*
Size: a project. Status: waiting for your approval.

## 1. Why

A portfolio piece: a Malaysian financial comparison website, in the spirit of comparison sites
such as RinggitPlus, with its own brand, design and writing. The people to impress are recruiters
and engineers who open the live link, then skim the code repository.

## 2. Goals, non-goals, anti-goals

**Goals**
- A live public website that works on phones and computers.
- Professional engineering practice that a reviewer can see.
- Shows: React/Next.js, TypeScript, Node, Python, GraphQL, webhooks, OAuth, RAG with pgvector,
  Docker and data masking.
- You can run it and change its content without reading code.

**Not in the first version:** real banks or real rates, earning money, visitor accounts, loans or
insurance, Bahasa Melayu, n8n, AI phone calls, a custom domain.

**Anti-goals (these make it a failure)**
- Looks like real financial advice or a real bank offer.
- Many half-working features.
- A broken or blank page when a reviewer visits.
- Anything that costs money without your approval.

## 3. Constraints

- Free tools only. Your Claude Code subscription is for building. If something has no free option,
  ask you before using it.
- You have little coding experience and won't read the code much, so automated tests are the safety
  net, and instructions are written in plain language.

## 4. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| A. One Next.js app with a ready-made admin (Payload) | Simplest and most reliable; shows fewer technologies | Not picked |
| B. Separate website, API and AI service | Shows more skills; more moving parts and slower to wake on free hosting | **Picked by you**, without requiring n8n |
| C. WordPress | Quickest; says little about engineering | Not picked |

## 5. What people see

**Visitors**
- Home page.
- Credit card list with filters: annual fee, cashback, travel, minimum income. Amounts in RM.
- Card page, and side-by-side comparison of up to 3 cards.
- A few short guides.
- "Ask" box: answers questions using only the site's cards and guides, and links its sources.
  It says so when it doesn't know.
- "Request a callback" form (demo): name, phone, email, card of interest. A clear notice asks
  visitors to enter made-up details.

**Admin (you)**
- Sign in with GitHub. Only accounts on an allow-list get in.
- Add, edit and hide cards and guides.
- See callback requests with phone and email masked (for example `01X-XXX 4567`,
  `a***@example.com`). Revealing one is recorded in a log.

**Reviewers**
- A "view demo admin" button: read-only, masked sample data, no reveal.

Starting content, all made up: 4 banks, 12 cards, 5 guides. Every page states it is a demo.

## 6. How it is built

```
Browser -> web (Next.js, TypeScript)
             |
             v
           api (Node, TypeScript, GraphQL) ----> signed webhook -> Discord message
             |                  |
             v                  v
   db (Postgres + pgvector)    ai (Python, FastAPI) ----> Gemini
```

- **web:** public pages and admin screens. Card and guide pages are pre-built and cached, so they
  appear quickly even when the other services are asleep.
- **api:** the only door to cards, guides and callback requests. Handles sign-in checks and masking.
- **ai:** turns cards and guides into vectors and asks Gemini to answer from the relevant ones. Only
  the api calls it. *Changed in stage 4:* the api stores and searches the vectors, so that it stays the
  only door to the content and ai needs no database password.
- **Local:** one Docker command starts everything.
- **Repository:** one public GitHub repository holding all three services.

## 7. Free services

| Need | Service | Catch |
|---|---|---|
| Website hosting | Vercel Hobby | Non-commercial use only |
| api and ai hosting | Render free web services | Sleep after 15 minutes idle, up to 1 minute to wake; 750 hours a month |
| Database | Neon free | About 1 GB per project |
| AI model and embeddings | Gemini API free tier | Low limits that can change; Google may use what is sent to improve its products |
| Code and automated checks | GitHub, GitHub Actions | Free for a public repository |
| Sign-in | GitHub OAuth | none |
| Webhook receiver | Discord | none |
| Local running | Docker Desktop | Free for personal use |

**Unconfirmed (check at sign-up):** which Gemini embedding model is free now, and whether Render asks
for a payment card. If either would cost money, stop and ask you.

## 8. When things go wrong

- **Sleeping service:** pages still show cached content; the Ask box and form show "waking up".
- **AI limit reached or AI down:** the Ask box says it is unavailable; the rest of the site works.
- **Discord fails:** the request is still saved, and the message is retried.
- **Bad input:** rejected with a clear message.

## 9. Safety and privacy

- Before a question goes to Gemini, remove anything shaped like a phone number, email address or
  Malaysian IC number. Ask visitors not to type personal details.
- Limit how often one visitor can use the Ask box and form.
- Secrets live in hosting settings, never in the repository.
- Masking happens in the api, so the browser never receives the full value unless revealed.
- Callback requests are deleted after 30 days.

## 10. What "industry standard" means here

- TypeScript strict mode, and type checks for Python.
- Tests for logic, for the services together, and for main visitor journeys in a real browser.
- GitHub runs all checks on every change; only passing changes are published.
- Accessibility and speed scores of 90 or more in Lighthouse on the main pages.
- README with a picture of the architecture, setup steps and the reasons behind key choices.

## 11. Build order

Each stage ends with something live that you can click.

1. Cards, database, api and website, online, with automated checks.
2. Admin with GitHub sign-in, and demo admin.
3. Callback form, masking and webhook.
4. Ask box (RAG).

## 12. What you will need to do

Create free accounts (GitHub, Vercel, Render, Neon, Google AI Studio, Discord) and paste their keys
into the hosting settings when asked, never into chat.

## 13. Left to the builder

Libraries, database layout, visual design, exact wording of sample content.
