import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { accessible, h1, next, noSidewaysScroll, press } from './helpers';

test('make a parent module with the wizard on a phone, then play it', async ({ page }) => {
  await page.goto('/#/create');
  await page.getByRole('link', { name: 'Start the wizard' }).click();
  await next(page);
  await expect(page.getByRole('alert')).toHaveText('Give the module a title.');
  await page.getByLabel('Module title').fill('My first module');
  await accessible(page);
  await next(page);
  await page.getByLabel('Goal').fill('Know what to ask');
  await next(page);
  await page.getByLabel('Next steps').fill('Book a visit\nBring this summary');
  await page.getByLabel('Questions to ask').fill('Who do we call?');
  await next(page);
  await page.getByLabel('Topic to read').first().fill('Before the visit');
  await page.getByLabel('Topic to read').nth(1).fill('After the visit');
  await page.getByLabel('Add a side-by-side comparison').check();
  await noSidewaysScroll(page);
  await accessible(page);
  await next(page);
  await page.getByLabel('Introduction').fill('Hello and welcome.');
  await press(page, 'Create draft');

  await h1(page, 'My first module');
  await noSidewaysScroll(page);
  await page.getByRole('tab', { name: /Checks/ }).click();
  await expect(page.getByText(/Dead end|Unreachable/)).toHaveCount(0);
  await expect(page.getByText(/Missing video/).first()).toBeVisible();
  await accessible(page);

  await page.goto('/');
  await page.getByRole('link', { name: 'My first module' }).click();
  await press(page, 'Start');
  await expect(page.getByText('Hello and welcome.')).toBeVisible();
  await next(page);
  await press(page, 'Before the visit');
  await next(page);
  await press(page, 'I’ve finished reading');
  await h1(page, 'Compare the options');
  await next(page);
  await h1(page, 'What matters to you');
  await next(page);
  await h1(page, 'Your summary');
  await expect(page.getByText('Bring this summary')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Emergency signs' })).toBeVisible();
});

test('wizard: two outcomes for a trainee, with gaps on the wrong path', async ({ page }) => {
  await page.goto('/#/wizard');
  await page.getByText('Case readiness and gaps').click();
  await page.getByLabel('Module title').fill('Case prep');
  await next(page);
  await page.getByLabel('Goal').fill('Be ready');
  await next(page);
  await press(page, 'Add another outcome');
  await page.getByLabel('Title').nth(1).fill('Not yet');
  await next(page);
  await page.getByLabel('Answer').first().fill('Check the plan');
  await page.getByLabel('Score').first().fill('1');
  await page.getByLabel('Answer').nth(1).fill('Skip the plan');
  await page.getByLabel('Ends at').nth(1).selectOption({ label: 'Not yet' });
  await next(page);
  await press(page, 'Create draft');
  await press(page, 'Preview');
  await next(page);
  await press(page, 'Skip the plan');
  await next(page);
  await h1(page, 'Not yet');
  await expect(page.getByText('Close these gaps before the case:')).toBeVisible();
});

test('editor: add, link by drag and by form, undo, preview, review and publish', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const make = {
    schema: 1, id: 'small', title: 'Small', topic: 'T', audience: 'student', goal: 'G', provenance: 'P', startId: 'a',
    nodes: [
      { id: 'a', type: 'video', title: 'Opening', script: 'Hi', src: 'x.mp4', captions: 'WEBVTT', next: null },
      { id: 'z', type: 'outcome', title: 'Finish', sections: { review: [{ text: 'Read on' }] } },
    ],
  };
  await page.goto('/#/create');
  await page.locator('input[type=file]').setInputFiles({ name: 'small.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(make)) });
  await h1(page, 'Small');
  const checks = page.getByRole('tab', { name: /Checks/ });
  await expect(checks).toHaveText('Checks (2)'); // dead end + unreachable outcome

  await press(page, '+ Info'); // follows on from the opening
  await page.getByRole('textbox', { name: 'Title' }).fill('Middle');
  await page.getByRole('textbox', { name: 'Text' }).fill('Some words');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);

  await press(page, 'Tidy up');
  await page.waitForTimeout(500);
  const dot = page.locator('.react-flow__node', { hasText: 'Middle' }).locator('.react-flow__handle.source');
  const target = page.locator('.react-flow__node', { hasText: 'Finish' }).locator('.react-flow__handle.target');
  const [f, t] = [(await dot.boundingBox())!, (await target.boundingBox())!];
  await page.mouse.move(f.x + f.width / 2, f.y + f.height / 2);
  await page.mouse.down();
  await page.mouse.move(t.x + 20, t.y + 20, { steps: 8 });
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await expect(checks).toHaveText('Checks (0)');

  await press(page, 'Undo');
  await expect(checks).toHaveText('Checks (2)');
  await page.getByLabel('Editing').selectOption({ label: 'Middle (Info)' });
  await page.getByLabel('What comes next').selectOption({ label: 'Finish (Outcome)' });
  await expect(checks).toHaveText('Checks (0)');

  await press(page, 'Delete node');
  await expect(checks).toHaveText('Checks (2)');
  await press(page, 'Undo');
  await expect(checks).toHaveText('Checks (0)');

  await press(page, 'Preview');
  await h1(page, 'Opening');
  await next(page);
  await next(page);
  await h1(page, 'Finish');
  await press(page, 'Close preview');

  await checks.click();
  await page.getByLabel('Reviewer name').fill('Dr Test');
  await page.getByLabel('Role').fill('Surgeon');
  await page.getByLabel(/I am a clinician/).check();
  await press(page, 'Mark as reviewed');
  await press(page, 'Publish');
  await expect(page.locator('.editor-bar .chip')).toHaveText('Published');

  // Moving a node keeps the status; changing words does not.
  const box = (await page.locator('.react-flow__node', { hasText: 'Middle' }).boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 60, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.editor-bar .chip')).toHaveText('Published');
  await page.getByRole('tab', { name: 'Module' }).click();
  await page.getByLabel('Goal').fill('New goal');
  await expect(page.locator('.editor-bar .chip')).toHaveText('Draft');

  const [file] = await Promise.all([page.waitForEvent('download'), press(page, 'Export JSON')]);
  const out = JSON.parse(await readFile((await file.path())!, 'utf8'));
  expect(out).toMatchObject({ goal: 'New goal', status: 'draft', id: 'small' });
  expect(out.nodes).toHaveLength(3);

  await page.reload();
  await h1(page, 'Small');
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
});

test('a demo cannot be marked reviewed while gaps remain; bad files are refused', async ({ page }) => {
  await page.goto('/#/edit/umbilical-hernia-parent');
  await page.getByRole('tab', { name: /Checks/ }).click();
  await page.getByLabel('Reviewer name').fill('Dr Test');
  await page.getByLabel('Role').fill('Surgeon');
  await page.getByLabel(/I am a clinician/).check();
  await press(page, 'Mark as reviewed');
  await expect(page.locator('.editor-message')).toContainText(/Fix \d+ issues before review/);
  await expect(page.locator('.editor-bar .chip')).toHaveText('Draft');
  await noSidewaysScroll(page);

  await page.goto('/#/create');
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
  await expect(page.getByRole('alert')).toContainText('not valid JSON');
});

test('preview keeps emergency signs working inside the editor', async ({ page }) => {
  await page.goto('/#/edit/umbilical-hernia-parent');
  await press(page, 'Preview');
  await press(page, 'Emergency signs');
  await press(page, 'Close and go back');
  await h1(page, 'What an umbilical hernia is');
});

test('real video gets a captions track, and falls back to the script if it fails', async ({ page }) => {
  const m = {
    schema: 1, id: 'cap', title: 'Cap', audience: 'student', startId: 'a',
    nodes: [{ id: 'a', type: 'video', title: 'Clip', script: 'Spoken words', src: 'https://media.invalid/x.mp4', captions: 'WEBVTT\n\n00:00.000 --> 00:02.000\nHello', next: null }],
  };
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route('https://media.invalid/**', async (r) => { await held; await r.abort(); });
  await page.goto('/#/create');
  await page.locator('input[type=file]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(m)) });
  await press(page, 'Preview');
  await expect(page.locator('track[kind=captions]')).toHaveAttribute('src', /^blob:/);
  release();
  await expect(page.getByText('This video couldn’t load.')).toBeVisible();
  await expect(page.locator('.script')).toContainText('Spoken words');
});
