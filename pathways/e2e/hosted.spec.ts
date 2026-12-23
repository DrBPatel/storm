import { expect, test, type Page } from '@playwright/test';
import { accessible, h1, next, noSidewaysScroll, press } from './helpers';

/** A stand-in for the hosted page's saved data and file saving. */
const host = (page: Page) =>
  page.addInitScript(() => {
    const read = (c = 'modules') => JSON.parse(localStorage.getItem(c === 'modules' ? 'fake-host' : `fake-${c}`) ?? '{}') as Record<string, Record<string, unknown>>;
    const listeners: (() => void)[] = [];
    const write = (c: string, d: object) => { localStorage.setItem(c === 'modules' ? 'fake-host' : `fake-${c}`, JSON.stringify(d)); listeners.forEach((l) => l()); };
    const saved: { filename: string; data: string }[] = [];
    Object.assign(window, {
      saved,
      print: () => { throw new Error('print is blocked'); },
      confirm: () => { throw new Error('confirm is blocked'); },
      claude: {
        use: async (name: string) => name === 'downloads' ? { save: async (f: { filename: string; data: string }) => void saved.push(f) } : name === 'assets' ? { upload: async (b: Blob) => ({ url: `/_blob/${b.type.replace('/', '-')}` }) } : name === 'sample' ? {
          json: async (prompt: string) => Object.fromEntries(Object.entries(JSON.parse(prompt.slice(prompt.lastIndexOf('\n\n{"') + 2)) as Record<string, string>).map(([k, v]) => [k, `م ${v}`])),
        } : {
          collection: (c: string) => ({
            onSnapshot: (cb: (s: unknown) => void) => {
              const send = () => cb({ metadata: { fromCache: false }, docs: Object.entries(read(c)).map(([id, d]) => ({ id, data: () => d })) });
              listeners.push(send);
              setTimeout(send, 20);
              return () => {};
            },
            doc: (id: string) => ({
              set: async (d: Record<string, unknown>) => write(c, { ...read(c), [id]: d }),
              delete: async () => { const d = read(c); delete d[id]; write(c, d); },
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

test('filming list: questions in order, and an uploaded clip lands on its page', async ({ page }) => {
  await host(page);
  await page.goto('/#edit-umbilical-hernia-parent');
  await page.getByRole('link', { name: 'Filming list' }).click();
  await h1(page, 'Filming list');
  await expect(page.locator('.film > li')).toHaveCount(16);
  await noSidewaysScroll(page);
  await accessible(page);
  const row = page.locator('.film > li').filter({ hasText: 'How do I look after the wound?' });
  const input = row.getByLabel(/^Add Video/);
  await input.setInputFiles({ name: 'clip.mov', mimeType: 'video/quicktime', buffer: Buffer.from('x') });
  await expect(row.getByText(/export the clip as MP4 first/)).toBeVisible();
  await input.setInputFiles({ name: 'clip.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') });
  await expect(row.getByText('Added', { exact: true })).toBeVisible();
  await expect(page.getByText('1 of 16 videos added')).toBeVisible();
  await row.getByLabel('Choose captions file').setInputFiles({ name: 'c.vtt', mimeType: 'text/vtt', buffer: Buffer.from('WEBVTT\n\n00:00.000 --> 00:01.000\nHello') });
  await expect(row.getByRole('textbox', { name: 'Captions' })).toHaveValue(/^WEBVTT/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fake-host') ?? '')).toContain('/_blob/video-mp4');
  await press(page, 'Save the questions');
  await expect.poll(() => page.evaluate(() => (window as unknown as { saved: { data: string }[] }).saved[0]?.data ?? '')).toContain('How do I look after the wound?');
});

test('languages: Claude drafts, a warning shows, ticks survive a change, and a person checks it', async ({ page }) => {
  test.slow();
  await host(page);
  await page.goto('/#edit-umbilical-hernia-parent');
  await page.getByRole('tab', { name: 'Languages' }).click();
  await page.getByLabel('Language', { exact: true }).selectOption('ar');
  await press(page, 'Start Arabic');
  await press(page, 'Draft with Claude');
  await expect(page.getByText('Draft ready. Someone who reads the language needs to check it.')).toBeVisible();
  await noSidewaysScroll(page);
  await accessible(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('fake-translations') ?? '')).toContain('م Emergency signs');

  await page.goto('/#play-umbilical-hernia-parent');
  await press(page, 'Start');
  await press(page, 'Make my summary for the appointment');
  await page.getByLabel('What happens if we wait?').check();
  await page.getByLabel('Language').selectOption('ar');
  await expect(page.locator('.player')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.player')).toHaveAttribute('lang', 'ar');
  await expect(page.getByText('Translation not checked.')).toBeVisible();
  await expect(page.getByLabel('م What happens if we wait?')).toBeChecked();
  await noSidewaysScroll(page);
  await accessible(page);
  await press(page, 'م Emergency signs');
  await expect(page.getByRole('dialog').getByText('م Go to the emergency department now. Don’t wait for an appointment.')).toBeVisible();
  await press(page, 'م Close and go back');
  await press(page, 'م Continue');
  await press(page, 'م Continue');
  await expect(page.locator('.in-english')).toHaveText('What happens if we wait?');
  await noSidewaysScroll(page);
  await accessible(page);

  await page.goto('/#edit-umbilical-hernia-parent');
  await page.getByRole('tab', { name: 'Languages' }).click();
  await page.getByLabel('Your name').fill('A reader');
  await page.getByLabel(/I read Arabic/).check();
  await press(page, 'Mark as checked');
  await expect(page.getByText(/Checked by A reader/)).toBeVisible();
  await page.getByRole('tab', { name: 'Module' }).click();
  await page.getByRole('textbox', { name: 'What to do' }).fill('Changed advice');
  await page.getByRole('tab', { name: 'Languages' }).click();
  await expect(page.getByText(/Not checked/)).toBeVisible();
  await expect(page.getByText(/The English changed/)).toHaveCount(1);
});
