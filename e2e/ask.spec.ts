import { expect, type Page, test } from '@playwright/test';
import { expectNotice, overflow } from './page';
import { isLocal, signIn } from './session';

// Only one seeded card speaks of lounge visits, so this question has one answer.
const LOUNGE = 'How many airport lounge visits does CIMB Travel Platinum give?';

test('the menu opens the Ask box, with its notice', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: 'Ask' }).click();
  await expect(page.getByRole('heading', { name: 'Ask about products and guides' })).toBeVisible();
  await expect(page.getByText('Please do not type personal details')).toBeVisible();
  await expectNotice(page);
  await expect(page.getByRole('button', { name: 'Ask' })).toBeEnabled();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test.describe('asking', () => {
  test.skip(!isLocal, 'Questions use up the free daily limit, so these never run on the live site.');
  // A new pretended visitor each time, so that repeated runs do not reach the hourly limit.
  test.beforeEach(({ context }) => context.setExtraHTTPHeaders({
    'x-forwarded-for': `test-${crypto.randomUUID()}`,
  }));

  async function ask(page: Page, question: string) {
    await page.goto('/ask');
    await page.getByLabel('Your question').fill(question);
    await page.getByRole('button', { name: 'Ask' }).click();
  }

  test('an answer links to the card it came from', async ({ page }) => {
    await ask(page, LOUNGE);
    await expect(page.getByText(`You asked: ${LOUNGE}`)).toBeVisible();
    await expect(page.getByText('Stand-in answer: CIMB Travel Platinum')).toBeVisible();
    await expect(page.getByLabel('Your question')).toHaveValue(LOUNGE);
    await page.getByRole('link', { name: 'CIMB Travel Platinum', exact: true }).click();
    await expect(page).toHaveURL(/\/cards\/cimb-travel-platinum$/);
  });

  test('a question about something else gets no made-up answer', async ({ page }) => {
    await ask(page, 'What is the weather in Penang?');
    await expect(page.getByText('I could not find that in this site\'s products and guides.'))
      .toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sources' })).toHaveCount(0);
  });

  test('an empty question is marked, and a corrected one works', async ({ page }) => {
    await ask(page, ' ');
    await expect(page.getByText('Please fill this in.')).toBeVisible();
    await expect(page.getByLabel('Your question')).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel('Your question').fill(LOUNGE);
    await page.getByRole('button', { name: 'Ask' }).click();
    await expect(page.getByRole('link', { name: 'CIMB Travel Platinum', exact: true })).toBeVisible();
    await expect(page.getByText('Please fill this in.')).toHaveCount(0);
  });

  test('a hidden card is no longer a source', async ({ page, context }) => {
    await signIn(context, '149868963', 'yuwei0410');
    const show = async (shown: boolean) => {
      await page.goto('/admin/products/cimb-travel-platinum');
      await page.getByLabel('Show on the website').setChecked(shown);
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page).toHaveURL(/\/admin(\?.*)?$/);
    };
    await show(false);
    try {
      await ask(page, LOUNGE);
      await expect(page.getByText(`You asked: ${LOUNGE}`)).toBeVisible();
      await expect(page.getByText('CIMB Travel Platinum is a product')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'CIMB Travel Platinum', exact: true })).toHaveCount(0);
    } finally {
      await show(true);
    }
  });
});
