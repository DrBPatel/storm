import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const h1 = (page: Page, name: string | RegExp) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
export const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
export const next = (page: Page) => press(page, 'Continue');

export async function noSidewaysScroll(page: Page) {
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(content).toBeLessThanOrEqual(screen);
}

export async function accessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
}

/** Every parent screen: DRAFT shown, urgent advice opens and closes in place, fits, accessible. */
export async function parentScreen(page: Page, name: string, action: RegExp) {
  await h1(page, name);
  await expect(page.locator('.draft-banner')).toContainText('DRAFT');
  await noSidewaysScroll(page);
  await accessible(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const urgent = page.getByRole('button', { name: 'Emergency signs' });
  await expect(urgent).toBeInViewport();
  await urgent.click();
  await expect(page.getByRole('dialog').getByText(action)).toBeVisible();
  await press(page, 'Close and go back');
  await expect(page.getByRole('dialog')).toBeHidden();
  await h1(page, name);
}
