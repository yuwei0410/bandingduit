import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { SignJWT } from 'jose';

// The same made-up secret as in docker-compose.yml. The live site has its own.
const LOCAL_SECRET = 'for-this-computer-only-never-used-online';
const site = process.env.BASE_URL ?? 'http://localhost:3000';
const isLocal = ['localhost', '127.0.0.1'].includes(new URL(site).hostname);

async function signIn(context: BrowserContext, id: string, login: string) {
  const value = await new SignJWT({ login })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(id).setIssuer('bandingduit-web').setAudience('bandingduit-api')
    .setIssuedAt().setExpirationTime('10m')
    .sign(new TextEncoder().encode(LOCAL_SECRET));
  await context.addCookies([{ name: 'session', value, url: site, httpOnly: true, sameSite: 'Lax' }]);
}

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
  await expect(page.getByText('All banks, cards and rates are made up')).toBeVisible();
  await expect(page.locator('a[href^="/admin/cards/"]')).toHaveCount(12);
  await expect(page.getByRole('link', { name: /^Add/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'Awan Lite' }).click();
  await expect(page.getByLabel('Card name')).toHaveValue('Awan Lite');
  await expect(page.getByLabel('Card name')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Back to the list' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'View demo admin' })).toBeVisible();
  await page.goto('/admin/cards/awan-lite');
  await expect(page.getByRole('button', { name: 'View demo admin' })).toBeVisible();
});

test('admin fits a phone and is kept out of search engines', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await page.getByRole('button', { name: 'View demo admin' }).click();
  await page.getByRole('link', { name: 'Awan Lite' }).click();
  await expect(page.getByLabel('Card name')).toBeVisible();
  const overflow = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
});

test.describe('the owner', () => {
  test.skip(!isLocal, 'These tests edit content, so they never run against the live site.');
  test.beforeEach(({ context }) => signIn(context, '149868963', 'yuwei0410'));

  test('edits a card and visitors see it', async ({ page }) => {
    await page.goto('/admin/cards/awan-lite');
    const summary = page.getByLabel('Short description');
    const before = await summary.inputValue();
    const text = `Edited at ${Date.now()}`;
    await summary.fill(text);
    await save(page);
    await eventually(page, '/cards/awan-lite', () =>
      expect(page.getByText(text)).toBeVisible({ timeout: 500 }));

    await page.goto('/admin/cards/awan-lite');
    await summary.fill(before);
    await save(page);
  });

  test('hides a card and brings it back', async ({ page }) => {
    const ownPage = async () => (await page.goto('/cards/rimba-fuel'))?.status();
    // An earlier run may have left an old "not found" page for one more visit.
    await expect(async () => expect(await ownPage()).toBe(200)).toPass({ timeout: 20_000 });
    for (const [shown, count] of [[false, 11], [true, 12]] as const) {
      await page.goto('/admin/cards/rimba-fuel');
      await page.getByLabel('Show on the website').setChecked(shown);
      await save(page);
      const row = page.getByRole('listitem').filter({ hasText: 'Rimba Fuel' });
      await expect(row).toHaveText(shown ? 'Rimba Fuel' : 'Rimba FuelHidden');
      // The very next visitor must not see a hidden card any more.
      if (!shown) expect(await ownPage()).toBe(404);
      await eventually(page, '/cards', () =>
        expect(page.getByRole('article')).toHaveCount(count, { timeout: 500 }));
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
    await eventually(page, path, () =>
      expect(page.getByText('<script>alert(1)</script>')).toBeVisible({ timeout: 500 }));
    await expect(page.getByText('First.', { exact: true })).toBeVisible();
    await expect(page.getByText('Second.', { exact: true })).toBeVisible();

    await page.goto(`/admin${path}`);
    await page.getByLabel('Show on the website').uncheck();
    await save(page);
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
    await page.goto('/admin/new-card');
    await page.getByLabel('Card name').fill('My new card');
    await page.getByLabel('Bank').selectOption({ index: 1 });
    await page.getByLabel('Annual fee (RM)').fill('abc');
    await page.getByLabel('Travel benefits').check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Please fix the marked fields.')).toBeVisible();
    await expect(page.getByLabel('Annual fee (RM)')).toHaveAttribute('aria-invalid', 'true');

    const isKept = async () => {
      await expect(page.getByLabel('Card name')).toHaveValue('My new card');
      await expect(page.getByLabel('Bank')).not.toHaveValue('');
      await expect(page.getByLabel('Annual fee (RM)')).toHaveValue('abc');
      await expect(page.getByLabel('Travel benefits')).toBeChecked();
    };
    await isKept();
    await context.clearCookies();
    await page.getByRole('button', { name: 'Save' }).click();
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
  await page.goto('/admin/new-card');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
});
