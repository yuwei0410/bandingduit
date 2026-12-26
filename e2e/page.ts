import { expect, type Page } from '@playwright/test';

/** Word for word the notice that every page shows. */
export const NOTICE = 'Demo website for a portfolio, not connected to any company shown. Rates and '
  + 'fees may be wrong or out of date: check with the provider. Not financial advice.';

export const expectNotice = (page: Page) => expect(page.getByRole('note')).toHaveText(NOTICE);

/** How many pixels the page is wider than the screen. */
export const overflow = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

/** What a product list says it shows. Read from the page, as the owner can add and hide products. */
export async function listed(page: Page) {
  const line = page.getByText(/^Showing \d+ of \d+ (cards|accounts|providers)$/);
  await expect(line).toBeVisible();
  const [shown, total] = (await line.innerText()).match(/\d+/g)!.map(Number);
  return { shown, total };
}
