import { expect, test } from '@playwright/test';
import { accessible, h1, next, noSidewaysScroll, parentScreen, press } from './helpers';

const ED = /Go to the emergency department now/;
const MATERNITY = /Contact your maternity unit/;

test('library fits a phone, is accessible and offers urgent advice', async ({ page }) => {
  await page.goto('/');
  await h1(page, 'Choose a module');
  await noSidewaysScroll(page);
  await accessible(page);
  await page.getByText('Parent', { exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Emergency signs' })).toHaveCount(2);
  await expect(page.locator('.module-row')).toHaveCount(2);
});

test('umbilical hernia, parent: overview, then every page of every branch, then the summary', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.getByRole('link', { name: 'Umbilical hernia: a guide for parents' }).click();
  await parentScreen(page, 'Umbilical hernia: a guide for parents', ED);
  await press(page, 'Start');
  await expect(page.getByText('Most umbilical hernias don’t need surgery.')).toBeVisible();
  await expect(page.getByText('What is an umbilical hernia, and should I be worried?')).toBeVisible();

  const top = 'Umbilical hernia: the overview';
  const up = (title: string) => press(page, `Back to ${title}`);
  /** Open each link from a page, check it, and come back by name. */
  const visit = async (from: string, titles: string[]) => {
    for (const t of titles) {
      await h1(page, from);
      await press(page, t);
      await parentScreen(page, t, ED);
      await up(from);
    }
  };
  await parentScreen(page, top, ED);
  await press(page, 'For your appointment');
  await parentScreen(page, 'For your appointment', ED);
  await press(page, 'When is the best time to repair?');
  await parentScreen(page, 'When is the best time to repair?', ED);
  await visit('When is the best time to repair?', ['No pain, under 4 years', 'No pain, 4 to 5 years', 'No pain, older than 5 years', 'Pain that comes and goes, any age']);
  await expect(page.locator('.was-read')).toHaveCount(4);
  await up('For your appointment');
  await visit('For your appointment', ['What should I look for?']);
  await press(page, 'How do we decide?');
  await parentScreen(page, 'How do we decide?', ED);
  await press(page, 'Compare watch and wait with repair');
  await parentScreen(page, 'Compare the options', ED);

  // Equal weight: same width, side by side, and no invented numbers.
  const [a, b] = await page.locator('.compare thead th').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ w: Math.round(r.width), y: r.y })));
  expect(Math.abs(a.w - b.w)).toBeLessThanOrEqual(1);
  expect(a.y).toBe(b.y);
  await expect(page.locator('.icons')).toHaveCount(0);
  await expect(page.locator('.no-figure')).toHaveCount(5);
  await up('How do we decide?');
  await up('For your appointment');
  await up(top);

  for (const [hub, pages] of [
    ['About surgery', ['Getting ready for the day', 'The operation', 'The anaesthetic', 'What can go wrong?']],
    ['Aftercare', ['Pain relief at home', 'Looking after the wound', 'School, sport and swimming', 'When should I call, and who?']],
  ] as const) {
    await press(page, hub);
    await parentScreen(page, hub, ED);
    await visit(hub, [...pages]);
    await up(top);
  }
  await press(page, 'Make my summary for the appointment');
  await parentScreen(page, 'Questions for the surgeon', ED);
  await page.getByLabel('What happens if we wait?').check();
  await page.getByLabel('Your own questions').fill('Can she swim?');
  await next(page);
  await parentScreen(page, 'What matters to you', ED);
  await page.getByLabel('Having more time to decide').check();
  await next(page);
  await parentScreen(page, 'Your summary for the consultation', ED);
  for (const t of ['What happens if we wait?', 'Can she swim?', 'Having more time to decide', 'School, sport and swimming']) await expect(page.locator('main').getByText(t, { exact: true })).not.toHaveCount(0);
  await expect(page.getByText(/score/i)).toHaveCount(0);

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.compare')).toBeVisible();
  await expect(page.locator('main .urgent-card')).toContainText('Go to the emergency department now');
  await expect(page.locator('.draft-banner')).toBeVisible();
  await expect(page.locator('.player-nav')).toBeHidden();
});

test('refreshing keeps the place and ticks but never the typed notes', async ({ page }) => {
  await page.goto('/#play-antenatal-hydronephrosis-parent');
  await press(page, 'Start');
  await next(page);
  await press(page, 'I’ve finished reading');
  await page.getByLabel('What don’t we know yet?').check();
  await page.getByLabel('Your own questions').fill('private words');
  await page.reload();
  await h1(page, 'Questions for your team');
  await expect(page.getByLabel('What don’t we know yet?')).toBeChecked();
  await expect(page.getByLabel('Your own questions')).toHaveValue('');
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(stored).not.toContain('private words');
});

test('antenatal hydronephrosis, parent: start to finish', async ({ page }) => {
  test.slow();
  await page.goto('/#play-antenatal-hydronephrosis-parent');
  await press(page, 'Start');
  await parentScreen(page, 'What the scan found', MATERNITY);
  await next(page);
  for (const name of ['Understanding the scan report', 'What happens during pregnancy', 'What happens after birth']) {
    await press(page, name);
    await parentScreen(page, name, MATERNITY);
    await next(page);
  }
  await press(page, 'I’ve finished reading');
  await parentScreen(page, 'Questions for your team', MATERNITY);
  await next(page);
  await parentScreen(page, 'What matters to you', MATERNITY);
  await next(page);
  await parentScreen(page, 'Your summary for the consultation', MATERNITY);
});

test('umbilical hernia, GP: wrong answer branches to a recap, then score, reflection and record', async ({ page }) => {
  await page.goto('/#play-umbilical-hernia-gp');
  await press(page, 'Start');
  for (const name of ['Assessment', 'Differentials', 'Red flags', 'When to refer', 'Counselling parents']) {
    await h1(page, name);
    await noSidewaysScroll(page);
    await accessible(page);
    await next(page);
  }
  await press(page, 'Send to the emergency department');
  await expect(page.getByRole('status')).toContainText('no emergency signs');
  await accessible(page);
  await next(page);
  await h1(page, 'Recap: no pain, under 4');
  await next(page);
  for (const answer of ['Arrange surgical review', 'Go to the emergency department now', /not having surgery is a valid outcome/]) {
    await press(page, answer);
    await next(page);
  }
  await h1(page, 'Your result and reflection');
  await expect(page.getByText('3 out of 4')).toBeVisible();
  await page.getByLabel(/What will you do differently/).fill('Lead with the main message');
  await expect(page.getByText('This is not a CPD certificate.')).toBeVisible();
  await noSidewaysScroll(page);
  await accessible(page);
  await press(page, 'Exit');
  await expect(page.getByText(/Umbilical hernia: assess, refer and counsel: 3 out of 4/)).toHaveCount(1);
});

test('antenatal hydronephrosis, GP: start to finish', async ({ page }) => {
  await page.goto('/#play-antenatal-hydronephrosis-gp');
  await press(page, 'Start');
  for (let i = 0; i < 5; i++) {
    await noSidewaysScroll(page);
    await next(page);
  }
  await press(page, /Here is what we know/);
  await next(page);
  await press(page, 'Assume the hospital has arranged it');
  await next(page);
  await h1(page, 'Recap: closing the loop');
  await next(page);
  await expect(page.getByText('1 out of 2')).toBeVisible();
});

test('training course runs on the same player and shows topics to review', async ({ page }) => {
  await page.goto('/#play-how-to-make-a-module');
  await press(page, 'Start');
  await next(page);
  await next(page);
  await press(page, 'The video scripts');
  await next(page);
  await next(page);
  await next(page);
  await expect(page.getByRole('img', { name: 'Losing it: 5 in 100' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Losing it: 5 in 100' }).locator('.on')).toHaveCount(5);
  await accessible(page);
  await next(page);
  await press(page, 'A source and a review date');
  await next(page);
  await next(page);
  await press(page, /Which topic would you like/);
  await next(page);
  await next(page);
  await press(page, 'It goes back to draft');
  await next(page);
  await expect(page.getByText('Planning: 0 out of 1')).toBeVisible();
  await expect(page.getByText('3 out of 4')).toBeVisible();
});
