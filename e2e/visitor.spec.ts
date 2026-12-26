import { expect, type Page, test } from '@playwright/test';
import { expectNotice, listed, overflow } from './page';

// What the filter tests rely on in seed-products.ts:
// - HLB WISE has a known annual fee above zero, so "Max annual fee 0" hides it.
// - Maybank 2 Gold, PB Quantum Visa and CIMB Travel Platinum have a known annual fee of zero.
// - Every seeded card has a known minimum income, so a very low income hides them all.
// - PB Quantum Visa's known minimum income is higher than that of the other seeded cards.
const MAYBANK = 'Maybank 2 Gold';
const PB = 'PB Quantum Visa';
const CIMB = 'CIMB Travel Platinum';
const RHB = 'RHB Shell Visa';
const HLB = 'HLB WISE';
const PICKED = '/compare/cards?pick=maybank-2-gold,pb-quantum-visa,cimb-travel-platinum';

// What the savings tests rely on: AEON Bank's account is Shariah-compliant and GXBank's is not.
// Ryt Bank's has long conditions, which must not widen a phone screen.
const GX = 'GXBank GX Account';
const AEON = 'AEON Bank Savings Account-i';
const RYT = 'Ryt Bank Savings Account';
const PICKED_SAVINGS = '/compare/savings?pick=ryt-bank-savings-account,aeon-bank-savings-account-i,'
  + 'gxbank-gx-account';

// What the investment tests rely on: Moomoo is a trading app, and StashAway and Wahed are
// robo-advisors. Rakuten Trade's long fee sentence must not widen a phone screen.
const MOOMOO = 'Moomoo';
const STASHAWAY = 'StashAway';
const WAHED = 'Wahed';
const PICKED_INVESTMENTS = '/compare/investments?pick=moomoo,rakuten-trade,wahed';

const tick = (page: Page, name: string) => page.getByLabel(`Compare ${name}`, { exact: true });
const card = (page: Page, name: string) =>
  page.getByRole('article').filter({ has: page.getByRole('link', { name, exact: true }) });
const column = (page: Page, name: string) => page.getByRole('columnheader', { name, exact: true });

test('filter, compare and read', async ({ page }) => {
  await page.goto('/cards');
  await expectNotice(page);
  const all = await listed(page);
  expect(all.shown).toBe(all.total);
  await expect(card(page, HLB)).toHaveCount(1);

  await page.getByLabel('Max annual fee (RM)').fill('0');
  await expect(card(page, HLB)).toHaveCount(0);
  await expect(card(page, MAYBANK)).toHaveCount(1);
  const filtered = await listed(page);
  expect(filtered.shown).toBeLessThan(all.total);
  await expect(page.getByRole('article')).toHaveCount(filtered.shown);

  await tick(page, MAYBANK).check();
  await tick(page, CIMB).check();
  await page.getByRole('link', { name: /^Compare/ }).click();
  await expect(column(page, MAYBANK)).toBeVisible();
  await expect(column(page, CIMB)).toBeVisible();

  await page.getByRole('link', { name: 'Guides' }).click();
  await page.getByRole('link', { name: 'Cashback or points: which suits you?' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cashback or points');
});

test('no match offers a reset', async ({ page }) => {
  await page.goto('/cards');
  const { total } = await listed(page);
  // A card with an unknown income stays listed, whatever is typed. No seeded card is one.
  const unknown = await page.getByRole('article').locator('div')
    .filter({ hasText: /^Minimum yearly incomeCheck with provider$/ }).count();

  await page.getByLabel('Your yearly income (RM)').fill('1000');
  await expect(page.getByRole('article')).toHaveCount(unknown);
  await expect(page.getByText('No cards match these filters.')).toBeVisible({ visible: unknown === 0 });
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.getByRole('article')).toHaveCount(total);
});

test('no more than 3 cards can be ticked', async ({ page }) => {
  await page.goto('/cards');
  for (const name of [MAYBANK, PB, CIMB]) await tick(page, name).check();
  await expect(tick(page, RHB)).toBeDisabled();
  await tick(page, MAYBANK).uncheck();
  await expect(tick(page, RHB)).toBeEnabled();
});

test('ticked cards hidden by a filter can still be removed', async ({ page }) => {
  await page.goto('/cards');
  for (const name of [HLB, MAYBANK, PB]) await tick(page, name).check();
  await page.getByLabel('Max annual fee (RM)').fill('0');
  await expect(tick(page, HLB)).toHaveCount(0);
  await expect(tick(page, CIMB)).toBeDisabled();
  await expect(page.getByText('You can compare up to 3 cards.')).toBeVisible();

  await page.getByRole('button', { name: `Remove ${HLB}` }).click();
  await expect(tick(page, CIMB)).toBeEnabled();
  await expect(page.getByText('You can compare up to 3 cards.')).toBeHidden();
});

test('going back keeps ticks and filters', async ({ page }) => {
  await page.goto('/cards');
  await page.getByLabel('Travel perks').check();
  await page.getByLabel('Max annual fee (RM)').fill('0');
  await page.getByLabel('Your yearly income (RM)').fill('60,000');
  await tick(page, CIMB).check();
  await expect(card(page, HLB)).toHaveCount(0);
  const { shown } = await listed(page);
  await page.getByRole('link', { name: /^Compare/ }).click();
  await expect(column(page, CIMB)).toBeVisible();

  await page.goBack();
  await expect(page.getByLabel('Travel perks')).toBeChecked();
  await expect(page.getByLabel('Max annual fee (RM)')).toHaveValue('0');
  await expect(page.getByLabel('Your yearly income (RM)')).toHaveValue('60,000');
  await expect(tick(page, CIMB)).toBeChecked();
  await expect(page.getByRole('article')).toHaveCount(shown);
  expect(page.url()).not.toContain('60');
});

test('the home page leads to savings accounts, and two can be compared', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Savings accounts' }).click();
  await expect(page).toHaveURL(/\/savings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Savings accounts' })).toBeVisible();

  await tick(page, GX).check();
  await tick(page, AEON).check();
  await page.getByRole('link', { name: 'Compare 2 accounts' }).click();
  await expect(page).toHaveURL(/\/compare\/savings\?pick=/);
  await expect(column(page, GX)).toBeVisible();
  await expect(column(page, AEON)).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Conditions for the highest rate' })).toBeVisible();
});

test('ticking Shariah-compliant shows fewer savings accounts', async ({ page }) => {
  await page.goto('/savings');
  const { total } = await listed(page);

  await page.getByLabel('Shariah-compliant', { exact: true }).check();
  await expect(card(page, GX)).toHaveCount(0);
  await expect(card(page, AEON)).toHaveCount(1);
  const { shown } = await listed(page);
  expect(shown).toBeLessThan(total);
  await expect(page.getByRole('article')).toHaveCount(shown);
});

test('the home page leads to investments, and two providers can be compared', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Investments' }).click();
  await expect(page).toHaveURL(/\/investments$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Investments' })).toBeVisible();

  await tick(page, MOOMOO).check();
  await tick(page, WAHED).check();
  await page.getByRole('link', { name: 'Compare 2 providers' }).click();
  await expect(page).toHaveURL(/\/compare\/investments\?pick=/);
  await expect(column(page, MOOMOO)).toBeVisible();
  await expect(column(page, WAHED)).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Yearly management fee' })).toBeVisible();
});

test('a chosen type shows fewer providers, survives going back and can be reset', async ({ page }) => {
  await page.goto('/investments');
  const { total } = await listed(page);
  const type = page.getByRole('combobox', { name: 'Type', exact: true });

  await type.selectOption('Robo-advisor');
  await expect(card(page, MOOMOO)).toHaveCount(0);
  await expect(card(page, WAHED)).toHaveCount(1);
  const { shown } = await listed(page);
  expect(shown).toBeLessThan(total);
  await expect(page.getByRole('article')).toHaveCount(shown);

  await tick(page, STASHAWAY).check();
  await tick(page, WAHED).check();
  await page.getByRole('link', { name: 'Compare 2 providers' }).click();
  await expect(column(page, WAHED)).toBeVisible();
  await page.goBack();
  await expect(type).toHaveValue('Robo-advisor');
  await expect(page.getByRole('article')).toHaveCount(shown);

  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(type).toHaveValue('');
  await expect(page.getByRole('article')).toHaveCount(total);
});

test('unknown card shows not found', async ({ page }) => {
  expect((await page.goto('/cards/nope'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('the old address of a made-up card answers not found, with a way home', async ({ page }) => {
  expect((await page.goto('/cards/awan-lite'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('an old comparison link ends on the card list', async ({ page }) => {
  await page.goto('/compare?cards=awan-lite');
  await expect(page).toHaveURL(/\/cards(\?cards=awan-lite)?$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Credit cards' })).toBeVisible();
  expect((await listed(page)).total).toBeGreaterThan(0);
});

test('a card says where its figures come from', async ({ page }) => {
  await page.goto('/cards/maybank-2-gold');
  await expect(page.getByText(/^Rates as of \d{1,2} \w+ \d{4}\. Source: /)).toBeVisible();
  const source = page.getByRole('article').getByRole('paragraph')
    .filter({ hasText: 'Rates as of' }).getByRole('link');
  await expect(source).toHaveAttribute('href', /^https:\/\//);
  await expect(source).toHaveText(/\S/);
});

test('every page shows the notice, word for word', async ({ page }) => {
  for (const path of ['/', '/cards', '/cards/maybank-2-gold', PICKED, '/savings',
    '/investments', '/guides/cashback-vs-points', '/ask', '/request-callback', '/admin', '/no-such-page']) {
    await page.goto(path);
    await expectNotice(page);
  }
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('pages fit a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', '/cards', '/cards/maybank-2-gold', PICKED, '/savings',
    '/savings/ryt-bank-savings-account', PICKED_SAVINGS, '/investments', '/investments/rakuten-trade',
    PICKED_INVESTMENTS, '/guides', '/request-callback']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // The comparison is filled in by the browser: measure it only once it is there.
    if (path === PICKED) await expect(column(page, CIMB)).toBeAttached();
    if (path === PICKED_SAVINGS) await expect(column(page, RYT)).toBeAttached();
    if (path === PICKED_INVESTMENTS) await expect(column(page, WAHED)).toBeAttached();
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
});
