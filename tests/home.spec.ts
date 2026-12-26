import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('homepage fits a small phone and lets an old shop start over without losing stickers @smoke', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const play = page.getByRole('link', { name: 'Play game' });
  await expect(play).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#my-shop')).toBeHidden();
  await expect(page.locator('#save-warning')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const open = page.getByRole('button', { name: 'My shop' });
  await open.click();
  const shop = page.getByRole('dialog', { name: 'My shop' });
  await expect(shop.locator('.postcard-save')).toBeHidden();
  await expect(shop.locator('.postcard-load')).toBeVisible();
  const old = JSON.parse(readFileSync('test/fixtures/save-v0.3.0.json', 'utf8'));
  await page.evaluate(({key, save}) => {
    localStorage.setItem(key, JSON.stringify(save));
    localStorage.setItem('seaside-practice-v1', '{"one":5}');
  }, old);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Continue your shop, Day 5' })).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#my-shop')).toHaveText('Day 5 · $234.50');
  await open.click();
  await expect(shop.locator('#shop-status')).toHaveText('Day 5 · $234.50 · 3 shells out of 5');
  await expect(shop.locator('.last-saved')).toHaveText('Shop saved on this device.');
  await shop.locator('#reset-save').click();
  await shop.locator('#keep-shop').click();
  await expect(shop.locator('#reset-save')).toBeFocused();
  await shop.locator('#reset-save').click();
  await shop.getByRole('button', { name: 'Close' }).click();
  await open.click();
  await expect(shop.locator('#reset-confirm')).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key), old.key)).toBeTruthy();
  await shop.locator('#reset-save').click();
  await shop.locator('#erase-shop').click();
  await expect(shop.locator('#shop-note')).toContainText('Your shop was erased');
  await shop.getByRole('button', { name: 'Close' }).click();
  await expect(play).toBeVisible();
  await page.getByRole('button', { name: 'Math practice' }).click();
  await expect(page.locator('#practice-stickers')).toHaveText('⭐');
});

test('math practice counts one answer once and clears pending feedback on a level change @mobile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Math practice' }).click();
  await page.getByRole('button', { name: /One thing/ }).click();
  const price = (await page.locator('#practice-items').innerText()).split('$')[1];
  await page.locator('#practice-answer').fill(price);
  // Submit twice in the same frame, before the next question.
  await page.locator('#practice-form').evaluate((f: HTMLFormElement) => {
    f.requestSubmit();
    f.requestSubmit();
  });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('seaside-practice-v1')!))).toEqual({one: 1});
  await page.getByRole('button', { name: /Add it up/ }).click();
  await page.locator('#practice-answer').fill('1.23');
  await page.waitForTimeout(1000);
  await expect(page.locator('#practice-prompt')).toHaveText('What is the total?');
  await expect(page.locator('#practice-answer')).toHaveValue('1.23');
});

test('Pelly previews stay paused, cancel safely and can be reopened after lessons @smoke', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/game.html?guide=replay&seed=123');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  const face = page.locator('#guide-face');
  const editor = page.getByRole('dialog', { name: 'Your guide' });
  const name = editor.getByRole('textbox', { name: 'Guide name' });
  const bird = editor.locator('.pelican');
  const time = () => page.evaluate(() => (window as any).seaside.state().time);
  await face.click();
  await expect(bird).toHaveAttribute('data-hat', 'captain');
  await expect(bird.locator('.pelican-eye')).toHaveCSS('animation-name', 'none');
  await expect(name).not.toBeFocused();
  const paused = await time();
  await name.fill('!!!');
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor.getByRole('alert')).toContainText('Give your guide a name');
  await name.fill('Skipper');
  await editor.getByRole('button', { name: 'Crown' }).click();
  await editor.getByRole('button', { name: 'Lavender' }).click();
  await expect(bird).toHaveAttribute('data-color', '#b79bda');
  await expect(bird.locator('.pelican-hat')).toHaveAttribute('href', '#pelly-crown');
  expect(await time()).toBe(paused);
  await editor.getByRole('button', { name: 'Cancel' }).click();
  await expect(face.locator('.pelican')).toHaveAttribute('data-hat', 'captain');
  await expect(page.locator('#guide-name')).toHaveText('Pelly');
  await face.click();
  await name.fill('Skipper');
  await editor.getByRole('button', { name: 'Sun hat' }).click();
  await editor.getByRole('button', { name: 'Seafoam green' }).click();
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('#guide-name')).toHaveText('Skipper');
  await expect(face.locator('.pelican')).toHaveAttribute('data-hat', 'sun');
  await face.click();
  await editor.locator('summary').click();
  await editor.locator('.guide-skip').click();
  await editor.locator('.guide-accept').click();
  await expect(page.locator('#guide')).toBeHidden();
  await page.locator('#manager-list').click();
  await page.getByRole('button', { name: 'Your guide · Skipper' }).click();
  await expect(name).toHaveValue('Skipper');
  await editor.locator('summary').click();
  await editor.locator('.guide-replay').click();
  await editor.locator('.guide-accept').click();
  await expect(face).toBeVisible();
  await page.goto('/');
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.locator('#hello-name')).toHaveText('Skipper');
  await expect(page.locator('.hello .pelican')).toHaveAttribute('data-hat', 'sun');
  await expect(page.locator('.hello .pelican')).toHaveAttribute('data-color', '#8fd3c7');
});

test('a menu tap during first load opens once, and Escape cancels a pending tap @smoke', async ({page}) => {
  // Hold the module graph back until the first interaction, as on a slow connection.
  let allowLoad: () => void;
  let gate = new Promise<void>(resolve => { allowLoad = resolve; });
  await page.route('**/home.js', async route => { await gate; await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  const how = page.getByRole('button', { name: 'How to play' });
  const shop = page.getByRole('button', { name: 'My shop' });
  try {
    await how.locator('svg').click();
    await expect(how).toHaveAttribute('aria-busy','true');
    await shop.click();
    await expect(how).not.toHaveAttribute('aria-busy','true');
  } finally { allowLoad!(); }
  await expect(page.getByRole('dialog', { name: 'My shop' })).toBeVisible();
  await page.locator('#shop .close').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await how.click();
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();

  gate = new Promise<void>(resolve => { allowLoad = resolve; });
  await page.reload({ waitUntil: 'commit' });
  try {
    await page.locator('#settings-open').click();
    await expect(page.locator('#settings-open')).toHaveAttribute('aria-busy','true');
    await page.keyboard.press('Escape');
    await expect(page.locator('#settings-open')).not.toHaveAttribute('aria-busy','true');
  } finally { allowLoad!(); }
  await page.waitForLoadState('load');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.locator('#settings-open').click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
});
