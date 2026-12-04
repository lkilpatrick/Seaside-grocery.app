import { test, expect, type Page } from '@playwright/test';

async function ready(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const response = await page.goto('/', { waitUntil: 'load' });
  expect(response?.ok()).toBeTruthy();
  await expect(page.getByRole('heading', {name:'Welcome to Seaside Groceries!'})).toBeVisible();
  await expect(page.locator('#game')).toHaveCount(0);
  await page.getByRole('link', {name:'Play game', exact:false}).first().click();
  await expect(page).toHaveTitle('Seaside Groceries');
  await expect(page.locator('#game')).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const s = (window as any).BABYLON?.EngineStore?.LastCreatedScene;
    return !!s?.activeCamera && s.getFrameId() > 2 && s.meshes.length > 50;
  }), { timeout: 30000 }).toBe(true);
  await expect(page.locator('#error')).toBeHidden();
  expect(errors).toEqual([]);
  return errors;
}
async function position(page: Page) {
  return page.evaluate(() => {
    const c = (window as any).BABYLON.EngineStore.LastCreatedScene.activeCamera;
    return { x: c.position.x, z: c.position.z, yaw: c.rotation.y };
  });
}
// Position directly only to isolate checkout from navigation timing.
// Movement and drag are exercised separately using real input.
async function place(page: Page, x: number, z: number) {
  await page.evaluate(({x,z}) => {
    const c = (window as any).BABYLON.EngineStore.LastCreatedScene.activeCamera;
    c.cameraDirection.set(0,0,0); c.position.set(x,1.65,z);
  }, {x,z});
}
test('game initializes and renders @live', async ({page}) => {
  await ready(page);
  await expect(page.locator('#money')).toHaveText('Store cash: $100.00');
  await expect(page.locator('#basket')).toHaveText('Basket: empty');
});
test('keyboard or on-screen direction moves player', async ({page}, info) => {
  const errors = await ready(page);
  const before = await position(page);
  if (info.project.name === 'mobile-chromium') {
    const b = await page.getByRole('button', {name:'Forward'}).boundingBox();
    if (!b) throw Error('Missing direction button');
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await page.mouse.down();
    try { await expect.poll(async () => (await position(page)).z-before.z).toBeGreaterThan(.25); }
    finally { await page.mouse.up(); }
  } else {
    await page.keyboard.down('w');
    try { await expect.poll(async () => (await position(page)).z-before.z).toBeGreaterThan(.25); }
    finally { await page.keyboard.up('w'); }
  }
  expect(errors).toEqual([]);
});
test('drag rotates camera', async ({page}) => {
  await ready(page);
  const before = await position(page);
  const b = await page.locator('#game').boundingBox();
  if (!b) throw Error('Missing canvas');
  await page.mouse.move(b.width*.45,b.height*.45);
  await page.mouse.down();
  await page.mouse.move(b.width*.75,b.height*.45,{steps:12});
  await page.mouse.up();
  await expect.poll(async()=>Math.abs((await position(page)).yaw-before.yaw)).toBeGreaterThan(.01);
});
for (const card of [true,false]) {
  test((card?'card total':'cash change')+' rejects wrong answers and completes sale', async ({page}) => {
    const errors = await ready(page);
    await place(page, .5, 0);
    await expect(page.locator('#hint')).toContainText('Milk');
    await page.getByRole('button',{name:'Interact (E)'}).click();
    await expect(page.locator('#basket')).toContainText('$3.50');
    await place(page, 5.4, -2);
    await expect(page.locator('#hint')).toContainText('Checkout');
    await page.evaluate(card => {
      const original = Math.random;
      Math.random = () => card ? .1 : .9;
      try { document.getElementById('action')!.click(); } finally { Math.random = original; }
    },card);
    await expect(page.locator('#question')).toContainText(card?'correct total':'change');
    await page.locator('#answer').fill('0');
    await page.getByRole('button',{name:'Confirm'}).click();
    await expect(page.locator('#feedback')).toContainText('Not quite');
    await expect(page.locator('#money')).toHaveText('Store cash: $100.00');
    await page.locator('#answer').fill(card?'3.50':'1.50');
    await page.getByRole('button',{name:'Confirm'}).click();
    await expect(page.locator('#money')).toHaveText('Store cash: $103.50');
    await expect(page.locator('#basket')).toHaveText('Basket: empty');
    await expect(page.locator('#panel')).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test('homepage tutorial and return navigation', async ({page}) => {
  await ready(page);
  await page.getByRole('link', {name:'Return to homepage (progress resets)'}).click();
  await expect(page.getByRole('heading',{name:'How to play'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Checkout practice'})).toBeVisible();
  await expect(page.locator('#game')).toHaveCount(0);
});
