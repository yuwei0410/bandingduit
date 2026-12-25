import { expect, type Page, test } from '@playwright/test';
import { expectNotice, listed, overflow } from './page';
import { isLocal, signIn } from './session';

const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/^Saved: /)).toBeVisible();
};

/** Opens a public page again until it shows the change: the first visit may still be the old one. */
const eventually = (page: Page, path: string, check: () => Promise<void>) =>
  expect(async () => {
    await page.goto(path);
    await check();
  }).toPass({ timeout: 20_000 });

test('the demo admin can look but not change anything', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Admin (demo available)' }).click();
  await page.getByRole('button', { name: 'View demo admin' }).click();
  await expect(page.getByText('you can look, but not change anything')).toBeVisible();
  await expectNotice(page);
  // At least the seeded cards: the owner may have added more.
  for (const name of ['Maybank 2 Gold', 'PB Quantum Visa', 'CIMB Travel Platinum',
    'RHB Shell Visa', 'HLB WISE']) {
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  }
  expect(await page.locator('a[href^="/admin/products/"]').count()).toBeGreaterThanOrEqual(5);
  await expect(page.getByRole('link', { name: /^Add/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'Maybank 2 Gold', exact: true }).click();
  await expect(page.getByLabel('Product name')).toHaveValue('Maybank 2 Gold');
  await expect(page.getByLabel('Product name')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Back to the list' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'View demo admin' })).toBeVisible();
  await page.goto('/admin/products/maybank-2-gold');
  await expect(page.getByRole('button', { name: 'View demo admin' })).toBeVisible();
});

test('admin fits a phone and is kept out of search engines', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await page.getByRole('button', { name: 'View demo admin' }).click();
  await page.getByRole('link', { name: 'Maybank 2 Gold', exact: true }).click();
  await expect(page.getByLabel('Product name')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test.describe('the owner', () => {
  test.skip(!isLocal, 'These tests edit content, so they never run against the live site.');
  test.beforeEach(({ context }) => signIn(context, '149868963', 'yuwei0410'));

  test('edits a card and visitors see it', async ({ page }) => {
    await page.goto('/admin/products/maybank-2-gold');
    const summary = page.getByLabel('Short description');
    const before = await summary.inputValue();
    const text = `Edited at ${Date.now()}`;
    try {
      await summary.fill(text);
      await save(page);
      await eventually(page, '/cards/maybank-2-gold', () =>
        expect(page.getByText(text)).toBeVisible({ timeout: 500 }));
    } finally {
      await page.goto('/admin/products/maybank-2-gold');
      await summary.fill(before);
      await save(page);
    }
  });

  test('hides a card and brings it back', async ({ page }) => {
    const ownPage = async () => (await page.goto('/cards/rhb-shell-visa'))?.status();
    const setShown = async (shown: boolean) => {
      await page.goto('/admin/products/rhb-shell-visa');
      await page.getByLabel('Show on the website').setChecked(shown);
      await save(page);
    };
    // An earlier run may have left an old "not found" page for one more visit.
    await expect(async () => expect(await ownPage()).toBe(200)).toPass({ timeout: 20_000 });
    // The list may be an old one too, from before an earlier run showed the card again.
    let total = 0;
    await eventually(page, '/cards', async () => {
      await expect(page.getByRole('link', { name: 'RHB Shell Visa', exact: true }))
        .toBeVisible({ timeout: 500 });
      total = (await listed(page)).total;
    });
    try {
      for (const [shown, count] of [[false, total - 1], [true, total]] as const) {
        await setShown(shown);
        const row = page.getByRole('listitem').filter({ hasText: 'RHB Shell Visa' });
        await expect(row).toHaveText(shown ? 'RHB Shell Visa' : 'RHB Shell VisaHidden');
        // The very next visitor must not see a hidden card any more.
        if (!shown) expect(await ownPage()).toBe(404);
        await eventually(page, '/cards', () =>
          expect(page.getByRole('article')).toHaveCount(count, { timeout: 500 }));
      }
    } finally {
      await setShown(true);
    }
  });

  test('a long cashback condition does not widen any page on a phone', async ({ page }) => {
    // 160 characters, the most that is accepted, starting with a long word that cannot wrap.
    const long = `${'W'.repeat(60)} ${'spending at many shops '.repeat(5)}`.slice(0, 159) + '.';
    expect(long).toHaveLength(160);
    const edit = '/admin/products/maybank-2-gold';
    const condition = page.getByLabel('What earns the highest cashback');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(edit);
    const before = await condition.inputValue();
    try {
      await condition.fill(long);
      await save(page);
      for (const path of ['/cards/maybank-2-gold',
        '/compare/cards?pick=maybank-2-gold,pb-quantum-visa,cimb-travel-platinum']) {
        await eventually(page, path, () =>
          expect(page.getByText(long)).toBeVisible({ timeout: 500 }));
        expect(await overflow(page), path).toBeLessThanOrEqual(0);
      }
      for (const path of ['/cards', '/request-callback?product=maybank-2-gold', edit]) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(await overflow(page), path).toBeLessThanOrEqual(0);
      }
      await expect(condition).toHaveValue(long);
    } finally {
      await page.goto(edit);
      await condition.fill(before);
      await save(page);
    }
  });

  test('adds a pasted guide: every line is a paragraph, and code is plain text', async ({ page }) => {
    const title = `Test guide ${Date.now()}`;
    await page.goto('/admin/new-guide');
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Short description').fill('A test.');
    await page.getByLabel('Text', { exact: true }).fill('First.\nSecond.\n\n<script>alert(1)</script>');
    page.on('dialog', () => { throw new Error('The script ran'); });
    await save(page);
    const path = `/guides/${title.toLowerCase().replaceAll(' ', '-')}`;
    try {
      await eventually(page, path, () =>
        expect(page.getByText('<script>alert(1)</script>')).toBeVisible({ timeout: 500 }));
      await expect(page.getByText('First.', { exact: true })).toBeVisible();
      await expect(page.getByText('Second.', { exact: true })).toBeVisible();
    } finally {
      await page.goto(`/admin${path}`);
      await page.getByLabel('Show on the website').uncheck();
      await save(page);
    }
    await eventually(page, '/guides', () =>
      expect(page.getByRole('link', { name: title })).toHaveCount(0, { timeout: 500 }));
  });

  test('a slow save is explained, and nothing can be typed that would be lost', async ({ page }) => {
    await page.goto('/admin/new-guide');
    await expect(page.getByText('Hidden items can still be read in the demo admin.')).toBeVisible();
    await page.getByLabel('Title').fill('Never saved'); // the other fields are empty
    await page.route('**/admin/new-guide', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 6_000));
      await route.continue();
    });
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    await expect(page.getByLabel('Title')).toBeDisabled();
    await expect(page.getByText('Waking up the service.')).toBeVisible({ timeout: 5_500 });
    await expect(page.getByText('Please fix the marked fields.')).toBeVisible();
    await expect(page.getByLabel('Title')).toBeEnabled();
    await expect(page.getByLabel('Title')).toHaveValue('Never saved');
  });

  test('mistakes and an ended session never lose what was typed', async ({ page, context }) => {
    await page.goto('/admin/new-product/cards');
    await page.getByLabel('Product name').fill('My new card');
    await page.getByLabel('Provider').fill('My bank');
    await page.getByLabel('Annual fee (RM)').fill('abc');
    await page.getByLabel('Travel perks').selectOption('yes');
    await page.getByRole('button', { name: 'Add card' }).click();
    await expect(page.getByText('Please fix the marked fields.')).toBeVisible();
    await expect(page.getByLabel('Annual fee (RM)')).toHaveAttribute('aria-invalid', 'true');

    const isKept = async () => {
      await expect(page.getByLabel('Product name')).toHaveValue('My new card');
      await expect(page.getByLabel('Provider')).toHaveValue('My bank');
      await expect(page.getByLabel('Annual fee (RM)')).toHaveValue('abc');
      await expect(page.getByLabel('Travel perks')).toHaveValue('yes');
    };
    await isKept();
    await context.clearCookies();
    await page.getByRole('button', { name: 'Add card' }).click();
    await expect(page.getByText('Your session has ended.')).toBeVisible();
    await isKept();
  });
});

test('a stranger is told that the account is not on the list', async ({ page, context }) => {
  test.skip(!isLocal, 'Needs the secret of this computer.');
  await signIn(context, '1', 'someone-else');
  await page.goto('/admin');
  await expect(page.getByText('The GitHub account someone-else is not on the owner list.'))
    .toBeVisible();
  await page.goto('/admin/new-product/cards');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});
