import { expect, test } from '@playwright/test';

test('filter, compare and read', async ({ page }) => {
  await page.goto('/cards');
  await expect(page.getByText('All banks, cards and rates are made up')).toBeVisible();
  await page.getByLabel('Travel perks').check();
  await expect(page.getByRole('article')).toHaveCount(4);
  await page.getByLabel('Compare Awan Miles').check();
  await page.getByLabel('Compare Pelangi Voyager').check();
  await page.getByRole('link', { name: /^Compare/ }).click();
  await expect(page.getByRole('columnheader', { name: 'Awan Miles' })).toBeVisible();

  await page.getByRole('link', { name: 'Guides' }).click();
  await page.getByRole('link', { name: 'Cashback or points: which suits you?' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cashback or points');
});

test('no match offers a reset', async ({ page }) => {
  await page.goto('/cards');
  await page.getByLabel('Your yearly income (RM)').fill('1000');
  await expect(page.getByText('No cards match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await expect(page.getByRole('article')).toHaveCount(12);
});

test('no more than 3 cards can be ticked', async ({ page }) => {
  await page.goto('/cards');
  for (const name of ['Awan Lite', 'Awan Miles', 'Rimba Fuel']) {
    await page.getByLabel(`Compare ${name}`).check();
  }
  await expect(page.getByLabel('Compare Ombak Online')).toBeDisabled();
  await page.getByLabel('Compare Awan Lite').uncheck();
  await expect(page.getByLabel('Compare Ombak Online')).toBeEnabled();
});

test('ticked cards hidden by a filter can still be removed', async ({ page }) => {
  await page.goto('/cards');
  for (const name of ['Awan Lite', 'Ombak Online', 'Rimba Fuel']) {
    await page.getByLabel(`Compare ${name}`).check();
  }
  await page.getByLabel('Travel perks').check();
  await expect(page.getByLabel('Compare Awan Lite')).toHaveCount(0);
  await expect(page.getByLabel('Compare Awan Miles')).toBeDisabled();
  await expect(page.getByText('You can compare up to 3 cards.')).toBeVisible();

  await page.getByRole('button', { name: 'Remove Awan Lite' }).click();
  await expect(page.getByLabel('Compare Awan Miles')).toBeEnabled();
  await expect(page.getByText('You can compare up to 3 cards.')).toBeHidden();
});

test('going back keeps ticks and filters', async ({ page }) => {
  await page.goto('/cards');
  await page.getByLabel('Travel perks').check();
  await page.getByLabel('Your yearly income (RM)').fill('60,000');
  await page.getByLabel('Compare Awan Miles').check();
  const shown = await page.getByRole('article').count();
  await page.getByRole('link', { name: /^Compare/ }).click();
  await expect(page.getByRole('columnheader', { name: 'Awan Miles' })).toBeVisible();

  await page.goBack();
  await expect(page.getByLabel('Travel perks')).toBeChecked();
  await expect(page.getByLabel('Your yearly income (RM)')).toHaveValue('60,000');
  await expect(page.getByLabel('Compare Awan Miles')).toBeChecked();
  await expect(page.getByRole('article')).toHaveCount(shown);
  expect(page.url()).not.toContain('60');
});

test('unknown card shows not found', async ({ page }) => {
  expect((await page.goto('/cards/nope'))?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('pages fit a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/', '/cards', '/compare?cards=awan-lite,awan-miles,rimba-fuel', '/guides']) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
