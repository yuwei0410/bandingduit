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

The database tables and sample cards are created automatically when the API starts.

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

Admin has no delete button. To take a card or guide off the website, untick **Show on the website**.
Anyone can read hidden cards and guides in the demo admin, so never put private text in them.

To sign everyone out at once, change `SESSION_SECRET` in both places and redeploy both.

## Check it works

- [x] The API `/health` address shows `{"ok":true}`.
- [x] The website's Credit cards page shows 12 cards.
- [x] Leave it for 20 minutes, then open the Credit cards page again. It should appear quickly,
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
- One hidden test card, Awan Lite Test, is left in the admin list.
