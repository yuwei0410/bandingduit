# Put the website online

About four steps, all on free plans. Button names on these sites may differ slightly.

**If any site asks for a payment card or shows a price, stop and ask before going on.**
**Never paste passwords or connection strings into a chat or into the repository.**

## 1. Database (Neon)

1. Sign up at <https://neon.com> with your GitHub account.
2. Create a project named `bandingduit`, region **Singapore**.
3. Press **Connect**, turn **Connection pooling** off, and copy the connection string (it starts
   with `postgresql://`).
   Keep it for step 2 only.

## 2. API (Render)

1. Sign up at <https://render.com> with your GitHub account.
2. Choose **New**, then **Blueprint**, and pick the `bandingduit` repository.
3. When asked for `DATABASE_URL`, paste the string from step 1. Apply.
4. Wait until the service shows **Live**, then open its address with `/health` on the end.
   You should see `{"ok":true}`.

The database tables, the guides and the real products are created automatically when the API
starts.

## 3. Website (Vercel)

1. Sign up at <https://vercel.com> with your GitHub account, on the **Hobby** plan.
2. **Add New**, then **Project**, and import `bandingduit`.
3. Set **Root Directory** to `apps/web`. Vercel may suggest `apps/api`, which is the wrong one.
   The project type (Next.js) is set in `apps/web/vercel.json`.
4. Add an environment variable named `API_URL` whose value is the Render address
   followed by `/graphql`.
5. Deploy. The API must be awake, so open its `/health` address just before.

The Hobby plan is for non-commercial use only. Do not add paid or referral links.

## 4. Protect the main branch (GitHub)

Do this when stage 1 is finished, so the live site only changes when the checks pass.

In the repository: **Settings**, **Branches**, add a rule for `main`, turn on
**Require status checks to pass**, and select `test` and `e2e`.
After this, changes arrive through pull requests.

## 5. Turn on admin

Until this is done, the Admin page says it is not set up and the rest of the site works as usual.

1. **A secret for sessions.** This is a new random password that you make up now. You never type it to
   sign in: Render and Vercel share it, so the API can tell that a sign-in came from your website.
   Make it with a password manager or <https://bitwarden.com/password-generator/>: 50 characters,
   letters and digits only. Under 32 characters, admin stays off.
   - Render: the `bandingduit-api` service, **Environment**, add `SESSION_SECRET`.
     `ADMIN_GITHUB_IDS` should be there already, with the value `149868963`. If not, add it.
     Choose the save option that also deploys, and wait until the service shows **Live**.
     Refresh the page: if `SESSION_SECRET` is gone, it was not saved.
   - Do not use the example secret from `.env.example`: it is public, so anyone could sign in as you.
   - Vercel: the project's **Settings**, **Environment Variables**, add `SESSION_SECRET` with the
     same value, for **Production** only.
     Page: <https://vercel.com/yuwei0410s-projects/bandingduit/settings/environment-variables>
2. **Tell GitHub about the website.** On GitHub: your photo, **Settings**, **Developer settings**,
   **OAuth Apps**, **New OAuth App** (or **Register a new application**).
   Page: <https://github.com/settings/applications/new>
   - Homepage URL: `https://bandingduit.vercel.app`
   - Authorization callback URL: `https://bandingduit.vercel.app/api/auth/callback`
   - Leave **Device Flow** off.
3. GitHub now shows the app's page, with its **Client ID** near the top. Press **Generate a new
   client secret** and copy it straight away: GitHub shows it only once. In Vercel, for
   **Production** only, add them as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
4. Open the API's `/health` address to wake it, then redeploy the website in Vercel: **Deployments**,
   the newest one marked **Production**, its **⋯** menu, **Redeploy**. Settings only count from the
   next deployment.

Then check it: open **Admin** at the bottom of the website, look at the demo admin and sign out,
sign in with GitHub, change a card's short description, see it on the card's page after a refresh
or two, and change it back.

Admin has no delete button. To take a product or guide off the website, untick **Show on the website**.
Anyone can read hidden products and guides in the demo admin, so never put private text in them.

To sign everyone out at once, change `SESSION_SECRET` in both places and redeploy both.

## 6. Turn on Discord messages

The callback form works without this. Requests are saved and wait; their messages are sent once this
is done.

1. In Discord, make a server just for yourself: the **+** on the left, **Create My Own**.
2. Open the settings of a channel in it (the cog beside its name), then **Integrations**,
   **Webhooks**, **New Webhook**, and **Copy Webhook URL**. Anyone who has this address can post in
   the channel, so treat it like a password: never put it in a chat or in the repository.
3. In Render: the `bandingduit-api` service, **Environment**, add `DISCORD_WEBHOOK_URL` with that
   address. `WEBHOOK_SECRET` should be there already, made up by Render. If not, add it with 50 random
   letters and digits. Choose the save option that also deploys, and wait for **Live**.

Then check it: send the form on the website with made-up details. A message appears in Discord within
a minute or so. Open **Admin**, **Callback requests**, and press **Reveal phone and email**.

If the Discord address ever leaks, delete the webhook in Discord, make a new one, and replace the
value in Render.

Old requests are deleted by a daily job in Vercel named `upkeep`. It is set in `apps/web/vercel.json`,
starts working with the next deployment, and is part of the free plan.

## 7. Turn on the Ask box

Until this is done, the Ask box says it is not available and the rest of the site works as usual.
**Do not set up billing with Google.** Without it the key can never cost money.

1. **A free key.** On <https://aistudio.google.com> sign in, choose **Get API key**, then **Create API
   key**. Treat it like a password.
2. **The AI service.** In Render, the `bandingduit` Blueprint creates a second service named
   `bandingduit-ai` after the merge, on the **Free** plan. If it is not there, open the Blueprint and
   press **Manual Sync**. In its **Environment**:
   - Add `GEMINI_API_KEY` with the key.
   - Check that `AI_SECRET` is there. If not, copy the value from `bandingduit-api`; if that has none
     either, make up 50 random letters and digits and add them to both.

   Save and deploy. Open its address with `/health` on the end. You should see `{"ok":true}`.
3. **Connect the two.** In `bandingduit-api`, **Environment**, add `AI_URL` with the exact address shown
   at the top of `bandingduit-ai`, such as `https://bandingduit-ai.onrender.com`. Do not guess it: a
   wrong address could belong to somebody else. Save and deploy.

Then ask `Which cards have no annual fee?` on the website. The first question is the slowest,
because all products and guides are indexed then.

If the key ever leaks, delete it in Google AI Studio, make a new one and replace the value in Render.

Both services share 750 free hours a month. The AI service only wakes for questions, so this is
plenty. If the hours ever run out, Render stops both until the next month. The website keeps showing
its saved pages.

## Going back after the old tables are gone

Migration `0005` removed the first version's tables of made-up cards and banks. An API from before it
cannot start against the database any more, so **Rollback** in Render is not enough on its own. First
restore the database in Neon to a time before that deploy. Neon keeps 6 hours of history, so this only
works for 6 hours, and whatever was saved after that time is lost. Then roll the API back straight
away. If the new API started again in between (a restart or a wake-up applies `0005` again), restore
the database once more.

## Check it works

- The API `/health` address shows `{"ok":true}`.
- The website's Credit cards, Savings accounts and Investments pages list their products, each with
  the source and date of its figures.
- Leave it for 20 minutes, then open the Credit cards page again. It should appear quickly,
  although the API is asleep.

## If it does not work

- **Render log says "Check DATABASE_URL":** the connection string is wrong or incomplete. Copy it
  again from Neon and replace the value in Render (the service's **Environment** page). The line
  starting "Reason" says what went wrong.
- **Vercel build says "Could not reach the API":** check that `API_URL` ends in `/graphql`, open the
  API's `/health` address to wake it, then redeploy.
- **Admin says it is not set up:** `SESSION_SECRET` is missing, shorter than 32 characters, or not
  the same in Render and Vercel. Redeploy the website after changing it. If the Render log says
  "Admin is off", the problem is the value in Render.
- **GitHub says the redirect_uri is not associated with the application:** the callback URL in the
  GitHub app must be exactly `https://bandingduit.vercel.app/api/auth/callback`.
- **Admin says GitHub could not complete the sign-in:** try again. If it stays, generate a new client
  secret on GitHub, replace `GITHUB_CLIENT_SECRET` in Vercel and redeploy.
- **Admin says your account is not on the owner list:** `ADMIN_GITHUB_IDS` in Render must hold your
  GitHub account number, not your username. It is the `id` at <https://api.github.com/users/yuwei0410>.
  Change it in `render.yaml`, because Render copies the value from there.
- **The callback form says it is not available:** `SESSION_SECRET` is missing or not the same in Render
  and Vercel. See step 5.
- **Requests in Admin say "Not on Discord yet":** look in the Render log. "Discord messages are off"
  means that a setting from step 6 is missing or wrong. "Discord answered 404" means that the webhook
  was deleted: make a new one. Anything else is tried again by itself, at the latest the next day.
- **The Ask box says it is not available:** look in the Render log of `bandingduit-api`.
  - "The Ask box is off": `AI_URL` or `AI_SECRET` is missing or wrong.
  - "401 (wrong secret)": `AI_SECRET` is not the same in both services.
  - "503 (not set up)": `GEMINI_API_KEY` is missing in `bandingduit-ai`.
  - "502 (limit)": Google's free limit is used up. It works again by itself, at the latest the next day.
  - "502 (failed)": Google refused or did not answer. Try again later. If it stays, the key may be
    wrong, or Google may have retired a model: ask Claude to check.
- **The Ask box keeps saying it is waking up:** open the `/health` address of `bandingduit-ai`. If it
  does not answer after 2 minutes, `AI_URL` is wrong or the service has failed.
  If it does answer, ask again. The Render log of `bandingduit-api` shows the last answer it got.
- **GitHub shows a red cross:** open the run and copy the failing part to Claude.

## Results

Online since 24 December 2026, all on free plans.

- Website (Vercel): <https://bandingduit.vercel.app>
- API (Render): <https://bandingduit-api.onrender.com/health>
- Database: Neon, Singapore

Checked on the live site that day:

- All 12 card pages and 5 guides open, and all 5 browser tests pass.
- Lighthouse, one run per page on 4 pages: performance 98 to 99, accessibility 100.
- After 21 minutes without visitors, the Credit cards page opened in 0.3 seconds. The API was asleep
  and took 23 seconds to wake.

Admin was turned on the same day. Checked on the live site:

- The owner list first held a wrong account number. It was corrected before admin was turned on.
- GitHub sign-in, changing a card, adding a card and hiding it work, and the public pages follow
  after a refresh or two.
- The demo admin opens all 17 edit pages with the form locked. Saving as the demo user was not tried
  on the live site; the automated tests cover it.
- Signed-out visitors who open an edit page are sent back to the Admin page.
- Lighthouse was not repeated on the live site after admin was turned on.
- One hidden test card, Awan Lite Test, was left in the admin list. It was removed later that day,
  directly in the database, because the admin can only hide cards.

The callback form (stage 3) went live the same day. Checked on the live site:

- A request with made-up details arrived in Discord, and the owner could reveal its phone and email.
- The demo admin sees only the three made-up samples and has no reveal buttons, while a visitor's
  request is saved.
- The API refuses to list requests for anyone who is not signed in.
- The `upkeep` job was started by hand in Vercel and succeeded. Nothing was 30 days old yet, so the
  deleting itself is only covered by the automated tests.
- Browser tests: 12 passed and 8 that change data were skipped.
- Not checked yet: the first automatic `upkeep` run, due 25 December at about 3 am Malaysian time.
- Lighthouse was not repeated on the live site after stage 3.

The Ask box (stage 4) went live the same day. Checked on the live site:

- `Which card has the highest cashback?` was answered correctly, with its source, in 10 seconds.
- The AI service refuses calls without the secret, and no question appears in the Render logs.
- Browser tests: 13 passed and 12 that change data or use up questions were skipped.
- Lighthouse, one run on the Ask page: performance 98, accessibility 100.
- **Found:** after a quiet spell, the first question failed twice with "still waking up". Once the API did
  not start during 45 seconds of calls from Vercel. Once the AI service did not start during 80 seconds of
  calls from the API. Calls from outside woke both, in 18 to 38 seconds. Render does not explain this
  in what we could find. Since then the visitor's browser wakes them, and the website waits longer.
- Not checked yet: the first question after a quiet spell with that change.
- Not tried on the live site: an answer after an edit. The live site is never edited to test, and the
  automated tests cover it.

Real credit cards replaced the made-up ones on 25 December 2026. Checked on the live site that day:

- The five real cards are listed, each with its source link and date. The 15 pages opened show the new
  notice and no made-up card.
- An old card's address says "Page not found", and the old comparison address leads to the card list.
- `Which cards have no annual fee?` was answered with three cards and links to its sources.
- A callback request with made-up details arrived in Discord and in Admin.
- Browser tests: 17 passed and 13 that change data or use up questions were skipped.
- Lighthouse, one run per page: performance 99 on the card list and 97 on a comparison, accessibility 100
  on both.
- Not tried on the live site: changing a product in Admin. The automated tests cover it.

Savings accounts (step 2) went live on 25 December 2026. Checked on the live site that day, only by reading and asking:

- The savings list shows the five accounts. Each account's page has its source link and date, and every rate that
  takes conditions shows them. The home page, the comparison and the callback form open and mention savings.
- `Which savings account has the highest rate?` was answered in 8 seconds with the rate's conditions, end date and
  two sources.
- Not tried on the live site: the filters and ticking accounts to compare, a callback request about an account,
  changing an account in Admin, the browser tests and Lighthouse. The automated tests cover the first three.

The old card tables were removed on 26 December 2026 (step 1, part 3). Checked on the live site that day, only by
reading and asking:

- The API started and the database upgraded. `cards` and `banks` are gone, both earlier callback requests are still
  there with their product, and the 10 products shown have their passages for the Ask box.
- The list, comparison, product, guide, callback, Ask and admin pages open. An old card's address says
  "Page not found", and the old `cards` question is refused.
- `Which savings account has the highest rate?` was answered with its conditions and two sources.
- Not tried on the live site: a callback request and Admin's own lists, which need signing in or sending data.

Investments part 1 (step 3) went live on 26 December 2026. Checked on the live site that day, only by reading:

- `/health` answers.
- The API lists the five providers.
- The website opens the home, card, savings and callback pages as before, and `/investments` says not found.
- Nothing else was tried.

Investments (step 3) went fully live on 26 December 2026. Checked on the live site that day, only by reading and asking:

- The investments list shows the five providers. The `Type` filter shows the two robo-advisors and `Reset filters` brings
  all five back. Moomoo and Wahed compare side by side, the callback form offers investments, and Wahed's page shows its
  source and date.
- `What is the yearly fee of Wahed?` was answered with both fee steps, the minimum charge, fund costs left to the
  provider, the date and its source.
- `Which investment app should I use?` got no advice: the Ask box said it could not find that.
- Not tried on the live site: a callback request, changing a provider in Admin, the browser tests and Lighthouse.
