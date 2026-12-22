import { expect, test, type Page } from '@playwright/test';
import { accessible, h1, next, noSidewaysScroll, press } from './helpers';

/** A stand-in for the hosted page's saved data and file saving. */
const host = (page: Page) =>
  page.addInitScript(() => {
    const read = () => JSON.parse(localStorage.getItem('fake-host') ?? '{}') as Record<string, Record<string, unknown>>;
    const listeners: (() => void)[] = [];
    const write = (d: object) => { localStorage.setItem('fake-host', JSON.stringify(d)); listeners.forEach((l) => l()); };
    const saved: { filename: string; data: string }[] = [];
    Object.assign(window, {
      saved,
      print: () => { throw new Error('print is blocked'); },
      confirm: () => { throw new Error('confirm is blocked'); },
      claude: {
        use: async (name: string) => name === 'downloads' ? { save: async (f: { filename: string; data: string }) => void saved.push(f) } : {
          collection: () => ({
            onSnapshot: (cb: (s: unknown) => void) => {
              const send = () => cb({ metadata: { fromCache: false }, docs: Object.entries(read()).map(([id, d]) => ({ id, data: () => d })) });
              listeners.push(send);
              setTimeout(send, 20);
              return () => {};
            },
            doc: (id: string) => ({
              set: async (d: Record<string, unknown>) => write({ ...read(), [id]: d }),
              delete: async () => { const d = read(); delete d[id]; write(d); },
            }),
          }),
        },
      },
    });
  });
const otherDevice = async (page: Page) => {
  await page.evaluate(() => localStorage.removeItem('pathways.modules'));
  await page.reload();
};

test('hosted: edits follow you to another device, and reset removes them', async ({ page }) => {
  await host(page);
  await page.goto('/#edit-umbilical-hernia-parent');
  await page.getByRole('textbox', { name: 'Title' }).fill('Edited on my phone');
  await expect(page.getByText('Changes save as you go, with this page.')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fake-host') ?? '')).toContain('Edited on my phone');
  await otherDevice(page);
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Edited on my phone');
  await page.goto('/#create');
  await press(page, /^Reset Umbilical hernia/);
  await press(page, 'Undo changes');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fake-host'))).toBe('{}');
  await otherDevice(page);
  await expect(page.getByRole('button', { name: /^Reset/ })).toHaveCount(0);
});

test('hosted: an edit made while disconnected is not lost to an older saved copy', async ({ page }) => {
  await host(page);
  await page.goto('/#edit-umbilical-hernia-parent');
  await page.getByRole('textbox', { name: 'Title' }).fill('Older');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fake-host') ?? '')).toContain('Older');
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('pathways.modules')!);
    const m = all['umbilical-hernia-parent'];
    m.nodes[0].title = 'Newer';
    m.updatedAt = '2999-01-01T00:00:00.000Z';
    localStorage.setItem('pathways.modules', JSON.stringify(all));
  });
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Newer');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fake-host') ?? '')).toContain('Newer');
});

test('hosted: export and the parent summary are saved as files', async ({ page }) => {
  await host(page);
  const files = () => page.evaluate(() => (window as unknown as { saved: { filename: string; data: string }[] }).saved);
  await page.goto('/#edit-umbilical-hernia-gp');
  await press(page, 'Export JSON');
  await expect.poll(async () => (await files())[0]?.filename).toBe('umbilical-hernia-assess-refer-and-counsel.json');

  await page.goto('/#play-antenatal-hydronephrosis-parent');
  await press(page, 'Start');
  await next(page);
  await press(page, 'I’ve finished reading');
  await page.getByLabel('Who is our main contact?').check();
  await next(page);
  await page.getByLabel('Anything else that matters to you').fill('Bring my <sister>');
  await next(page);
  await press(page, 'Save a copy to print');
  await expect.poll(async () => (await files()).at(-1)?.filename).toBe('antenatal-hydronephrosis-a-guide-for-parents.html');
  const html = (await files()).at(-1)!.data;
  for (const t of ['DRAFT', 'Who is our main contact?', 'Bring my &lt;sister&gt;', 'Contact your maternity unit']) expect(html).toContain(t);
});

test('a drafted figure stays hidden until its source is dated, then shows', async ({ page }) => {
  await page.goto('/#edit-umbilical-hernia-parent');
  await page.getByLabel('Editing').selectOption({ label: 'Compare the options (Compare options)' });
  await press(page, 'Preview from here');
  await expect(page.locator('.icons')).toHaveCount(0);
  await expect(page.getByText('A figure is ready, but its source has not been checked')).toHaveCount(4);
  await press(page, 'Close preview');
  await page.getByRole('group', { name: 'Option 2' }).getByRole('group', { name: 'Likelihood 2' }).getByLabel('Date reviewed').fill('2026-12-22');
  await press(page, 'Preview from here');
  await h1(page, 'Compare the options');
  await expect(page.locator('.icons .on')).toHaveCount(3);
  await expect(page.getByText('3 in 100')).toBeVisible();
  await noSidewaysScroll(page);
  await accessible(page);
});
