import { expect, type Page, test } from '@playwright/test';
import { isLocal, signIn } from './session';

const NOTICE = 'Please enter made-up details, not your real ones. Nobody will call you.';

const overflow = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

test('the form opens from a card, with that card chosen and both notices', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/cards/awan-lite');
  await page.getByRole('link', { name: 'Request a callback about this card (demo)' }).click();
  await expect(page.getByLabel('Card of interest')).toHaveValue('awan-lite');
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page.getByText('All banks, cards and rates are made up')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('the form opens from the menu, and with a link to an unknown card', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Request a callback' }).click();
  await expect(page.getByLabel('Card of interest')).toHaveValue('');
  await page.goto('/request-callback?card=nope');
  await expect(page.getByLabel('Card of interest')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
});

test('the demo admin sees only masked samples', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin');
  await page.getByRole('button', { name: 'View demo admin' }).click();
  await page.getByRole('link', { name: 'Callback requests' }).click();
  await expect(page.getByText('these are made-up samples')).toBeVisible();
  const requests = page.getByRole('main').getByRole('listitem');
  await expect(requests).toHaveCount(3);
  await expect(requests.first()).toContainText('01X-XXX 0101');
  await expect(requests.first()).toContainText('a***@example.com');
  await expect(page.getByRole('button', { name: /Reveal/ })).toHaveCount(0);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test.describe('sending', () => {
  test.skip(!isLocal, 'These tests save requests, so they never run against the live site.');
  // A new pretended visitor each time, so that repeated runs do not reach the hourly limit.
  test.beforeEach(({ context }) => context.setExtraHTTPHeaders({
    'x-forwarded-for': `test-${crypto.randomUUID()}`,
  }));

  test('mistakes are marked, and the corrected request reaches the owner masked',
    async ({ page, context }) => {
      const name = `Test ${Date.now()}`;
      await page.goto('/request-callback?card=rimba-green');
      await page.getByLabel('Name').fill(name);
      await page.getByLabel('Mobile number').fill('123');
      await page.getByLabel('Email').fill('visitor@example.com');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect(page.getByText('Please fix the marked fields and press Send again.')).toBeVisible();
      await expect(page.getByLabel('Mobile number')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'false');
      await expect(page.getByLabel('Name')).toHaveValue(name);
      await expect(page.getByLabel('Card of interest')).toHaveValue('rimba-green');

      await page.getByLabel('Mobile number').fill('+60 12-345 6789');
      await page.getByRole('button', { name: 'Send' }).click();
      await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
      await expect(page).toHaveURL(/\/request-callback\/thanks$/);

      await signIn(context, '149868963', 'yuwei0410');
      await page.goto('/admin/requests');
      const request = page.getByRole('listitem').filter({ hasText: name });
      await expect(request).toContainText('01X-XXX 6789');
      await expect(request).toContainText('v***@example.com');
      await expect(request).toContainText('Rimba Green');
      expect(await page.content()).not.toContain('visitor@example.com');

      await request.getByRole('button', { name: /^Reveal phone and email/ }).click();
      await expect(request).toContainText('012-345 6789');
      await expect(request).toContainText('visitor@example.com');
      await page.reload();
      await expect(request).toContainText('Revealed by yuwei0410');
      await expect(request).not.toContainText('012-345 6789');
    });

  test('sending again after a lost answer saves one request', async ({ page, context }) => {
    const name = `Twice ${Date.now()}`;
    await page.goto('/request-callback?card=awan-lite');
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Mobile number').fill('012-345 6789');
    await page.getByLabel('Email').fill('first@example.com');
    let lost = 0;
    const attempts: (string | undefined)[] = [];
    await page.route('**/request-callback?card=awan-lite', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      attempts.push(/name="(?:_?\d+_)?attempt"\s+(\d+)/.exec(route.request().postData() ?? '')?.[1]);
      if (lost++) return route.continue();
      await route.fetch(); // the website gets it, but its answer never arrives
      await route.abort();
    });
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('your request is only saved once')).toBeVisible();
    await page.getByLabel('Email').fill('second@example.com');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();
    expect(attempts).toEqual(['1', '2']);

    await signIn(context, '149868963', 'yuwei0410');
    await page.goto('/admin/requests');
    const request = page.getByRole('listitem').filter({ hasText: name });
    await expect(request).toHaveCount(1);
    await expect(request).toContainText('s***@example.com');
  });
});
