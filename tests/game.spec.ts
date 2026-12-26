import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function ready(page: Page, view: 'walk'|'manager' = 'walk') {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const response = await page.goto('/', { waitUntil: 'load' });
  expect(response?.ok()).toBeTruthy();
  await expect(page.getByRole('heading', {name:'Seaside Groceries', exact:true})).toBeVisible();
  await expect(page.locator('#game')).toHaveCount(0);
  await expect(page.getByText('Version 0.36.1 · Pelly’s new look')).toBeVisible();
  await page.getByRole('link', {name:/^(Play game|Continue your shop, Day [0-9]+)$/}).click();
  await expect(page).toHaveTitle('Seaside Groceries');
  await expect(page.locator('#game')).toBeVisible();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect.poll(() => page.evaluate(() => {
    const s = (window as any).BABYLON?.EngineStore?.LastCreatedScene;
    return !!s?.activeCamera && s.getFrameId() > 2 && s.meshes.length > 50;
  }), { timeout: 30000 }).toBe(true);
  await expect(page.locator('#error')).toBeHidden();
  expect(errors).toEqual([]);
  // The game opens in the manager view; first-person tests walk in through the real button.
  await expect(page.locator('body')).toHaveAttribute('data-mode','manager');
  if (view === 'walk') { await page.getByRole('button',{name:'Walk in'}).click(); await expect(page.locator('body')).toHaveAttribute('data-mode','walk'); }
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
// Opens the register with a chosen payment type through the supported test hook.
async function pay(page: Page, type: 'card'|'cash') {
  await page.evaluate(t => { (window as any).seaside.forcePayment(t); document.getElementById('action')!.click(); }, type);
}
test('game initializes and renders @live @smoke', async ({page}, info) => {
  await ready(page);
  await expect(page.locator('#money')).toHaveText('$100.00');
  await expect(page.locator('#basket')).toHaveText('Basket: empty');
  await expect(page.locator('#customer-name')).toHaveText("Alex's order");
  await expect(page.locator('#order-list')).toContainText('Milk 0/1');
  await expect(page.locator('#sales')).toHaveText('0');
  await info.attach('store-preview', {body: await page.screenshot(), contentType: 'image/png'});
});
test('keyboard or on-screen direction moves player @mobile', async ({page}, info) => {
  const errors = await ready(page);
  const before = await position(page);
  if (info.project.name === 'mobile-chromium') {
    const b = await page.locator('#stick-base').boundingBox();
    if (!b) throw Error('Missing thumbstick');
    const cdp = await page.context().newCDPSession(page);
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-44,id:1}]});
    try { await expect.poll(async () => (await position(page)).z-before.z).toBeGreaterThan(.25); }
    finally { await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await cdp.detach(); }
  } else {
    await page.keyboard.down('w');
    try { await expect.poll(async () => (await position(page)).z-before.z).toBeGreaterThan(.25); }
    finally { await page.keyboard.up('w'); }
  }
  expect(errors).toEqual([]);
});
test('drag rotates camera @mobile', async ({page},info) => {
  await ready(page);
  const before = await position(page);
  const b = await page.locator('#game').boundingBox();
  if (!b) throw Error('Missing canvas');
  if(info.project.name==='mobile-chromium'){
    const cdp=await page.context().newCDPSession(page);
    const y=b.height*.45;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.width*.45,y}]});
    for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:b.width*(.45+i*.06),y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  }else{
    await page.mouse.move(b.width*.45,b.height*.45);
    await page.mouse.down();
    await page.mouse.move(b.width*.75,b.height*.45,{steps:12});
    await page.mouse.up();
  }
  await expect.poll(async()=>Math.abs((await position(page)).yaw-before.yaw)).toBeGreaterThan(.01);
});
for (const card of [true,false]) {
  test((card?'card total':'cash change')+' rejects wrong answers and completes sale', async ({page}) => {
    const errors = await ready(page);
    await place(page, .5, 0);
    await expect(page.locator('#hint')).toContainText('Milk');
    await page.getByRole('button',{name:'Interact (E)'}).click();
    await expect(page.locator('#basket')).toHaveText('Basket: 1 item');
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
    await place(page, 5.4, -2);
    await expect(page.locator('#hint')).toContainText('Checkout');
    await pay(page, card ? 'card' : 'cash');
    await expect(page.locator('#question')).toContainText(card?'correct total':'change');
    await expect(page.locator('#receipt')).toContainText('$3.50');
    await page.locator('#answer').fill('0');
    await page.getByRole('button',{name:'Confirm'}).click();
    await expect(page.locator('#feedback')).toContainText('Not quite');
    await expect(page.locator('#money')).toHaveText('$100.00');
    await page.locator('#answer').fill(card?'3.50':'1.50');
    await page.getByRole('button',{name:'Confirm'}).click();
    await expect(page.locator('#money')).toHaveText('$103.50');
    await expect(page.locator('#basket')).toHaveText('Basket: empty');
    await expect(page.locator('#panel')).toBeHidden();
    await expect(page.locator('#sales')).toHaveText('1');
    await expect(page.locator('#order-list')).toContainText('Apples');
    await expect(page.locator('#order-list')).toContainText('Bread');
    expect(errors).toEqual([]);
  });
}

test('homepage tutorial and return navigation', async ({page}) => {
  await ready(page);
  await page.getByRole('link', {name:'Return to homepage (progress is saved at the end of each day)'}).click();
  await page.getByRole('button', {name:'How to play'}).click();
  await expect(page.getByRole('heading', {name:'How to play'})).toBeVisible();
  await expect(page.getByText('Step into Pip’s shoes')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', {name:'How to play'})).toBeFocused();
  await page.getByRole('button', {name:'Math practice'}).click();
  await expect(page.getByRole('heading', {name:'Math practice'})).toBeVisible();
  await expect(page.locator('#game')).toHaveCount(0);
});

test('customer order rejects incorrect products and supports undo', async ({page}) => {
  await ready(page);
  await place(page,-3.6,0);
  await expect(page.locator('#hint')).toContainText('Apples');
  await page.getByRole('button',{name:'Interact (E)'}).click();
  await expect(page.locator('#basket')).toHaveText('Basket: empty');
  await expect(page.locator('#hint')).toContainText('does not need');
  await place(page,.5,0);
  await expect(page.locator('#hint')).toContainText('Milk');
  await page.getByRole('button',{name:'Interact (E)'}).click();
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
  await page.getByRole('button',{name:'Undo'}).click();
  await expect(page.locator('#basket')).toHaveText('Basket: empty');
  await expect(page.locator('#order-list')).toContainText('Milk 0/1');
});
test('player cannot walk through a shelf @mobile', async ({page},info) => {
  await ready(page);
  await place(page,.9,0);
  if(info.project.name==='mobile-chromium'){
    const b=await page.locator('#stick-base').boundingBox();
    if(!b)throw Error('Missing thumbstick');
    const cdp=await page.context().newCDPSession(page);
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-44,y,id:1}]});
    try{await expect.poll(async()=>(await position(page)).x).toBeLessThan(.45);await page.waitForTimeout(400);}
    finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  }else{
    await page.keyboard.down('a');
    try{await expect.poll(async()=>(await position(page)).x).toBeLessThan(.45);await page.waitForTimeout(400);}
    finally{await page.keyboard.up('a');}
  }
  expect((await position(page)).x).toBeGreaterThanOrEqual(.20);
});

test('serve a second customer with multiple items and register keypad', async ({page}) => {
  await ready(page);
  const action=page.getByRole('button',{name:'Interact (E)'});
  async function cardSale() {
    await place(page,5.4,-2);
    await expect(page.locator('#hint')).toContainText('Checkout');
    await pay(page,'card');
    await expect(page.locator('#question')).toContainText('correct total');
  }
  await place(page,.5,0);
  await expect(page.locator('#hint')).toContainText('Milk');
  await action.click();
  await cardSale();
  await page.locator('#answer').fill('3.50');
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#panel')).toBeHidden();
  await place(page,-3.6,0);
  await expect(page.locator('#hint')).toContainText('Apples');
  await action.click();
  await place(page,-3.6,3.6);
  await expect(page.locator('#hint')).toContainText('Bread');
  await action.click();
  await cardSale();
  await expect(page.locator('#receipt')).toContainText('$1.25');
  await expect(page.locator('#receipt')).toContainText('$2.50');
  for(const digit of ['3','.','7','5'])await page.locator('[data-digit="'+digit+'"]').click();
  await expect(page.locator('#answer')).toHaveValue('3.75');
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#money')).toHaveText('$107.25');
  await expect(page.locator('#sales')).toHaveText('2');
  await expect(page.locator('#panel')).toBeHidden();
});

test('mobile two-thumb movement and camera are independent, then stop on release @mobile', async ({page},info) => {
  test.skip(info.project.name!=='mobile-chromium','Touch-only test');
  await ready(page);
  const b=await page.locator('#stick-base').boundingBox();
  if(!b)throw Error('Missing thumbstick');
  const cdp=await page.context().newCDPSession(page);
  const x=b.x+b.width/2,y=b.y+b.height/2;
  const viewport=page.viewportSize()!;
  const right={x:viewport.width*.76,y:viewport.height*.48,id:2};
  const before=await position(page);
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-45,id:1}]});
    await expect.poll(async()=>(await position(page)).z-before.z).toBeGreaterThan(.20);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:y-45,id:1},right]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-45,id:1},{...right,x:right.x+45}]});
    await expect.poll(async()=>Math.abs((await position(page)).yaw-before.yaw)).toBeGreaterThan(.10);
    const middle=await position(page);
    await expect.poll(async()=>{const p=await position(page);return Math.hypot(p.x-middle.x,p.z-middle.z);}).toBeGreaterThan(.15);
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  await expect(page.locator('#stick-base')).not.toHaveClass(/active/);
  const stopped=await position(page);
  await page.waitForTimeout(500);
  const after=await position(page);
  expect(Math.hypot(after.x-stopped.x,after.z-stopped.z)).toBeLessThan(.10);
});

const SPOTS: Record<string,[number,number]> = {Apples:[-3.6,0],Bread:[-3.6,3.6],Milk:[.5,0],Bananas:[.5,3.6],Peas:[4.8,0],'T-shirt':[4.8,3.6]};
async function serveCurrentCustomer(page: Page, wrongFirst = false) {
  await expect(page.locator('#customer-name')).toContainText('order',{timeout:30000});
  // Lend a hand with anything still missing (shoppers may already have found some items themselves).
  for (const chip of await page.locator('#order-list .order-chip').allTextContents()) {
    const m = chip.match(/^\S+\s+(.+?)\s+(\d+)\/(\d+)$/);
    if (!m) throw Error('Unexpected order chip '+chip);
    const missing = Number(m[3]) - Number(m[2]);
    if (!missing) continue;
    const [x,z] = SPOTS[m[1]];
    await place(page,x,z);
    await expect(page.locator('#hint')).toContainText(m[1],{timeout:15000});
    for (let i=0;i<missing;i++) await page.getByRole('button',{name:'Interact (E)'}).click();
  }
  await place(page,5.4,-2);
  await expect(page.locator('#hint')).toContainText('Checkout ready',{timeout:15000});
  await page.getByRole('button',{name:'Interact (E)'}).click();
  await expect(page.locator('#panel')).toBeVisible();
  const receipt = await page.locator('#receipt').innerText(), details = await page.locator('#details').innerText();
  const total = [...receipt.matchAll(/\$(\d+\.\d\d)/g)].reduce((s,m)=>s+Math.round(Number(m[1])*100),0);
  const paid = details.match(/gives you \$(\d+\.\d\d)/);
  const answer = ((paid ? Math.round(Number(paid[1])*100)-total : total)/100).toFixed(2);
  if (wrongFirst) { await page.locator('#answer').fill('0.05'); await page.getByRole('button',{name:'Confirm'}).click(); await expect(page.locator('#feedback')).toContainText('Not quite'); }
  await page.locator('#answer').fill(answer);
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#feedback')).toContainText('Correct');
  await expect(page.locator('#panel')).toBeHidden();
}

test('first-try sales fill the tip jar and build a streak', async ({page}) => {
  const errors = await ready(page);
  await expect(page.locator('#tips')).toHaveText('$0.00');
  await serveCurrentCustomer(page);
  await expect(page.locator('#money')).toHaveText('$103.50');
  await expect(page.locator('#tips')).not.toHaveText('$0.00');
  await serveCurrentCustomer(page);
  await expect(page.locator('#streak')).toContainText('2 in a row');
  expect(errors).toEqual([]);
});

test('two wrong cash answers show a counting-up hint', async ({page}) => {
  await ready(page);
  await place(page,.5,0);
  await page.getByRole('button',{name:'Interact (E)'}).click();
  await place(page,5.4,-2);
  await expect(page.locator('#hint')).toContainText('Checkout');
  await pay(page,'cash');
  for (let i=0;i<2;i++){ await page.locator('#answer').fill('9'); await page.getByRole('button',{name:'Confirm'}).click(); }
  await expect(page.locator('#feedback')).toContainText('Count up from $3.50 to $5.00');
});

test('finish a day, buy an upgrade and resume the next day after reload', async ({page},info) => {
  test.skip(info.project.name==='mobile-chromium','One full-day run is enough');
  test.setTimeout(240000);
  const errors = await ready(page);
  for (let n=0;n<4;n++) await serveCurrentCustomer(page, n===1);
  await expect(page.locator('#day-panel')).toBeVisible({timeout:10000});
  await expect(page.locator('#day-title')).toHaveText('Day 1 complete!');
  await expect(page.locator('#day-stars')).toHaveAttribute('aria-label','2 out of 3 stars');
  await expect(page.locator('#day-stats')).toContainText('3 of 4');
  const bell = page.locator('.shop-item',{hasText:'Shop bell'}).getByRole('button');
  await bell.click();
  await expect(bell).toHaveText('Owned ✓');
  await page.getByRole('button',{name:'Open Day 2 ▶'}).click();
  await expect(page.locator('#day-panel')).toBeHidden();
  await expect(page.locator('#day')).toHaveText('2');
  await expect(page.locator('#goal')).toHaveText('6');
  const money = await page.locator('#money').textContent();
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(page.locator('#day')).toHaveText('2');
  await expect(page.locator('#money')).toHaveText(money!);
  expect(await page.evaluate(() => (window as any).seaside.state().day)).toBe(2);
  expect(errors).toEqual([]);
});

test('a v0.3.0 save with the freezer migrates and keeps playing', async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('seaside-groceries-save-v1', JSON.stringify({day:3,cash:4321,owned:['freezer'],served:7,best:3})));
  await page.goto('/game.html');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(page.locator('#day')).toHaveText('3');
  await expect(page.locator('#money')).toHaveText('$43.21');
  const state = await page.evaluate(() => (window as any).seaside.state());
  expect(state.owned).toEqual(['freezer']);
  expect(state.served).toBe(7);
});

test('a damaged save is not overwritten without asking', async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('seaside-groceries-save-v2', '{broken'));
  await page.goto('/game.html');
  await expect(page.locator('#save-notice')).toBeVisible({timeout:30000});
  await page.locator('#save-new').click();
  await expect(page.locator('#save-new')).toHaveText('Replace the damaged save');
  await page.locator('#save-notice .menu-close').click();
  expect(await page.evaluate(() => localStorage.getItem('seaside-groceries-save-v2'))).toBe('{broken');
  await page.reload();
  await page.getByRole('button',{name:'Play without saving'}).click();
  await expect(page.locator('#save-notice')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('seaside-groceries-save-v2'))).toBe('{broken');
});

// ---- Manager view (issue #4) ----
async function tapScreen(page: Page, info: any, kind: string, product?: number | string) {
  const pt = await page.evaluate(([k,p]) => (window as any).seaside.screenOf(k,p), [kind, product] as const);
  if (info.project.name === 'mobile-chromium') await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y);
}
// People move, so tap again (re-measuring their position) until the card shows what we expect.
async function tapUntil(page: Page, info: any, kind: string, id: number | string, text: string) {
  await expect(async () => {
    await tapScreen(page, info, kind, id);
    await expect(page.locator('#select-card')).toContainText(text, {timeout: 1500});
  }).toPass({timeout: 20000});
}
async function chooseFromShopList(page: Page, name: string | RegExp) {
  await page.getByRole('button',{name:'Shop list'}).click();
  await page.getByRole('dialog',{name:'Shop list'}).getByRole('button',{name,exact:typeof name==='string'}).click();
}
async function openRegister(page: Page, _info: any) {
  await chooseFromShopList(page,'Register');
  await expect(page.getByRole('button',{name:'Serve customer'})).toBeVisible();
}
const cameraOf = (page: Page) => page.evaluate(() => (window as any).seaside.managerCamera());

test('fresh game opens in manager view and serves Alex without walking', async ({page},info) => {
  const errors = await ready(page,'manager');
  expect(await page.evaluate(() => (window as any).seaside.seen('ceiling'))).toBe(false);
  await tapScreen(page,info,'shelf',2);
  await expect(page.locator('#select-card')).toContainText('Milk');
  await expect(page.locator('#select-card')).toContainText('Alex needs 1 more');
  await page.getByRole('button',{name:/^Pick 1 for/}).click();
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
  await openRegister(page,info);
  await expect(page.locator('#select-card')).toContainText("Alex's order is ready to pay");
  await page.locator('#home-link').click();
  await expect(page.locator('#leave-dialog')).toBeVisible();
  await page.locator('#leave-dialog .menu-close').click();
  await expect(page.locator('#basket')).toHaveText('Basket: 1 item');
  await page.evaluate(() => (window as any).seaside.forcePayment('card'));
  await page.getByRole('button',{name:'Serve customer'}).click();
  await page.locator('#panel .menu-close').click();
  await expect(page.locator('#sales')).toHaveText('0');
  await page.getByRole('button',{name:'Serve customer'}).click();
  await page.locator('#answer').fill('3.50');
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#money')).toHaveText('$103.50');
  await expect(page.locator('#order-list')).toContainText('Apples');
  expect(errors).toEqual([]);
});

test('switching views keeps the same order, basket and money', async ({page},info) => {
  await ready(page,'manager');
  await tapScreen(page,info,'shelf',2);
  await page.getByRole('button',{name:/^Pick 1 for/}).click();
  await expect(page.locator('#basket')).toHaveText('Basket: 1 item');
  await page.getByRole('button',{name:'Walk in'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode','walk');
  await expect(page.locator('#basket')).toHaveText('Basket: 1 item');
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
  expect(await page.evaluate(() => (window as any).seaside.seen('ceiling'))).toBe(true);
  expect(await page.evaluate(() => (window as any).seaside.seen('wall-front'))).toBe(true);
  await page.getByRole('button',{name:'Switch to manager view'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode','manager');
  expect(await page.evaluate(() => (window as any).seaside.seen('wall-front'))).toBe(false);
  await expect(page.locator('#basket')).toHaveText('Basket: 1 item');
  await expect(page.locator('#money')).toHaveText('$100.00');
});

test('dragging pans and zooming changes the view without selecting anything @mobile', async ({page},info) => {
  await ready(page,'manager');
  const before = await cameraOf(page);
  const vp = page.viewportSize()!;
  if (info.project.name === 'mobile-chromium') {
    const cdp = await page.context().newCDPSession(page);
    const y = vp.height*.55;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:vp.width*.3,y,id:1}]});
    for (let i=1;i<=6;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:vp.width*.3+i*15,y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:vp.width*.4,y,id:1},{x:vp.width*.6,y,id:2}]});
    for (let i=1;i<=5;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:vp.width*.4-i*8,y,id:1},{x:vp.width*.6+i*8,y,id:2}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else {
    await page.mouse.move(vp.width*.5,vp.height*.6);
    await page.mouse.down();
    await page.mouse.move(vp.width*.65,vp.height*.6,{steps:8});
    await page.mouse.up();
    await page.mouse.wheel(0,-500);
  }
  const after = await cameraOf(page);
  expect(Math.hypot(after.x-before.x, after.z-before.z)).toBeGreaterThan(.5);
  expect(after.radius).toBeLessThan(before.radius);
  await expect(page.locator('#select-card')).toBeHidden();
  await page.getByRole('button',{name:'Center the camera'}).click();
  const centred = await cameraOf(page);
  expect(centred.radius).toBeCloseTo(before.radius,1);
});

test('pause freezes customer patience until play', async ({page}) => {
  await ready(page,'manager');
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await expect(page.locator('#paused-chip')).toBeVisible();
  const t1 = await page.evaluate(() => (window as any).seaside.state().time);
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => (window as any).seaside.state().time)).toBe(t1);
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().time)).toBeGreaterThan(t1);
});

// ---- Grid navigation (issue #5) ----
test('customers walk in by themselves, wait at the counter, then walk out', async ({page},info) => {
  test.setTimeout(180000);
  const errors = await ready(page,'manager');
  // Alex walks in by himself and waits just inside the door for help.
  await expect.poll(() => page.evaluate(() => { const s=(window as any).seaside.state(); return s.shoppers[0]?.state==='waiting-help' && s.walkers[0]?.route.length===0; }), {timeout:20000}).toBe(true);
  await tapScreen(page,info,'shelf',2);
  await page.getByRole('button',{name:/^Pick 1 for/}).click();
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
  // ...then walks to the counter by himself.
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers[0].atCounter), {timeout:20000}).toBe(true);
  // The 3D model glides after the simulation, so give it a moment to catch up.
  await expect.poll(async () => { const m = await page.evaluate(() => (window as any).seaside.customerMesh()); return Math.hypot(m.x-5.4, m.z+5.3); }, {timeout:10000}).toBeLessThan(.3);
  await openRegister(page,info);
  await page.evaluate(() => (window as any).seaside.forcePayment('card'));
  await page.getByRole('button',{name:'Serve customer'}).click();
  await page.locator('#answer').fill('3.50');
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().walkers.map((w: any) => w.state).join(',')), {timeout:10000}).toContain('leave');
  // Alex reaches the door and is gone; Sam is already walking in.
  await expect.poll(() => page.evaluate(() => !(window as any).seaside.state().shoppers.some((x: any) => x.name === 'Alex')), {timeout:30000}).toBe(true);
  expect(errors).toEqual([]);
});

test('the navigation overlay is opt-in', async ({page}) => {
  await ready(page,'manager');
  await expect(page.locator('#nav-debug')).toHaveCount(0);
  await page.goto('/game.html?debug=nav');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(page.locator('#nav-debug')).toBeVisible();
});

// ---- Shoppers who shop by themselves (issue #6) ----
async function startOnDay2(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('seaside-groceries-save-v2', JSON.stringify({version:2,day:2,cash:12000,owned:[],served:4,best:2})));
  await page.goto('/game.html?seed=6');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
}
test('several shoppers fill their own baskets and line up for the register', async ({page},info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await startOnDay2(page);
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers.length), {timeout:60000}).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().queue.length), {timeout:60000}).toBeGreaterThan(0);
  await expect(page.locator('#queue-count')).toContainText('in line');
  const state = await page.evaluate(() => (window as any).seaside.state());
  const first = state.shoppers.find((x: any) => x.id === state.queue[0]);
  expect(first.basket.length).toBe(first.items.length);
  expect(state.today.sales).toBe(0);
  // Tap a shopper to see what they are doing.
  await tapUntil(page,info,'customer',first.walker,first.name);
  await tapScreen(page,info,'register');
  await expect(page.locator('#select-card')).toContainText(first.name+"'s order is ready to pay");
  await page.getByRole('button',{name:'Serve customer'}).click();
  const c = await page.evaluate(() => (window as any).seaside.state().checkout);
  expect(c.shopper).toBe(first.id);
  await page.locator('#answer').fill((c.expected/100).toFixed(2));
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#sales')).toHaveText('1');
  await expect.poll(() => page.evaluate(id => (window as any).seaside.state().queue.includes(id), first.id)).toBe(false);
  expect(errors).toEqual([]);
});

test('Alex asks for help, and shops by himself if nobody helps', async ({page},info) => {
  test.setTimeout(120000);
  await ready(page,'manager');
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers[0]?.state), {timeout:20000}).toBe('waiting-help');
  await tapUntil(page,info,'customer',1,'Needs help finding');
  // Alex waits 90 game seconds for help. Skip most of that wait to keep the test short.
  await page.evaluate(() => (window as any).seaside.waitedForHelp(85));
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().queue.length), {timeout:60000}).toBe(1);
  await expect(page.locator('#hint')).toContainText('Alex is ready to pay');
});

test('Sam shows the missing item and finds it after a partial handoff @mobile', async ({page}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/game.html?starter=tomatoes,bread,bananas&seed=58&guide=skip');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(page.locator('#customer-name')).toContainText('Alex');
  await page.locator('#auto-serve').click();
  await chooseFromShopList(page,'Bananas');
  await page.getByRole('button',{name:'Pick 1 for Alex'}).click();
  await expect(page.locator('#customer-name')).toContainText('Sam',{timeout:45000});
  await page.locator('#pause').click();
  await chooseFromShopList(page,'Tomatoes');
  await page.getByRole('button',{name:'Pick 1 for Sam'}).click();
  await chooseFromShopList(page,'Register');
  await expect(page.locator('#sel-text')).toHaveText('Sam still needs 🍞 Bread.');
  await expect(page.locator('#sel-note')).toContainText('Sam will find the rest');
  await page.getByRole('button',{name:'Show Bread shelf'}).click();
  await page.getByRole('button',{name:'Pick 1 for Sam'}).click();
  await chooseFromShopList(page,'Register');
  await expect(page.locator('#sel-text')).toContainText("Sam's order is ready");
  await page.getByRole('button',{name:'Undo last item'}).click();
  await page.locator('#select-card').getByRole('button',{name:'Close',exact:true}).click();
  await chooseFromShopList(page,'Sam');
  await expect(page.locator('#sel-text')).toHaveText('Needs help finding 🍞 Bread · basket 1 of 2');
  await expect(page.getByRole('button',{name:'Show Bread shelf'})).toBeEnabled();
  await page.locator('#select-card').getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('#speed').click();
  await page.locator('#pause').click();
  const sam = async () => (await S(page)).shoppers.find((sh:any) => sh.tutorial && sh.name === 'Sam');
  await expect.poll(async () => (await sam())?.state, {timeout:30000}).toBe('shopping');
  await expect.poll(async () => (await S(page)).today.sales, {timeout:45000}).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});

// ---- The register as a station (issue #7) ----
test('Day 1 can be finished from the manager view without walking, using auto serve', async ({page},info) => {
  test.skip(info.project.name==='mobile-chromium','One full-day run is enough');
  test.setTimeout(300000);
  const errors = await ready(page,'manager');
  const helpTutorial = async () => {
    const st = await page.evaluate(() => (window as any).seaside.state());
    const waiting = st.shoppers.find((x: any) => x.tutorial && x.state === 'waiting-help');
    if (!waiting) return;
    for (const p of waiting.todo) { await tapScreen(page,info,'shelf',p); await page.getByRole('button',{name:/^Pick 1 for/}).click(); }
  };
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers[0]?.state), {timeout:30000}).toBe('waiting-help');
  await helpTutorial();
  await tapScreen(page,info,'register');
  await page.locator('#sel-actions').getByRole('button',{name:'Auto serve: Off'}).click();
  await expect(page.locator('#sel-actions').getByRole('button',{name:'Auto serve: On'})).toHaveAttribute('aria-pressed','true');
  await expect(async () => {
    await helpTutorial();
    expect(await page.locator('#day-panel').isVisible()).toBe(true);
  }).toPass({timeout:240000, intervals:[2000]});
  await expect(page.locator('#day-stats')).toContainText('Your team served quickly');
  await expect(page.locator('#day-stats')).not.toContainText('right first time');
  // Closing time sends everyone home: anyone still inside is on their way out.
  expect(await page.evaluate(() => (window as any).seaside.state().walkers.filter((w: any) => w.role !== 'staff').every((w: any) => w.state === 'leave'))).toBe(true);
  await page.locator('.shop-item',{hasText:'Shop bell'}).getByRole('button').click();
  await page.getByRole('button',{name:'Open Day 2 ▶'}).click();
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(page.locator('#day')).toHaveText('2');
  expect(errors).toEqual([]);
});

test('Back keeps the same payment, and Pip cannot serve while you are', async ({page},info) => {
  await ready(page,'manager');
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers[0]?.state), {timeout:30000}).toBe('waiting-help');
  await tapScreen(page,info,'shelf',2);
  await page.getByRole('button',{name:/^Pick 1 for/}).click();
  await openRegister(page,info);
  await page.getByRole('button',{name:'Serve customer'}).click();
  const details = await page.locator('#details').innerText();
  await page.locator('#answer').fill('0.01');
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#feedback')).toContainText('Not quite');
  await page.getByRole('button',{name:'Back'}).click();
  await expect(page.locator('#panel')).toBeHidden();
  await openRegister(page,info);
  await page.getByRole('button',{name:'Serve customer'}).click();
  await expect(page.locator('#details')).toHaveText(details);
  // While the register is open, switching on auto serve does not start a second service.
  await page.getByRole('button',{name:'Back'}).click();
  await openRegister(page,info);
  await page.locator('#sel-actions').getByRole('button',{name:'Auto serve: Off'}).click();
  await expect.poll(() => page.evaluate(() => !!(window as any).seaside.state().register.serving), {timeout:20000}).toBe(true);
  await expect(page.getByRole('button',{name:'Serve customer'})).toBeDisabled();
  await expect(page.locator('#select-card')).toContainText('Pip is serving Alex');
  await expect(page.locator('#sales')).toHaveText('1',{timeout:30000});
  expect(await page.evaluate(() => (window as any).seaside.state().today.auto)).toBe(1);
});

// ---- Staff (issue #8) ----
// Press and hold for longer than the pick-up delay, drag, and release: on a phone with real touch events.
async function holdAndDrag(page: Page, info: any, from: {x:number,y:number}, to: {x:number,y:number}) {
  if (info.project.name === 'mobile-chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from.x,y:from.y,id:1}]});
    await page.waitForTimeout(800);
    for (let i=1;i<=10;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*i/10,y:from.y+(to.y-from.y)*i/10,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else {
    await page.mouse.move(from.x,from.y); await page.mouse.down(); await page.waitForTimeout(800);
    await page.mouse.move(to.x,to.y,{steps:10}); await page.mouse.up();
  }
}
const screenOf = (page: Page, kind: string, arg?: any) => page.evaluate(([k,a]) => (window as any).seaside.screenOf(k,a), [kind,arg] as const);

test('hire a cashier, drop them on the register, cheer them, and say goodbye', async ({page},info) => {
  test.setTimeout(150000);
  const errors = await ready(page,'manager');
  await page.getByRole('button',{name:'Staff (1)'}).click();
  await expect(page.locator('#staff-panel')).toContainText('Pip');
  const t1 = await page.evaluate(() => (window as any).seaside.state().time);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as any).seaside.state().time)).toBe(t1);
  // Make sure there is a cashier to hire (candidates are random per shop).
  const cand = await page.evaluate(() => (window as any).seaside.state().candidates.find((c: any) => c.role==='cashier'));
  test.skip(!cand, 'no cashier among this seed\'s candidates');
  await interviewAndHire(page, cand, 'cashier');
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await expect(page.getByRole('button',{name:'Staff (2)'})).toBeVisible();
  const id = await page.evaluate(n => (window as any).seaside.state().staff.find((w: any) => w.name===n).id, cand.name);
  await expect.poll(() => page.evaluate(i => (window as any).seaside.state().staff.find((w: any) => w.id===i).status, id), {timeout:30000}).toBe('idle');
  // Take Pip off the register, then pick the new cashier up and drop them on it.
  await tapUntil(page,info,'register',undefined as any,'Register');
  await page.getByRole('button',{name:'🧾 Pip'}).click();
  await page.getByRole('button',{name:'Take off register'}).click();
  // Close the card first: on a phone it covers the bottom of the shop, where the new cashier may be standing.
  await page.getByRole('button',{name:'Close'}).click();
  await expect(page.locator('#select-card')).toBeHidden();
  await expect(async () => {
    await holdAndDrag(page,info,await screenOf(page,'staff',id),await screenOf(page,'floor',{x:6.05,z:-2.95}));
    expect(await page.evaluate(i => (window as any).seaside.state().staff.find((w: any) => w.id===i).station, id)).toBe('register');
  }).toPass({timeout:30000});
  await tapUntil(page,info,'register',undefined as any,'Register');
  await page.getByRole('button',{name:'🧾 '+cand.name}).click();
  await expect(page.locator('#select-card')).toContainText('At the register');
  await page.getByRole('button',{name:'✨ Cheer'}).click();
  await expect(page.getByRole('button',{name:'✨ Cheer'})).toBeDisabled();
  await page.getByRole('button',{name:'Say goodbye'}).click();
  await page.getByRole('button',{name:'Tap again to say goodbye'}).click();
  await expect.poll(() => page.evaluate(i => (window as any).seaside.state().staff.some((w: any) => w.id===i), id), {timeout:40000}).toBe(false);
  expect(errors).toEqual([]);
});

test('your team is saved: hire, rename, reload', async ({page},info) => {
  await ready(page,'manager');
  await page.getByRole('button',{name:'Staff (1)'}).click();
  const cand = await page.evaluate(() => (window as any).seaside.state().candidates[0]);
  await interviewAndHire(page, cand);
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await tapUntil(page,info,'register',undefined as any,'Register');
  await page.getByRole('button',{name:'🧾 Pip'}).click();
  await page.getByRole('button',{name:'Rename'}).click();
  await page.getByRole('textbox',{name:'New name for Pip'}).fill('!!!');
  await page.getByRole('button',{name:'Save'}).click();
  await expect(page.locator('.rename [role=alert]')).toContainText('Names need');
  await page.getByRole('button',{name:'Cancel'}).click();
  await expect(page.locator('#sel-title')).toContainText('Pip');
  await page.getByRole('button',{name:'Rename'}).click();
  await page.getByRole('textbox',{name:'New name for Pip'}).fill('Captain Pip');
  await page.getByRole('button',{name:'Save'}).click();
  await expect(page.locator('#sel-title')).toContainText('Captain Pip');
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  const names = await page.evaluate(() => (window as any).seaside.state().staff.map((w: any) => w.name));
  expect(names).toEqual(['Captain Pip', cand.name]);
  expect(await page.evaluate(() => (window as any).seaside.state().cash)).toBe(10000);
});

// ---- Possession (issue #9) ----
const S = (page: Page) => page.evaluate(() => (window as any).seaside.state());
async function openPip(page: Page, info: any) {
  await tapUntil(page,info,'register',undefined as any,'Register');
  await page.getByRole('button',{name:'🧾 Pip'}).click();
  await expect(page.locator('#select-card')).toContainText('Pip');
}

test('take control of Pip, walk, and return: he stays where you left him and the shop keeps going @mobile', async ({page},info) => {
  test.setTimeout(150000);
  const errors = await ready(page,'manager');
  await expect.poll(async () => (await S(page)).shoppers.length, {timeout:30000}).toBeGreaterThan(0);
  const pose = await cameraOf(page);
  await openPip(page,info);
  await page.getByRole('button',{name:'🎮 Take control'}).click();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.mode()), {timeout:10000}).toBe('walk');
  await expect(page.locator('#possess-chip')).toHaveText('🧾 You are Pip, cashier');
  const back = page.getByRole('button',{name:'Return to manager view'});
  await expect(back).toBeVisible();
  // The Return button is on screen and big enough to tap.
  const box = (await back.boundingBox())!, vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x+box.width).toBeLessThanOrEqual(vp.width); expect(box.height).toBeGreaterThanOrEqual(36);
  expect((await S(page)).possessed).toBe('s0');
  // Walk Pip to a spot near the front door (open floor) and let the shop run.
  const s0 = await S(page), t0 = s0.time, shoppers0 = JSON.stringify(s0.shoppers.map((x: any) => ({...x, x: undefined})));
  await page.evaluate(() => (window as any).seaside.place(-1.25,-5.25,0.5));
  if (info.project.name !== 'mobile-chromium') { await page.keyboard.down('w'); await page.waitForTimeout(300); await page.keyboard.up('w'); }
  await page.waitForTimeout(1500);
  const {st, cam} = await page.evaluate(() => ({st: (window as any).seaside.state(), cam: (window as any).seaside.camera()}));
  const me = st.walkers.find((w: any) => w.id === st.staff[0].walker);
  expect(Math.hypot(me.x-cam.x, me.z-cam.z)).toBeLessThan(0.15);
  expect(st.time).toBeGreaterThan(t0 + 0.5);
  // Shoppers keep shopping, waiting and walking while you are Pip.
  expect(JSON.stringify(st.shoppers.map((x: any) => ({...x, x: undefined})))).not.toBe(shoppers0);
  // Hand Pip back: he is exactly where you were standing at that moment.
  const {after, end} = await page.evaluate(() => { const end = (window as any).seaside.camera(); (window as any).seaside.unpossess(); return {after: (window as any).seaside.state(), end}; });
  expect(after.possessed).toBe(null);
  const left = after.walkers.find((w: any) => w.id === after.staff[0].walker);
  expect(Math.hypot(left.x-end.x, left.z-end.z)).toBeLessThan(0.01);
  await expect.poll(() => page.evaluate(() => (window as any).seaside.mode())).toBe('manager');
  await expect.poll(() => page.evaluate(() => (window as any).seaside.busy())).toBe(false);
  await expect(page.locator('#possess-chip')).toBeHidden();
  // The overhead camera returns to where the manager left it.
  const pose2 = await cameraOf(page);
  expect(Math.abs(pose2.radius-pose.radius)).toBeLessThan(0.01);
  expect(Math.abs(pose2.x-pose.x)).toBeLessThan(0.01);
  // Pip heads back to the register by himself.
  await expect.poll(async () => { const s = await S(page); const w = s.walkers.find((x: any) => x.id === s.staff[0].walker); return Math.hypot(w.x-6.05, w.z+2.95); }, {timeout:30000}).toBeLessThan(0.1);
  expect(errors).toEqual([]);
});

test('switching in and out of a worker ten times leaks nothing, and Escape returns on a keyboard', async ({page},info) => {
  test.setTimeout(150000);
  const errors = await ready(page,'manager');
  const before = await page.evaluate(() => (window as any).seaside.leaks());
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => (window as any).seaside.possess('s0'));
    await expect.poll(() => page.evaluate(() => (window as any).seaside.mode())).toBe('walk');
    await expect.poll(() => page.evaluate(() => (window as any).seaside.busy())).toBe(false);
    if (i % 2 && info.project.name !== 'mobile-chromium') { await page.keyboard.down('w'); await page.keyboard.press('Escape'); }
    else if (i % 2) await page.getByRole('button',{name:'Return to manager view'}).tap();
    else await page.evaluate(() => (window as any).seaside.unpossess());
    await expect.poll(() => page.evaluate(() => (window as any).seaside.mode())).toBe('manager');
    await expect.poll(() => page.evaluate(() => (window as any).seaside.busy())).toBe(false);
  }
  await page.keyboard.up('w');
  const st = await S(page);
  expect(st.possessed).toBe(null);
  expect(st.walkers.filter((w: any) => w.role === 'staff').length).toBe(1);
  // No extra render hooks (duplicated camera input) and still exactly one visible Pip.
  const after = await page.evaluate(() => (window as any).seaside.leaks());
  expect(after).toMatchObject({observers: before.observers, staffBodies: before.staffBodies, hidden: 0});
  expect(errors).toEqual([]);
});

// ---- Stock and restocking (issue #10) ----
// A day-2 shop with Ravi the stock clerk, and the milk shelf down to `milk` cartons.
// Hiring goes through a job interview (issue #30): ask both questions, choose the job, hire.
async function interviewAndHire(page: Page, cand: any, role?: 'cashier' | 'clerk') {
  await page.getByRole('button',{name:'Interview '+cand.name}).click();
  await page.getByRole('button',{name:'What are you best at?'}).click();
  await page.getByRole('button',{name:'Would you like to be paid every week or every month?'}).click();
  const job = role ?? cand.role;
  await page.getByRole('group',{name:'Choose a job for '+cand.name}).getByRole('button',{name:new RegExp(job === 'cashier' ? 'Cashier' : 'Stock clerk')}).click();
  await page.getByRole('button',{name:new RegExp('^✓ Hire '+cand.name)}).click();
}
async function seedStock(page: Page, milk: number, clerk = true, storeMilk = 30, extra: Record<string, unknown> = {}) {
  const empty: string[] = [];
  for (const l of [0,1,2]) for (const side of ['w','e']) for (const j of [0,1,2]) empty.push(`shelf2-l${l}-${side}${j}`);
  const save = { version: 2, day: 2, cash: 12000, owned: [], served: 4, best: 2, staffGranted: true, nextStaffId: 2,
    staff: [{id:'s0',name:'Pip',role:'cashier',trait:'starter',station:'register',starter:true}, ...(clerk ? [{id:'s1',name:'Ravi',role:'clerk',trait:'steady',station:null,look:7}] : [])],
    stock: { empty: empty.slice(0, 18 - milk), storeroom: {apples:30,bread:30,milk:storeMilk,bananas:30,peas:30,tshirt:30}, sold: 18 - milk }, ...extra };
  await page.addInitScript(json => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('seaside-groceries-save-v2', json); sessionStorage.setItem('seeded','1'); } }, JSON.stringify(save));
}
const milkStock = (page: Page) => page.evaluate(() => { const s = (window as any).seaside; return s.stock(s.fixtureFor(2)); });

test('select a shelf, ask for a restock, and watch the clerk carry a box and fill it', async ({page},info) => {
  test.setTimeout(150000);
  await seedStock(page, 10);
  const errors = await ready(page,'manager');
  const before = await milkStock(page);
  expect(before.onShelf).toBeLessThanOrEqual(10);
  await tapUntil(page,info,'shelf',2,'Milk');
  await expect(page.locator('#sel-text')).toContainText(/of 18 on the shelf · 30 in the storeroom/);
  await expect(page.getByRole('img',{name:/of 18 on the shelf/})).toBeVisible();
  await page.getByRole('button',{name:'📦 Restock now'}).click();
  await expect(page.getByRole('button',{name:/Restock asked|Restocking/})).toBeDisabled();
  // Ravi takes the job: the task updates while he fetches and carries the box.
  await expect.poll(async () => (await S(page)).staff.find((w: any) => w.id === 's1').task, {timeout:20000}).not.toBe(null);
  await expect.poll(async () => !!(await S(page)).staff.find((w: any) => w.id === 's1').carrying, {timeout:30000}).toBe(true);
  await expect(page.locator('#sel-text')).toContainText('📦 6 on the way');
  await expect.poll(async () => (await milkStock(page)).onShelf + (await milkStock(page)).carried, {timeout:40000}).toBeGreaterThanOrEqual(before.onShelf + 6);
  await expect.poll(async () => (await milkStock(page)).storeroom).toBeLessThanOrEqual(24);
  await expect(page.locator('#sel-text')).not.toContainText('on the way', {timeout:20000});
  expect(errors).toEqual([]);
});

test('with no clerk, you can be the stock clerk: grab a box at the storeroom and fill the shelf', async ({page},info) => {
  test.setTimeout(150000);
  await seedStock(page, 2, false);
  const errors = await ready(page,'manager');
  await tapUntil(page,info,'shelf',2,'Milk');
  await expect(page.locator('#sel-note')).toContainText('No stock clerk yet');
  await expect(page.locator('#sel-text')).toContainText('2 of 18');
  await page.getByRole('button',{name:'Close'}).click();
  // Walk in, stand at the Staff only door and grab a box.
  await page.getByRole('button',{name:'Walk in'}).click();
  await page.evaluate(() => (window as any).seaside.place(-7.2,1.8,Math.PI/2));
  await expect(page.locator('#hint')).toContainText('Storeroom');
  await page.locator('#action').click();
  await expect.poll(async () => (await S(page)).hands?.qty).toBe(6);
  await expect(page.locator('#hint')).toContainText('Carrying 6 Milk');
  // The wrong shelf says so; the milk shelf takes the box.
  await page.evaluate(() => (window as any).seaside.place(-3.65,0,Math.PI/2));
  await page.locator('#action').click();
  await expect(page.locator('#hint')).toContainText('This box has Milk');
  await page.evaluate(() => (window as any).seaside.place(0.35,0,-Math.PI/2));
  await expect(page.locator('#hint')).toContainText('put 6 Milk on the shelf');
  await page.locator('#action').click();
  await expect.poll(async () => (await milkStock(page)).onShelf + (await milkStock(page)).carried).toBeGreaterThanOrEqual(8);
  expect((await S(page)).hands).toBe(null);
  // Grab another box, then go back to the manager view: it goes back to the storeroom.
  await page.evaluate(() => (window as any).seaside.place(-7.2,1.8,Math.PI/2));
  await page.locator('#action').click();
  await expect.poll(async () => (await S(page)).hands?.qty ?? 0).toBeGreaterThan(0);
  const store = (await milkStock(page)).storeroom;
  await page.getByRole('button',{name:'Switch to manager view'}).click();
  await expect.poll(async () => (await S(page)).hands).toBe(null);
  expect((await milkStock(page)).storeroom).toBeGreaterThan(store);
  expect(errors).toEqual([]);
});

test('a possessed stock clerk completes a restock by hand', async ({page}) => {
  test.setTimeout(150000);
  await seedStock(page, 1);
  const errors = await ready(page,'manager');
  await page.evaluate(() => (window as any).seaside.possess('s1'));
  await expect(page.locator('#possess-chip')).toContainText('You are Ravi');
  await expect.poll(() => page.evaluate(() => (window as any).seaside.busy())).toBe(false);
  await page.evaluate(() => (window as any).seaside.place(-7.2,1.8,Math.PI/2));
  await page.locator('#action').click();
  await expect.poll(async () => (await S(page)).hands?.product).toBe(2);
  await page.evaluate(() => (window as any).seaside.place(0.35,0,-Math.PI/2));
  const before = (await milkStock(page)).onShelf;
  await page.locator('#action').click();
  await expect.poll(async () => (await milkStock(page)).onShelf).toBeGreaterThan(before);
  await page.getByRole('button',{name:'Return to manager view'}).click();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.mode())).toBe('manager');
  expect(errors).toEqual([]);
});

// ---- Ordering stock (issue #11) ----
const cash = (page: Page) => page.evaluate(() => (window as any).seaside.state().cash);
async function orderMilk(page: Page) {
  await page.getByRole('button',{name:/^Order stock/}).click();
  await expect(page.getByRole('dialog',{name:'Order stock'})).toBeVisible();
  const milkRow = page.locator('.supply-row').filter({hasText:'Milk · box of 6'});
  await expect(milkRow).toContainText('$11.40 a box ($1.90 each)');
  await expect(milkRow).toContainText('You sell for $3.50 · you keep $1.60 each');
  await page.getByRole('button',{name:'More Milk boxes'}).click();
  await expect(page.locator('#cart-summary')).toContainText('1 box · $11.40');
  const place = page.locator('#order-place');
  // The pay button is on screen and nothing covers it.
  await expect(place).toBeInViewport({ratio:1});
  await place.click();
  await expect(place).toHaveText('Tap again to pay $11.40');
  await place.click();
  await expect(page.locator('#order-history')).toContainText('PO-001');
}

test('order a box of milk: exact cost, the van delivers, the clerk fills the shelf', async ({page}) => {
  test.setTimeout(150000);
  await seedStock(page, 2, true, 0);
  const errors = await ready(page,'manager');
  const before = await cash(page);
  await orderMilk(page);
  expect(await cash(page)).toBe(before - 1140);
  await expect(page.locator('#order-history')).toContainText(/Arrives in \d+s/);
  // A second tap after paying does not buy it again.
  await expect(page.locator('#order-place')).toBeDisabled();
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await expect(page.getByRole('button',{name:'Order stock, 1 on the way'})).toBeVisible();
  await expect.poll(async () => (await S(page)).orders[0].status, {timeout:60000}).toBe('delivered');
  expect(await cash(page)).toBeGreaterThanOrEqual(before - 1140);
  await expect.poll(async () => { const st = await milkStock(page); return st.onShelf + st.carried; }, {timeout:40000}).toBeGreaterThanOrEqual(8);
  expect((await S(page)).orders.length).toBe(1);
  expect(errors).toEqual([]);
});

test('cancel an order before it arrives for the money back; a reload keeps a pending order', async ({page}) => {
  test.setTimeout(150000);
  await seedStock(page, 18, false, 0);
  const errors = await ready(page,'manager');
  const before = await cash(page);
  await orderMilk(page);
  await page.getByRole('button',{name:'Cancel PO-001'}).click();
  await page.getByRole('button',{name:'Tap again to cancel PO-001'}).click();
  await expect(page.locator('#order-history')).toContainText('Cancelled · $11.40 back');
  expect(await cash(page)).toBe(before);
  // Order again, then reload before the van comes: the order and the payment are both still there.
  await page.getByRole('button',{name:'More Milk boxes'}).click();
  await page.locator('#order-place').click(); await page.locator('#order-place').click();
  await expect(page.locator('#order-history')).toContainText('PO-002');
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  expect(await cash(page)).toBe(before - 1140);
  await page.getByRole('button',{name:/^Order stock/}).click();
  await expect(page.locator('#order-history')).toContainText(/PO-002.*\n?.*Arrives in \d+s/);
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await expect.poll(async () => (await S(page)).orders.find((o: any) => o.id==='PO-002').status, {timeout:60000}).toBe('delivered');
  expect((await S(page)).stock.storeroom.milk).toBe(6);
  expect(errors).toEqual([]);
});

// ---- Build mode (issue #12) ----
const floorAt = (page: Page, x: number, z: number) => page.evaluate(([x, z]) => (window as any).seaside.screenOf('floor', {x, z}), [x, z]);
async function aimAt(page: Page, info: any, x: number, z: number) {
  const q = await floorAt(page, x, z);
  if (info.project.name === 'mobile-chromium') await page.touchscreen.tap(q.x, q.y);
  else await page.mouse.move(q.x, q.y, {steps: 4});
}
async function placeHere(page: Page, _info: any, _x: number, _z: number) {
  await page.getByRole('button', {name: '✓ Place'}).click();
}

test('build mode: pause, place and turn a new milk shelf, refuse the entrance, undo, and shoppers use the new shelf', async ({page},info) => {
  test.setTimeout(180000);
  await seedStock(page, 18, true, 30, { plots: ['annex'] });
  const errors = await ready(page,'manager');
  await page.getByRole('button',{name:/Build$/}).click();
  await expect(page.locator('#build-chip')).toHaveText('🔨 Building: time is paused');
  const t0 = (await S(page)).time; await page.waitForTimeout(800);
  expect((await S(page)).time).toBe(t0);
  const cash0 = await cash(page);
  await page.getByRole('button',{name:/Build a shelf/}).click();
  await expect(page.locator('#build-status')).toContainText('What will this shelf sell?');
  await page.getByRole('button',{name:'🥛 Milk'}).click();
  // The entrance is refused, with a reason, and nothing changes.
  await page.getByRole('button',{name:/Build a potted plant/}).click();
  await aimAt(page, info, 6.5, -2.6);
  await expect(page.locator('#build-status')).toHaveText('✕ The cashier stands behind the counter.');
  await expect(page.getByRole('button',{name:'✓ Place'})).toBeDisabled();
  await page.getByRole('button',{name:/Build a shelf/}).click();
  await page.getByRole('button',{name:'🥛 Milk'}).click();
  await aimAt(page, info, 6.0, 3.5);
  await expect(page.locator('#build-status')).toHaveText('✓ Fits here · $30.00');
  const ghost = () => page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    const root = scene.getTransformNodeByName('curated build ghost');
    return {
      turn: root.rotation.y,
      visible: root.getChildMeshes().some((m: any) => m.metadata?.asset === 'fixture.shelf' &&
        m.isEnabled() && m.material?.name === 'ghost ok'),
    };
  });
  expect(await ghost()).toEqual({turn: 0, visible: true});
  await page.getByRole('button',{name:'⟳ Turn'}).click();
  expect(await ghost()).toEqual({turn: -Math.PI / 2, visible: true});
  await expect(page.locator('#build-status')).toContainText('Fits here');
  await page.getByRole('button',{name:'⟳ Turn'}).click();
  await placeHere(page, info, 6.0, 3.5);
  await expect.poll(async () => (await S(page)).layout.fixtures.some((f: any) => f.id === 'shelf6')).toBe(true);
  expect(await cash(page)).toBe(cash0 - 3000);
  // Place a plant, then undo it: money and layout go back.
  await page.getByRole('button',{name:/Build a potted plant/}).click();
  await aimAt(page, info, 6.5, -0.5);
  await placeHere(page, info, 6.5, -0.5);
  await expect.poll(async () => (await S(page)).layout.fixtures.length).toBe(9);
  await page.getByRole('button',{name:'↶ Undo'}).click();
  await expect.poll(async () => (await S(page)).layout.fixtures.length).toBe(8);
  expect(await cash(page)).toBe(cash0 - 3000);
  await page.getByRole('button',{name:'Done building'}).click();
  await expect(page.locator('#build-bar')).toBeHidden();
  // The new shelf is empty; Ravi stocks it and the first-person walls match the layout.
  await expect.poll(async () => (await page.evaluate(() => (window as any).seaside.stock('shelf6'))).onShelf, {timeout:15000}).toBe(0);
  await page.evaluate(() => (window as any).seaside.state()); // keep the shop running
  await expect.poll(async () => (await page.evaluate(() => (window as any).seaside.stock('shelf6'))).onShelf, {timeout:60000}).toBeGreaterThan(0);
  await chooseFromShopList(page,'Milk 2');
  await expect(page.locator('#sel-title')).toContainText('Milk 2');
  await page.locator('#sel-close').click();
  await page.getByRole('button',{name:'Walk in'}).click();
  await page.evaluate(() => (window as any).seaside.place(6.0, 3.5, 0));
  await page.waitForTimeout(300);
  const p = await page.evaluate(() => (window as any).seaside.camera());
  expect(Math.hypot(p.x - 6.0, p.z - 3.5)).toBeLessThan(0.01); // place() teleports; walking is what collides:
  await page.evaluate(() => (window as any).seaside.place(6.0, 1.2, 0));
  if (info.project.name !== 'mobile-chromium') { await page.keyboard.down('w'); await page.waitForTimeout(1200); await page.keyboard.up('w'); }
  const after = await page.evaluate(() => (window as any).seaside.camera());
  expect(after.z).toBeLessThan(2.1 - 0.25); // stopped by the new shelf (its front edge is at z 2.1)
  expect(errors).toEqual([]);
});

test('build mode: move a stocked shelf (stock goes with it) and sell a shelf for a refund', async ({page},info) => {
  test.setTimeout(150000);
  await seedStock(page, 12, false);
  const errors = await ready(page,'manager');
  await page.getByRole('button',{name:/Build$/}).click();
  // Tap the milk shelf to select it.
  const q = await page.evaluate(() => (window as any).seaside.screenOf('fixture','shelf2'));
  if (info.project.name === 'mobile-chromium') await page.touchscreen.tap(q.x, q.y); else await page.mouse.click(q.x, q.y);
  await expect(page.locator('#build-status')).toContainText('Shelf · Milk · 12 on it');
  await page.getByRole('button',{name:'✥ Move'}).click();
  await aimAt(page, info, 6.0, 3.5);
  await expect(page.locator('#build-status')).toHaveText('✓ Fits here · moving is free');
  await page.getByRole('button',{name:'✓ Move here'}).click();
  await expect.poll(async () => { const f = (await S(page)).layout.fixtures.find((x: any) => x.id === 'shelf2'); return [f.x, f.z]; }).toEqual([6, 3.5]);
  expect((await page.evaluate(() => (window as any).seaside.stock('shelf2'))).onShelf).toBe(12);
  // Sell a shelf nobody is using: 75% back for an old shelf, and its stock goes to the storeroom.
  // (Time is paused while building, so which shelves are free can't change now.)
  const pick = await page.evaluate(() => { const s = (window as any).seaside.state(); const used = new Set(s.shoppers.flatMap((sh: any) => [...sh.basket, sh.target?.slotId]).filter(Boolean).map((x: string) => x.split('-')[0]));
    const f = s.layout.fixtures.find((f: any) => ['shelf1', 'shelf4', 'shelf5', 'shelf0'].includes(f.id) && !used.has(f.id));
    const names = ['Apples','Bread','Milk','Bananas','Peas','T-shirt']; const keys = ['apples','bread','milk','bananas','peas','tshirt'];
    const units = (window as any).seaside.stock(f.id).onShelf; return { id: f.id, name: names[f.product], key: keys[f.product], units }; });
  const cash0 = await cash(page), store0 = (await S(page)).stock.storeroom[pick.key];
  await expect(async () => {
    const b = await page.evaluate(id => (window as any).seaside.screenOf('fixture', id), pick.id);
    if (info.project.name === 'mobile-chromium') await page.touchscreen.tap(b.x, b.y); else await page.mouse.click(b.x, b.y);
    await expect(page.locator('#build-status')).toContainText(pick.name, {timeout: 1000});
  }).toPass({timeout: 15000});
  await page.getByRole('button',{name:'Sell · $22.50 back'}).click();
  await page.getByRole('button',{name:'Tap again: sell for $22.50'}).click();
  await expect.poll(async () => (await S(page)).layout.fixtures.some((f: any) => f.id === pick.id)).toBe(false);
  expect(await cash(page)).toBe(cash0 + 2250);
  expect((await S(page)).stock.storeroom[pick.key]).toBe(store0 + pick.units);
  await page.getByRole('button',{name:'Done building'}).click();
  // The layout is saved.
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  const ids = (await S(page)).layout.fixtures.map((f: any) => f.id);
  expect(ids).not.toContain(pick.id);
  expect((await S(page)).layout.fixtures.find((f: any) => f.id === 'shelf2').x).toBe(6);
  expect(errors).toEqual([]);
});

test('selling the last shelf removes only its boxes from a draft order @mobile', async ({page}) => {
  await seedStock(page,18,false);
  await ready(page,'manager');
  await page.locator('#pause').click();
  // Choose a shelf the first arriving shopper is not using.
  const s=await S(page),names=['Apples','Bread','Milk','Bananas','Peas','T-shirt'];
  const free=s.layout.fixtures.find((f:any)=>f.kind==='shelf'&&f.product!==2&&
    !s.shoppers.some((sh:any)=>[...sh.basket,sh.target?.slotId].some(id=>id?.startsWith(f.id+'-'))));
  await page.locator('#order-btn').click();
  for(const product of ['Milk',names[free.product]]){
    await page.getByRole('button',{name:'More '+product+' boxes'}).click();
  }
  await expect(page.locator('#cart-summary')).toContainText('2 boxes');
  await page.locator('#order-panel .menu-close').click();
  await page.locator('#build-btn').click();
  await page.locator('#build-fixture').selectOption(free.id);
  await page.locator('#build-actions .bye').click();
  await page.locator('#build-actions .confirm').click();
  await page.locator('#build-done').click();
  const bank=await cash(page);
  await page.locator('#order-btn').click();
  await expect(page.getByRole('button',{name:'More '+names[free.product]+' boxes'})).toHaveCount(0);
  await expect(page.locator('#cart-summary')).toContainText('1 box · $11.40');
  await expect(page.locator('#order-note')).toContainText(names[free.product]);
  await page.locator('#order-place').click();
  await page.locator('#order-place').click();
  await expect(page.locator('#order-history')).toContainText('PO-001');
  expect(await cash(page)).toBe(bank-1140);
});

// ---- Expanding the shop (issue #13) ----
test('buy the seaside annex, build a sunscreen shelf in it, and it is still there after a reload', async ({page},info) => {
  test.setTimeout(150000);
  await page.addInitScript(json => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('seaside-groceries-save-v2', json); sessionStorage.setItem('seeded','1'); } },
    JSON.stringify({ version: 2, day: 3, cash: 40000, owned: [], served: 4, best: 2 }));
  const errors = await ready(page,'manager');
  const tap = async (p: any) => { if (info.project.name === 'mobile-chromium') await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); };
  await expect(async () => {
    await tap(await floorAt(page, 11, -2));
    await expect(page.locator('#select-card')).toContainText('Seaside annex', {timeout: 1000});
  }).toPass({timeout: 15000});
  await expect(page.locator('#select-card')).toContainText('Unlocks 🧴 Sunscreen');
  const before = await cash(page);
  await page.getByRole('button',{name:'Buy for $150.00'}).click();
  await page.getByRole('button',{name:'Tap again to buy for $150.00'}).click();
  await expect.poll(async () => (await S(page)).layout.plots).toEqual(['base','annex']);
  expect(await cash(page)).toBe(before - 15000);
  // Build a sunscreen shelf in the annex.
  await page.getByRole('button',{name:/Build$/}).click();
  await page.getByRole('button',{name:/Build a shelf/}).click();
  await page.getByRole('button',{name:'🧴 Sunscreen'}).click();
  await aimAt(page, info, 11, 2);
  await expect(page.locator('#build-status')).toHaveText('✓ Fits here · $30.00');
  await placeHere(page, info, 11, 2);
  await expect.poll(async () => (await S(page)).layout.fixtures.some((f: any) => f.product === 7 && f.x === 11)).toBe(true);
  await page.getByRole('button',{name:'Done building'}).click();
  // You can walk into the annex where the wall used to be.
  await page.getByRole('button',{name:'Walk in'}).click();
  await page.evaluate(() => (window as any).seaside.place(7.8, -1, Math.PI / 2));
  if (info.project.name !== 'mobile-chromium') { await page.keyboard.down('w'); await expect.poll(async () => (await page.evaluate(() => (window as any).seaside.camera())).x, {timeout: 15000}).toBeGreaterThan(8.2); await page.keyboard.up('w'); }
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  expect((await S(page)).layout.plots).toEqual(['base','annex']);
  expect((await S(page)).layout.fixtures.some((f: any) => f.product === 7 && f.x === 11)).toBe(true);
  expect(errors).toEqual([]);
});

// ---- The money story (issue #14) ----
test('set a price, hire a helper, close the day: payday, the money story, then build with the profit', async ({page},info) => {
  test.setTimeout(150000);
  await seedStock(page, 18, false);
  const errors = await ready(page,'manager');
  await tapUntil(page,info,'shelf',2,'Milk');
  await expect(page.locator('.price-tag')).toContainText('🙂 $3.50');
  await page.getByRole('button',{name:'Raise the price of Milk'}).click();
  await page.getByRole('button',{name:'Raise the price of Milk'}).click();
  await expect(page.locator('.price-tag')).toContainText('$4.00');
  await expect(page.locator('.price-row small')).toContainText('You keep $2.10 each · suggested $3.50');
  expect((await S(page)).prices.milk).toBe(400);
  await page.getByRole('button',{name:'Close'}).click();
  await page.locator('#order-btn').click();
  await expect(page.locator('.supply-row').filter({hasText:'Milk · box of 6'})).toContainText('You sell for $4.00 · you keep $2.10 each');
  await page.locator('#order-close').click();
  await page.getByRole('button',{name:/Staff/}).click();
  const cand = await page.evaluate(() => (window as any).seaside.state().candidates[0]);
  await interviewAndHire(page, cand);
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await page.waitForTimeout(3000);
  await page.evaluate(() => (window as any).seaside.finishDay());
  await expect(page.locator('#day-panel')).toBeVisible();
  await expect(page.locator('.money-story')).toContainText('Money in');
  await expect(page.locator('.money-story')).toContainText('Left over');
  await page.getByText('Grown-up details').click();
  await expect(page.locator('.money-details')).toContainText('Cost of the things we sold');
  await expect(page.locator('.money-check')).toHaveText('✓ Start + money in − money out = end. It all adds up!');
  await page.getByRole('button',{name:/Open Day/}).click();
  // Spend some of the money on a plant.
  const before = await cash(page);
  await page.getByRole('button',{name:/Build$/}).click();
  await page.getByRole('button',{name:/Build a potted plant/}).click();
  await aimAt(page, info, 6.5, -0.5);
  await placeHere(page, info, 6.5, -0.5);
  await expect.poll(() => cash(page)).toBe(before - 300);
  await page.getByRole('button',{name:'Done building'}).click();
  expect(errors).toEqual([]);
});

// ---- Reputation and upgrades (issue #15) ----
test('seashell rating: reviews at closing, buy the fast scanner and see its effect, a well-liked shop gets a bigger goal', async ({page},info) => {
  test.setTimeout(150000);
  await page.addInitScript(json => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('seaside-groceries-save-v2', json); sessionStorage.setItem('seeded','1'); } },
    JSON.stringify({ version: 2, day: 3, cash: 20000, owned: [], served: 4, best: 2, reputation: 75 }));
  const errors = await ready(page,'manager');
  const goal = Number(await page.locator('#goal').textContent());
  expect(goal).toBe(7);
  await chooseFromShopList(page,/Shop rating: 4 of 5 shells/);
  await expect(page.locator('#select-card')).toContainText("Today's goal: 7 customers");
  await page.getByRole('button',{name:'Close'}).click();
  // Close the day after one happy visit.
  await page.evaluate(() => (window as any).seaside.addVisit({ paid: true, found: true, missing: [], waited: false, priceOk: true, bargain: false, items: [1] }));
  await page.evaluate(() => (window as any).seaside.finishDay());
  await expect(page.locator('.reviews')).toContainText('Found everything! The bread smelled amazing.');
  await expect(page.locator('.rep-change')).toContainText('🐚🐚🐚🐚');
  // Buy the fast scanner.
  await page.locator('#shop-list .shop-item').filter({hasText:'Fast scanner'}).getByRole('button').click();
  await expect.poll(async () => (await S(page)).owned).toContain('scanner');
  await page.getByRole('button',{name:/Open Day/}).click();
  // The rating rose to 80+, so tomorrow's goal is bigger, and the card shows the scanner.
  await expect.poll(async () => Number(await page.locator('#goal').textContent())).toBeGreaterThan(goal);
  await chooseFromShopList(page,/Shop rating/);
  await expect(page.locator('#select-card')).toContainText('Serving is 30% faster (fast scanner)');
  expect(errors).toEqual([]);
});

// ---- The guide (issue #16) ----
test('a brand new manager follows Pelly: look, a shelf, help, serve, Pip helps, become Pip and return; a reload resumes @mobile', async ({page},info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/game.html?guide=replay');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  const guide = page.locator('#guide-text');
  await expect(guide).toHaveText('Welcome to your shop! Drag to look around.');
  // Only the basic buttons show at first.
  await expect(page.locator('#staff-btn')).toBeHidden();
  await expect(page.locator('#build-btn')).toBeHidden();
  // Look around (drag), then tap a shelf.
  const box = (await page.locator('#game').boundingBox())!;
  const mid = {x: box.x + box.width / 2, y: box.y + box.height / 2};
  if (info.project.name === 'mobile-chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:mid.x,y:mid.y,id:1}]});
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:mid.x+i*8,y:mid.y,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else { await page.mouse.move(mid.x, mid.y); await page.mouse.down(); await page.mouse.move(mid.x + 80, mid.y, {steps: 8}); await page.mouse.up(); }
  await expect(guide).toHaveText('Tap a shelf to see what is on it.');
  await tapUntil(page, info, 'shelf', 2, 'Milk');
  await page.getByRole('button',{name:'Close'}).click();
  await expect(guide).toHaveText('A shopper needs something. Tap Pick 1 to help them.');
  // Alex asks for milk: help him.
  await expect.poll(async () => (await S(page)).shoppers.length, {timeout:20000}).toBeGreaterThan(0);
  await tapUntil(page, info, 'shelf', 2, 'Milk');
  await expect(page.locator('.card-guide')).toContainText('Tap Pick 1');
  await expect(page.getByRole('button',{name:/^Pick 1/})).toHaveClass(/guide-glow/);
  await page.getByRole('button',{name:/^Pick 1/}).click();
  await expect.poll(async () => (await S(page)).guide.done).toContain('help');
  // The card closes by itself after Pick 1.
  await expect(page.locator('#select-card')).toBeHidden();
  // Serve Alex at the register (the math).
  await expect.poll(async () => (await S(page)).shoppers[0]?.atCounter, {timeout:30000}).toBe(true);
  // A bouncing arrow marks the register, and the hint bar stays quiet while Pelly talks.
  await expect.poll(() => page.evaluate(() => (window as any).seaside.guideArrow())).toMatchObject({x: 5.4, z: -3.9});
  await expect(page.locator('#hint')).toBeHidden();
  await openRegister(page, info);
  // Day 1 teaches the math first: no Auto serve on the register card yet.
  await expect(page.locator('#sel-actions').getByRole('button',{name:/^Auto serve/})).toHaveCount(0);
  await page.evaluate(() => (window as any).seaside.forcePayment('card'));
  await page.getByRole('button',{name:'Serve customer'}).click();
  await expect(page.locator('#panel .panel-guide')).toContainText('Add up the prices');
  await page.locator('#answer').fill('3.50');
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect.poll(async () => (await S(page)).guide.done).toContain('serve');
  await expect(guide).toHaveText('Tap the glowing Auto serve button. Pip will help!');
  // Reload here: the guide picks up at the same step.
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(guide).toHaveText('Tap the glowing Auto serve button. Pip will help!');
  // The one-tap button by the speed button is showing and glowing, no register hunt needed.
  await expect(page.locator('#auto-serve')).toBeVisible();
  await expect(page.locator('#auto-serve')).toHaveClass(/guide-glow/);
  await page.locator('#auto-serve').click();
  await expect(guide).toHaveText('Tap Pip, then Take control. You can be Pip!');
  await openRegister(page, info);
  await expect(page.locator('#staff-btn')).toBeVisible();
  await page.getByRole('button',{name:'🧾 Pip'}).click();
  await page.getByRole('button',{name:'🎮 Take control'}).click();
  await expect(page.locator('#guide-text')).toHaveText("You're Pip! Tap Checkout to serve someone, then tap Return to manager.");
  await page.getByRole('button',{name:'Return to manager view'}).click();
  await expect(guide).toHaveText('Help shoppers find their things. Pip will serve them!');
  expect(errors).toEqual([]);
});

test('practice math on the home page: a hint for a wrong answer, a sticker after 5 right', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'Math practice'}).click();
  await page.getByRole('button',{name:'🍎 One thing'}).click();
  await expect(page.locator('#practice-prompt')).toContainText('How much is the');
  await page.locator('#practice-answer').fill('0.01');
  await page.getByRole('button',{name:'Check'}).click();
  await expect(page.locator('#practice-feedback')).toContainText('Not quite. Look at the price tag');
  for (let i = 0; i < 5; i++) {
    const price = (await page.locator('#practice-items').textContent())!.match(/\$(\d+\.\d\d)/)![1];
    await page.locator('#practice-answer').fill(price);
    await page.getByRole('button',{name:'Check'}).click();
    await expect(page.locator('#practice-feedback')).toContainText('Right!');
    await page.waitForTimeout(1000);
  }
  await expect(page.locator('#practice-stickers')).toHaveText('⭐');
});

test('modelled products dress shelves, belt and hand, and a missing one falls back', async ({page},info) => {
  const glbs: string[] = [];
  page.on('request', r => { if (r.url().endsWith('.glb')) glbs.push(new URL(r.url()).pathname); });
  // Pretend the apple model is gone: apples must still be on the shelf, drawn by the game.
  await page.route('**/assets/products/apple.glb', r => r.fulfill({ status: 404, body: '' }));
  await page.route('**/assets/characters/worker-female.glb', r => r.fulfill({ status: 404, body: '' }));
  await ready(page, 'manager');
  const stats = await page.evaluate(() => (window as any).seaside.assets());
  expect(stats.failed).toBe(2);
  expect(stats.ready).not.toContain('character.worker-female');
  await expect.poll(() => page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    const proxy = scene.meshes.find((m: any) => m.metadata?.pick?.staff === 's0');
    return !!proxy?.parent.getChildMeshes().some((m: any) => m.name === 'customer shirt' && m.isEnabled());
  })).toBe(true);
  expect(stats.ready).toContain('product.milk');
  expect(stats.ready).not.toContain('product.apple');
  // One request per model, however many copies are on the shelves.
  expect(new Set(glbs).size).toBe(glbs.length);
  const batch = (name: string) => page.evaluate(n => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    const mesh = scene.getMeshByName(n + ' shelf stock');
    return {asset: mesh?.metadata?.asset ?? null, count: mesh?.thinInstanceCount ?? 0};
  }, name);
  expect(await batch('Milk')).toEqual({asset: 'product.milk', count: 18});
  // The stock faces outwards: stored faces and direction mark agree (a mismatch shows cartons inside out).
  expect(await page.evaluate(() => {
    const m = (window as any).BABYLON.EngineStore.LastCreatedScene.getMeshByName('Milk shelf stock');
    const p = m.getVerticesData('position'), i = m.getIndices(); let v = 0;
    for (let k = 0; k < i.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map(j => [0, 1, 2].map(x => p[i[k + j] * 3 + x]));
      v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    }
    return (v < 0) === (m.sideOrientation === 1);
  })).toBe(true);
  expect(await batch('Apples')).toEqual({asset: null, count: 18});
  // Helping Alex still picks milk from the shelf (the model is only looks).
  await page.waitForFunction(() => (window as any).seaside.state().shoppers[0]?.state === 'waiting-help', null, { timeout: 30000 });
  await tapUntil(page, info, 'shelf', 2, 'Pick 1 for');
  await page.getByRole('button', { name: /^Pick 1 for/ }).click();
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
  expect(await batch('Milk')).toEqual({asset: 'product.milk', count: 17});
});

test('curated crew walks, can be selected, and hides its body during possession', async ({ page }, info) => {
  await seedStock(page, 18);
  const errors = await ready(page, 'manager');
  await expect.poll(() => page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    return scene.animationGroups.some((g: any) => /^person \d+ walk$/i.test(g.name) && g.isPlaying &&
      g.targetedAnimations.some((t: any) => scene.meshes.some((m: any) =>
        m.metadata?.asset?.startsWith('character.') && !m.metadata.asset.startsWith('character.worker') &&
        m.name.startsWith(g.name.replace(/ walk$/i, '') + ' ') && m.skeleton?.bones.some((b: any) => b.getTransformNode() === t.target))));
  }), { timeout: 30000 }).toBe(true);
  await tapUntil(page, info, 'staff', 's1', 'Ravi');
  const bodyVisible = () => page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    const pick = scene.meshes.find((m: any) => m.metadata?.pick?.staff === 's1');
    return pick?.parent.getChildMeshes().some((m: any) => m.metadata?.asset?.startsWith('character.worker') && m.isEnabled());
  });
  expect(await bodyVisible()).toBe(true);
  await page.getByRole('button', { name: '🎮 Take control' }).click();
  await expect(page.locator('#possess-chip')).toContainText('You are Ravi');
  await expect.poll(bodyVisible).toBe(false);
  await page.getByRole('button', { name: 'Return to manager view' }).click();
  await expect.poll(bodyVisible).toBe(true);
  const oldRigs = await page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    return {
      groups: scene.animationGroups.filter((g: any) => g.name.startsWith('person ')).map((g: any) => g.uniqueId),
      skeletons: [...new Set(scene.meshes.filter((m: any) => m.metadata?.asset?.startsWith('character.') && m.isEnabled())
        .flatMap((m: any) => m.skeleton ? [m.skeleton.uniqueId] : []))],
    };
  });
  expect(oldRigs.groups.length).toBeGreaterThan(0);
  expect(oldRigs.skeletons.length).toBeGreaterThan(1);
  await page.evaluate(() => (window as any).seaside.finishDay());
  await page.getByRole('button', { name: /Open Day/ }).click();
  const oldRigCount = await page.evaluate(old => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    return scene.animationGroups.filter((g: any) => old.groups.includes(g.uniqueId)).length +
      scene.skeletons.filter((rig: any) => old.skeletons.includes(rig.uniqueId)).length;
  }, oldRigs);
  expect(oldRigCount).toBe(0);
  expect(errors).toEqual([]);
});

test('settings follow the player from home to the shop and can be reset', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name:'Settings'}).click();
  await page.getByRole('checkbox', {name:'Mute sounds'}).check();
  await page.getByRole('checkbox', {name:'Larger text'}).check();
  await page.getByRole('button', {name:'Done'}).click();
  await ready(page,'manager');
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', {name:'Settings'}).click();
  await expect(page.getByRole('checkbox', {name:'Larger text'})).toBeChecked();
  await page.getByRole('button', {name:'Restore defaults'}).click();
  await expect(page.getByRole('checkbox', {name:'Mute sounds'})).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', {name:'Settings'})).toBeFocused();
});

test('shop list and modal controls work by keyboard in a narrow viewport @mobile', async ({page}, info) => {
  await page.setViewportSize({width:320,height:620});
  const errors=await ready(page,'manager');
  await expect.poll(async () => (await S(page)).shoppers[0]?.state).toBe('waiting-help');
  const list=page.getByRole('button',{name:'Shop list'});
  await list.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Shop list'});
  await dialog.getByRole('button',{name:'Milk',exact:true}).press('Enter');
  await page.getByRole('button',{name:/Pick 1 for Alex/}).press('Enter');
  await expect(page.locator('#order-list')).toContainText('Milk 1/1');
  await list.press('Enter');
  await dialog.getByRole('button',{name:'Register',exact:true}).press('Enter');
  await page.evaluate(() => (window as any).seaside.forcePayment('card'));
  const serve=page.getByRole('button',{name:'Serve customer'});
  await expect(serve).toBeEnabled();
  await serve.press('Enter');
  await expect(page.locator('#panel')).toBeVisible();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement?.closest('#panel'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#panel')).toBeHidden();
  await serve.press('Enter');
  const answer=page.locator('#answer');
  await answer.pressSequentially('3.50');
  await answer.press('Enter');
  await expect(page.locator('#sales')).toHaveText('1');
  await expect(page.locator('#panel')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await info.attach('320-wide-manager', {body:await page.screenshot(),contentType:'image/png'});
  await page.setViewportSize({width:620,height:320});
  await expect(page.locator('#manager-list')).toBeInViewport();
  await page.getByRole('button',{name:'Order stock'}).click();
  await expect(page.locator('#order-panel')).toBeVisible();
  const back=page.getByRole('button',{name:'Back to the shop'});
  await expect(back).toBeInViewport({ratio:1});
  await back.press('Enter');
  await expect(page.getByRole('button',{name:'Order stock'})).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(620);
  expect(errors).toEqual([]);
});

test('speed switches to fast and build mode still pauses the clock', async ({page}) => {
  await ready(page,'manager');
  await page.getByRole('button',{name:'Speed: 1×'}).click();
  await expect(page.getByRole('button',{name:'Speed: 2×'})).toBeVisible();
  await page.getByRole('button',{name:/Build$/}).click();
  const time=(await S(page)).time;
  await page.waitForTimeout(500);
  expect((await S(page)).time).toBe(time);
  await page.getByRole('button',{name:'Done building'}).click();
  await expect(page.getByRole('button',{name:'Speed: 2×'})).toBeVisible();
  await expect.poll(async ()=>(await S(page)).time).toBeGreaterThan(time);
});

test('an interrupted canvas gesture leaves the next manager tap usable', async ({page},info) => {
  await ready(page,'manager');
  const q=await screenOf(page,'shelf',2);
  await page.mouse.move(q.x,q.y);
  await page.mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await expect(page.locator('#select-card')).toBeHidden();
  await tapUntil(page,info,'shelf',2,'Milk');
});

test('Pip can take a payment with the keypad in phone landscape @mobile', async ({page}, info) => {
  if(info.project.name==='mobile-chromium')await page.setViewportSize({width:740,height:360});
  const errors=await ready(page,'manager');
  await expect.poll(async () => (await S(page)).shoppers[0]?.state, {timeout:30000}).toBe('waiting-help');
  await page.getByRole('button',{name:'Shop list'}).click();
  await page.getByRole('dialog',{name:'Shop list'}).getByRole('button',{name:'Milk',exact:true}).click();
  await page.getByRole('button',{name:/Pick 1 for Alex/}).click();
  await page.getByRole('button',{name:'Shop list'}).click();
  await page.getByRole('dialog',{name:'Shop list'}).getByRole('button',{name:/Pip/}).click();
  await page.getByRole('button',{name:'🎮 Take control'}).click();
  await expect(page.locator('#possess-chip')).toContainText('You are Pip');
  await place(page,5.4,-2);
  await pay(page,'card');
  for(const digit of ['3','.','5','0'])await page.locator('[data-digit="'+digit+'"]').click();
  await info.attach('possessed-checkout', {body:await page.screenshot(),contentType:'image/png'});
  await page.getByRole('button',{name:'Confirm'}).click();
  await expect(page.locator('#sales')).toHaveText('1');
  await expect(page.locator('#panel')).toBeHidden();
  await page.getByRole('button',{name:'Return to manager view'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-mode','manager');
  expect(errors).toEqual([]);
});

test('@smoke shop postcard: save to a file, refuse a bad file, load a good one after saying yes', async ({page}) => {
  const fixture = JSON.parse(readFileSync('test/fixtures/save-v0.14.0.json', 'utf8')).save;
  await page.goto('/');
  await page.evaluate(s => localStorage.setItem('seaside-groceries-save-v2', JSON.stringify({ ...s, savedAt: Date.now() - 3 * 60000 })), fixture);
  await page.reload();
  await page.getByRole('button', {name:'My shop'}).click();
  const box = page.locator('#home-shop-file');
  await expect(box.locator('.last-saved')).toHaveText('Last saved: 3 minutes ago');
  // Save: a small JSON file with only the shop in it.
  const [download] = await Promise.all([page.waitForEvent('download'), box.getByRole('button', { name: /Save shop to a file/ }).click()]);
  expect(download.suggestedFilename()).toBe('seaside-shop-day-4.json');
  const card = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(card.kind).toBe('seaside-groceries-shop');
  expect(card.shop.cash).toBe(fixture.cash);
  const before = await page.evaluate(() => localStorage.getItem('seaside-groceries-save-v2'));
  // A bad file is refused and nothing changes.
  await box.locator('.postcard-file').setInputFiles({ name: 'oops.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(box.locator('.postcard-note')).toHaveText('That file is not a shop postcard.');
  expect(await page.evaluate(() => localStorage.getItem('seaside-groceries-save-v2'))).toBe(before);
  // A good postcard asks first; "Keep my shop" changes nothing.
  const other = { ...card, shop: { ...card.shop, day: 9, cash: 98765 } };
  await box.locator('.postcard-file').setInputFiles({ name: 'shop.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
  await expect(box.locator('.postcard-confirm')).toContainText('(Day 4, $312.75) for the postcard shop (Day 9, $987.65)');
  await box.getByRole('button', { name: 'Keep my shop' }).click();
  expect(await page.evaluate(() => localStorage.getItem('seaside-groceries-save-v2'))).toBe(before);
  await box.locator('.postcard-file').setInputFiles({ name: 'shop.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
  // A second, invalid file must not leave the previous import ready to confirm.
  await expect(box.locator('.postcard-confirm')).toBeVisible();
  await box.locator('.postcard-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(box.locator('.postcard-note')).toHaveText('That file is not a shop postcard.');
  await expect(box.locator('.postcard-confirm')).toBeHidden();
  await box.locator('.postcard-file').setInputFiles({ name: 'shop.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
  await box.getByRole('button', { name: 'Yes, load it' }).click();
  await expect(box.locator('.postcard-note')).toContainText('Postcard shop loaded!');
  await page.getByRole('button', {name:'Close', exact:true}).click();
  await expect(page.locator('#my-shop')).toHaveText('Day 9 · $987.65');
  const saved = await page.evaluate(() => ({ main: JSON.parse(localStorage.getItem('seaside-groceries-save-v2')!), backup: JSON.parse(localStorage.getItem('seaside-groceries-save-v2-backup')!) }));
  expect([saved.main.day, saved.main.cash, saved.backup.day]).toEqual([9, 98765, 4]);
  // Continue opens the newly loaded postcard shop, without a page refresh.
  await page.getByRole('link', {name:'Continue your shop, Day 9'}).click();
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  await expect(page.locator('#day')).toHaveText('9');
});

test('a damaged save with a good backup opens the backup, and Settings shows when it was saved', async ({page}) => {
  const fixture = JSON.parse(readFileSync('test/fixtures/save-v0.18.0.json', 'utf8')).save;
  await page.goto('/');
  await page.evaluate(s => { localStorage.setItem('seaside-groceries-save-v2', '{"version":2,"day":'); localStorage.setItem('seaside-groceries-save-v2-backup', JSON.stringify({ ...s, savedAt: Date.now() })); }, fixture);
  await page.goto('/game.html');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  await expect(page.locator('#save-notice')).toBeHidden();
  await expect(page.locator('#day')).toHaveText(String(fixture.day));
  await expect(page.locator('#money')).toHaveText('$312.75');
  await page.locator('#settings-open').click();
  await expect(page.locator('.settings-dialog .last-saved')).toHaveText(/Last saved: just now|Backup available on this device/);
});

test("What's new appears once after an update, for a returning player", async ({page}) => {
  const fixture = JSON.parse(readFileSync('test/fixtures/save-v0.18.0.json', 'utf8')).save;
  await page.goto('/');
  await page.evaluate(s => { localStorage.clear(); localStorage.setItem('seaside-groceries-save-v2', JSON.stringify(s)); localStorage.setItem('seaside-groceries-seen-release', '0.35.0'); }, fixture);
  await page.goto('/game.html?news');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  const card = page.getByRole('dialog', { name: /What's new/ });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Seaside stamp book');
  await expect(card).toContainText('Pelly has a new look!');
  await card.getByRole('button', { name: "Let's go!" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog', { name: /What's new/ })).toHaveCount(0);
});

test('build mode: the chosen spot stays put, footprints sit on the grid, Enter places and R turns @mobile', async ({page},info) => {
  await seedStock(page, 18, true, 30, { plots: ['annex'] });
  await ready(page, 'manager');
  await page.getByRole('button',{name:/Build$/}).click();
  await page.getByRole('button',{name:/Build a shelf/}).click();
  await page.getByRole('button',{name:'🥛 Milk'}).click();
  const tap = async (x: number, z: number) => { const q = await floorAt(page, x, z); if (info.project.name === 'mobile-chromium') await page.touchscreen.tap(q.x, q.y); else await page.mouse.click(q.x, q.y); };
  // Choose a free spot: it snaps so the shelf's 2 × 3 grid squares line up with the grid lines.
  await tap(6.1, 3.4);
  const tool = await page.evaluate(() => (window as any).seaside.tool());
  expect(tool.locked).toBe(true);
  expect([tool.x - 1, tool.x + 1, tool.z - 1.5, tool.z + 1.5].every(v => Math.abs(v * 2 - Math.round(v * 2)) < 1e-6)).toBe(true);
  await expect(page.locator('#build-status')).toHaveText('✓ Fits here · $30.00');
  await expect(page.locator('#build-tip')).toContainText(info.project.name === 'mobile-chromium' ? 'Tap the same spot again to place it.' : 'press Enter');
  // The green footprint on the floor is exactly the grid squares it will take.
  const foot = await page.evaluate(() => { const m = (window as any).BABYLON.EngineStore.LastCreatedScene.getMeshByName('build footprint'); return { on: m.isEnabled(), x: m.position.x, z: m.position.z, w: m.scaling.x, d: m.scaling.z }; });
  expect(foot).toEqual({ on: true, x: tool.x, z: tool.z, w: 2, d: 3 });
  if (info.project.name !== 'mobile-chromium') {
    // Reaching for the button across the shop does not drag the shelf along.
    for (const [x, z] of [[-3, 0], [1, -4], [4, 5]]) { const q = await floorAt(page, x, z); await page.mouse.move(q.x, q.y, { steps: 3 }); }
    const still = await page.evaluate(() => (window as any).seaside.tool());
    expect([still.x, still.z]).toEqual([tool.x, tool.z]);
    // R turns it, R turns it back, Enter places it.
    await page.keyboard.press('r');
    expect((await page.evaluate(() => (window as any).seaside.tool())).rot).toBe(90);
    await page.keyboard.press('r');
    await page.keyboard.press('Enter');
  } else {
    // On a phone, tapping the same spot again places it.
    await tap(tool.x, tool.z);
  }
  await expect.poll(async () => (await S(page)).layout.fixtures.some((f: any) => f.kind === 'shelf' && f.x === tool.x && f.z === tool.z)).toBe(true);
  await page.getByRole('button',{name:'Done building'}).click();
});

test('Build shows all five fixtures and pages through groceries without horizontal bars @mobile', async ({page},info) => {
  await seedStock(page, 18, true, 30, { plots: ['annex'] });
  const errors = await ready(page, 'manager');
  const click = async (id: string) => info.project.name === 'mobile-chromium'
    ? page.locator(id).tap() : page.locator(id).click();
  await click('#build-btn');
  await page.getByRole('button',{name:/Build a shelf/}).click();
  const stock = page.locator('#build-products'), active = stock.locator('[aria-pressed=true]');
  await stock.getByRole('button',{name:'🍎 Apples'}).click();
  await expect(page.locator('#build-prev')).toBeDisabled();
  await expect(active).toBeInViewport({ratio:.95});
  await expect(page.locator('#build-catalog button')).toHaveCount(5);
  expect(await page.locator('#build-catalog').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(stock).toHaveCSS('scrollbar-width','none');
  await click('#build-next');
  await expect(active).not.toBeInViewport();
  await expect(active).toHaveText('🍎 Apples');
  await click('#build-prev');
  await expect(active).toBeInViewport({ratio:.95});
  const last = stock.getByRole('button').last();
  await last.focus();
  await page.keyboard.press('Space');
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute('aria-pressed','true');
  await expect(last).toBeInViewport({ratio:.95});
  await expect(page.locator('#build-next')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#game')).toBeFocused();
  await expect(last).toBeInViewport({ratio:.95});
  await page.setViewportSize({width:844,height:390});
  await expect(last).toBeInViewport({ratio:.95});
  await expect(page.getByRole('button',{name:/✓ Place/})).toBeInViewport({ratio:.95});
  await click('#build-done');
  expect(errors).toEqual([]);
});

test('a new shop opens with three shelves, can add three more, then the Shelf card locks until a new room is bought', async ({page}) => {
  await ready(page, 'manager');
  const shelves = await page.evaluate(() => (window as any).seaside.state().layout.fixtures.filter((f: any) => f.kind === 'shelf').map((f: any) => f.product));
  expect(shelves).toEqual([0, 1, 2]);
  await page.evaluate(() => { for (const id of ['build-btn']) document.getElementById(id)!.hidden = false; });
  await page.getByRole('button',{name:/Build$/}).click();
  await expect(page.getByRole('button',{name:/^Build a shelf/})).toContainText('3 left');
  // Fill the first room (placing by tapping is covered by the build test above).
  const placed = await page.evaluate(() => { const sea = (window as any).seaside; return [[-1, 3.6], [3, 0], [3, 3.6]].map(([x, z]) => sea.build('shelf', { x, z, rot: 0, product: 3 })); });
  expect(placed.map((r: any) => r.reason || 'ok')).toEqual(['ok', 'ok', 'ok']);
  const card = page.getByRole('button',{name:'Shelf, locked: buy a new room first'});
  await expect(card).toContainText('Buy a room first');
  await card.click();
  await expect(page.locator('#build-status')).toHaveText('✕ Your shop is full! Buy a new room, then you can add more shelves.');
  // Decorations are fine.
  await page.getByRole('button',{name:/Build a potted plant/}).click();
  await expect(page.locator('#build-status')).toContainText('Tap the floor');
  await page.getByRole('button',{name:'Done building'}).click();
});

test('speech bubble text always fits inside the bubble', async ({page}) => {
  await ready(page, 'manager');
  const texts = ['🍎 ✓', '💳 Pip is helping me', 'Can you help me find 🥛 🍎 🍞?', '🛒 Done! To the register', 'Thanks, Ravi the very helpful clerk! 💛', 'Supercalifragilisticexpialidocious-and-even-longer-words'];
  for (const text of texts) {
    const r = await page.evaluate(t => (window as any).seaside.fitBubble(t), text);
    for (const w of r.widths) expect(w, text).toBeLessThanOrEqual(440);
    expect(r.lines.length * r.px * 1.12, text).toBeLessThanOrEqual(120);
    expect(r.px).toBeGreaterThanOrEqual(28);
  }
  // Short text stays big; a long sentence wraps onto two lines instead of shrinking to nothing.
  expect((await page.evaluate(() => (window as any).seaside.fitBubble('🍎 ✓'))).px).toBe(58);
  expect((await page.evaluate(() => (window as any).seaside.fitBubble('Can you help me find 🥛 🍎 🍞 today please?'))).lines.length).toBe(2);
});

test('people play a steady walk cycle while they walk, not a flicker of restarts', async ({page}) => {
  await seedStock(page, 18); // Day 2: shoppers walk around on their own
  await ready(page, 'manager');
  // Count every time a walk clip starts while shoppers walk in.
  await page.evaluate(() => { const P = (window as any).BABYLON.AnimationGroup.prototype, o = P.start; (window as any).walkStarts = 0; P.start = function (...a: any[]) { if (/ walk$/i.test(this.name)) (window as any).walkStarts++; return o.apply(this, a); }; });
  const walking = async () => page.evaluate(() => { const s = (window as any).seaside; return s.state().walkers.filter((w: any) => w.role !== 'staff' && w.route?.length).map((w: any) => s.walkClip(w.id)).filter(Boolean); });
  await expect.poll(async () => (await walking()).some((c: any) => /walk$/i.test(c.name) && c.playing), { timeout: 30000 }).toBe(true);
  await page.waitForTimeout(3000);
  const starts = await page.evaluate(() => (window as any).walkStarts);
  const people = (await page.evaluate(() => (window as any).seaside.state().shoppers.length)) + 1;
  // A few starts per person (walk in, stop at a shelf, walk on), not ten a second.
  expect(starts).toBeLessThanOrEqual(people * 4);
});

test('a child follows the adult with a continuous walking stride on a fast screen', async ({page}) => {
  await seedStock(page, 6, true, 30, {shopSeed:123, rng:20, autoServe:true});
  const errors = await ready(page,'manager');
  const result = await page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene, engine = scene.getEngine();
    // Drive the real person updates at 120 Hz even on a slow software renderer.
    const original = engine.getDeltaTime;
    engine.getDeltaTime = () => 1000 / 120;
    const seen = new Map(), sample = {backwards:0, distance:0, steps:0, restarts:0, rate:0};
    try {
      for (let i = 0; i < 120 * 12; i++) {
        scene.onBeforeRenderObservable.notifyObservers(scene);
        for (const node of scene.transformNodes) {
          if (node.name !== 'kid' && node.name !== 'customer') continue;
          const {x,z} = node.position, last = seen.get(node);
          const walking = node.name === 'kid' && scene.getAnimationGroupByName('kid '+node.uniqueId+' Walk_Kid');
          if (walking?.isPlaying) {
            if (!last?.active) sample.restarts++;
            sample.rate = Math.max(sample.rate, walking.speedRatio);
          }
          if (last) {
            const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx,dz);
            if (dx * Math.sin(node.rotation.y) + dz * Math.cos(node.rotation.y) < -1e-5) sample.backwards += d;
            if (node.name === 'kid') {
              sample.distance += d;
              if (walking?.isPlaying) sample.steps += d;
            }
          }
          seen.set(node, {x,z,active:walking?.isPlaying});
        }
      }
    } finally { engine.getDeltaTime = original; }
    return sample;
  });
  expect(result.distance).toBeGreaterThan(5);
  expect(result.steps).toBeGreaterThan(result.distance * .98);
  expect(result.restarts).toBeLessThan(10);
  expect(result.rate).toBeCloseTo(1.8);
  expect(result.backwards).toBeLessThan(.01);
  expect(errors).toEqual([]);
});

test('people still walk with their legs when the device asks for reduced motion', async ({page}) => {
  await seedStock(page, 18); // Day 2: shoppers walk around on their own
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page, 'manager');
  const walking = async () => page.evaluate(() => { const s = (window as any).seaside; return s.state().walkers.filter((w: any) => w.role !== 'staff' && w.route?.length).map((w: any) => s.walkClip(w.id)).filter(Boolean); });
  await expect.poll(async () => (await walking()).some((c: any) => /walk$/i.test(c.name) && c.playing), { timeout: 30000 }).toBe(true);
});

test('job interview: ask, compare two people, choose a job, hire; Not today is free; answers survive a reload', async ({page}) => {
  await ready(page, 'manager');
  const cands = await page.evaluate(() => (window as any).seaside.state().candidates);
  await page.getByRole('button',{name:/Staff/}).click();
  const cash0 = await cash(page);
  // Interview the first person, then say Not today: nothing is spent and nobody is hired.
  await page.getByRole('button',{name:'Interview '+cands[0].name}).click();
  await page.getByRole('button',{name:'What are you best at?'}).click();
  await expect(page.locator('.interview-talk')).toContainText(cands[0].name + ': I');
  await page.getByRole('button',{name:'Not today: back to job seekers'}).click();
  expect(await cash(page)).toBe(cash0);
  expect((await S(page)).staff.length).toBe(1);
  // Compare with a second person, and ask everything.
  await page.getByRole('button',{name:'Interview '+cands[1].name}).click();
  await expect(page.getByRole('button',{name:/^✓ Hire/})).toHaveCount(0);
  await page.getByRole('button',{name:'What are you best at?'}).click();
  await page.getByRole('button',{name:'Would you like to be paid every week or every month?'}).click();
  await page.getByRole('button',{name:/What job would you most enjoy/}).click();
  const talk = page.locator('.interview-talk');
  await expect(talk).toContainText(cands[1].pay === 'weekly' ? 'Every week, please!' : 'Every month, please!');
  const summary = page.locator('.interview-summary');
  await expect(summary).toContainText('⭐ Best at:');
  await expect(summary).toContainText('You choose!');
  await expect(summary).toContainText(/about \$\d+\.\d\d a day, paid every (week|month)/);
  await expect(summary).toContainText(/First payday: Day \d+/);
  // Answers are kept after a reload.
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  expect(await page.evaluate(id => (window as any).seaside.state().interviews[id], cands[1].id)).toEqual(['best', 'pay', 'enjoy']);
  await page.getByRole('button',{name:/Staff/}).click();
  await page.getByRole('button',{name:'Interview '+cands[1].name}).click();
  await expect(page.locator('.interview-talk')).toContainText(cands[1].pay === 'weekly' ? 'Every week, please!' : 'Every month, please!');
  // Choose the job that is NOT suggested: allowed.
  const pressed = page.getByRole('group',{name:'Choose a job for '+cands[1].name}).locator('button[aria-pressed=true]');
  const suggested = (await pressed.innerText()).includes('Cashier') ? 'cashier' : 'clerk';
  const other = suggested === 'cashier' ? 'Stock clerk' : 'Cashier';
  await page.getByRole('group',{name:'Choose a job for '+cands[1].name}).getByRole('button',{name:new RegExp(other)}).click();
  await page.getByRole('button',{name:new RegExp('^✓ Hire '+cands[1].name)}).click();
  await expect(page.locator('#staff-roster')).toContainText(cands[1].name);
  await expect(page.locator('#staff-roster')).toContainText(/paid every (week|month): \$0\.00 earned so far, payday on Day \d+/);
  const w = (await S(page)).staff.find((x: any) => x.name === cands[1].name);
  expect(w.role).toBe(suggested === 'cashier' ? 'clerk' : 'cashier');
  expect(w.pay).toBe(cands[1].pay);
  // The hire is saved with its agreement.
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  expect((await S(page)).staff.find((x: any) => x.name === cands[1].name).pay).toBe(cands[1].pay);
});

test('after growing the shop, build a second checkout, hire a cashier for it, and they serve the line', async ({page},info) => {
  test.setTimeout(150000);
  await seedStock(page, 18, true, 30, { plots: ['annex'], day: 6, cash: 60000, autoServe: true });
  await ready(page, 'manager');
  await page.getByRole('button',{name:/Build$/}).click();
  await page.getByRole('button',{name:/Build a checkout/}).click();
  await aimAt(page, info, 10.5, -2);
  await expect(page.locator('#build-status')).toHaveText('✓ Fits here · $120.00');
  await placeHere(page, info, 10.5, -2);
  await expect.poll(async () => (await S(page)).layout.fixtures.some((f: any) => f.kind === 'checkout')).toBe(true);
  await page.getByRole('button',{name:'Done building'}).click();
  const lane = (await S(page)).layout.fixtures.find((f: any) => f.kind === 'checkout').id;
  await tapScreen(page,info,'fixture',lane);
  await expect(page.locator('#sel-title')).toContainText('Checkout 2');
  await expect(page.locator('#sel-text')).toContainText('needs a cashier');
  // Hire a cashier: Pip has the main register, so they go to checkout 2.
  await page.getByRole('button',{name:'Open Staff'}).click();
  await expect(page.locator('#staff-count')).toContainText('of 6');
  const cand = await page.evaluate(() => (window as any).seaside.state().candidates[0]);
  await interviewAndHire(page, cand, 'cashier');
  await page.getByRole('button',{name:'Back to the shop'}).click();
  const station = (await S(page)).staff.find((w: any) => w.name === cand.name).station;
  expect(station).toBe(lane);
  await chooseFromShopList(page,'Checkout 2');
  await expect(page.locator('#sel-text')).toContainText(cand.name);
  await page.getByRole('button',{name:'Find '+cand.name}).click();
  await expect(page.locator('#sel-title')).toContainText(cand.name);
  await page.locator('#sel-close').click();
  // They call someone from the line and serve them.
  await expect.poll(async () => { const s = await S(page); return !!(s.lanes?.[lane]?.serving || s.lanes?.[lane]?.calling); }, { timeout: 90000 }).toBe(true);
  await expect.poll(async () => (await S(page)).today.sales, { timeout: 60000 }).toBeGreaterThan(0);
});

test.describe('default look', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
test('drawn look is on by default and Classic 3D look turns it off', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/game.html?guide=skip');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  expect(await page.evaluate(() => (window as any).seaside.look())).toEqual({drawn: true, outlines: true});
  await page.locator('#settings-open').click();
  // The quicker shaders really took (a new Babylon could word its own another way), and tests see every dot.
  expect(await page.evaluate(() => (window as any).seaside.drawing())).toMatchObject({shine: true, finish: true, scale: 1});
  await page.getByLabel(/Classic 3D look/).check();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.look())).toEqual({drawn: false, outlines: false});
  await page.getByLabel(/Classic 3D look/).uncheck();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.look())).toEqual({drawn: true, outlines: true});
  expect(errors).toEqual([]);
});
});

test('Auto serve is one tap from the HUD on a touch screen, and stays on after a reload @mobile', async ({page}) => {
  await seedStock(page, 18);
  await ready(page, 'manager');
  const auto = page.locator('#auto-serve');
  await expect(auto).toBeVisible();
  await expect(auto).toHaveText(/Auto serve: Off/);
  await auto.tap().catch(() => auto.click());
  await expect(auto).toHaveText(/Auto serve: On/);
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => (window as any).seaside.state().register.auto)).toBe(true);
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  await expect(page.locator('#auto-serve')).toHaveText(/Auto serve: On/);
});

test('the register card saves Auto serve both ways before any other action @mobile', async ({page},info) => {
  await seedStock(page, 18);
  const errors = await ready(page, 'manager');
  for (const on of [true, false]) {
    await openRegister(page, info);
    const card = page.locator('#sel-actions');
    await card.getByRole('button', { name: /^Auto serve:/ }).click();
    await expect(page.locator('#auto-serve')).toHaveAttribute('aria-pressed', String(on));
    await page.reload();
    await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
    await expect(page.locator('#auto-serve')).toHaveAttribute('aria-pressed', String(on));
    await expect(page.locator('#sales')).toHaveText('0');
  }
  expect(errors).toEqual([]);
});

test('the register card holds still while a finger is on it, so a tap is never lost to a rebuild', async ({page}) => {
  await seedStock(page, 18);
  await ready(page, 'manager');
  const reg = await page.evaluate(() => (window as any).seaside.screenOf('register'));
  await page.mouse.click(reg.x, reg.y);
  const btn = page.getByRole('button', {name: /^Auto serve:/});
  await expect(btn).toBeVisible();
  const box = (await btn.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const before = await btn.elementHandle();
  await page.waitForTimeout(2500); // the shop keeps changing underneath
  expect(await before!.evaluate((e: Element) => e.isConnected)).toBe(true);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().register.auto)).toBe(true);
});

test('on Day 2 Pelly walks you through hiring a stock clerk and ordering a box, inside the panels', async ({page},info) => {
  test.setTimeout(120000);
  const day1 = ['look','shelf','help','serve','auto','possess','return','closeDay'];
  await seedStock(page, 12, false, 30, { guide: { done: day1, paid: [], skipped: false, name: 'Pelly', color: '#f4f1ea', hat: 'captain' } });
  await page.goto('/game.html?guide=keep');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  await expect(page.locator('#guide-text')).toHaveText('Tap Staff, interview someone, and hire a stock clerk.');
  await page.locator('#staff-btn').click();
  await expect(page.locator('#staff-panel .panel-guide')).toContainText('stock clerk');
  const interview = page.locator('#staff-candidates').getByRole('button',{name:/^Interview /}).first();
  await expect(interview).toHaveClass(/guide-glow/);
  await interview.click();
  await page.getByRole('button',{name:'What are you best at?'}).click();
  await page.getByRole('button',{name:'Would you like to be paid every week or every month?'}).click();
  // The clerk job starts picked, and the Hire button glows.
  await expect(page.getByRole('button',{name:/Stock clerk/})).toHaveAttribute('aria-pressed','true');
  const hire = page.getByRole('button',{name:/^✓ Hire .* as stock clerk/});
  await expect(hire).toHaveClass(/guide-glow/);
  await hire.click();
  await page.getByRole('button',{name:'Back to the shop'}).click();
  await expect(page.locator('#guide-text')).toHaveText('Tap a shelf that is not full, then press Restock now.');
  // The arrow points at a shelf that can be restocked (milk, which is not full).
  await expect.poll(() => page.evaluate(() => (window as any).seaside.guideArrow()?.x)).toBe(-1);
  await tapUntil(page, info, 'shelf', 2, 'Milk');
  await page.getByRole('button',{name:'📦 Restock now'}).click();
  await expect(page.locator('#guide-text')).toHaveText('Tap Order and buy a box from Harbor Wholesale.');
  await page.getByRole('button',{name:'Close',exact:true}).click().catch(() => {});
  await page.locator('#order-btn').click();
  await expect(page.locator('#order-panel .panel-guide')).toContainText('Tap + to add a box');
  const plus = page.locator('#supply-list button.guide-glow');
  await expect(plus).toHaveCount(1);
  await plus.click();
  await expect(page.locator('#order-panel .panel-guide')).toContainText('pay for your box');
  await expect(page.locator('#order-place')).toHaveClass(/guide-glow/);
});

test('the shop is dressed: decor in every bought room, and a clock that follows the day', async ({page}) => {
  test.setTimeout(120000);
  await seedStock(page, 18, false, 30, { plots: ['annex', 'dock', 'garden'], day: 9, cash: 60000 });
  const errors = await ready(page, 'manager');
  await expect.poll(async () => (await page.evaluate(() => (window as any).seaside.decor())).ready, {timeout:30000}).toBe(true);
  const decor = await page.evaluate(() => (window as any).seaside.decor());
  expect(decor.floor).toEqual(['beach corner', 'crates', 'dock corner', 'garden corner', 'produce stand']);
  expect(decor.rooms).toBeGreaterThan(6);
  // The clock opens at 9 and reads 5 o'clock when the day is done.
  const morning = await page.evaluate(() => (window as any).seaside.clock());
  expect(morning.clocks).toBe(1);
  expect(morning.hour).toBeGreaterThanOrEqual(9);
  expect(morning.hour).toBeLessThan(17);
  await page.evaluate(() => (window as any).seaside.finishDay());
  await expect.poll(async () => (await page.evaluate(() => (window as any).seaside.clock())).shown, {timeout:15000}).toBeGreaterThan(16.9);
  expect(errors).toEqual([]);
});

test('a new shop opens with three random shelves from a bigger catalogue, and Alex asks for one of them', async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => { localStorage.removeItem('seaside-groceries-starter'); localStorage.setItem('seaside-groceries-seen-release', '9.9.9'); });
  await page.goto('/game.html?starter=watermelon,honey,donuts');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  const s = await page.evaluate(() => { const st = (window as any).seaside.state(); return { shelves: st.layout.fixtures.filter((f: any) => f.kind === 'shelf').map((f: any) => f.product) }; });
  expect(s.shelves).toEqual([15, 23, 17]);
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers.map((x: any) => x.name + ':' + x.items.join('+')).join(',')), {timeout:30000}).toContain('Alex:17');
  // Without a pick, every new shop is different: three products that need no upgrade.
  await page.evaluate(() => localStorage.clear());
  await page.goto('/game.html?seed=12345');
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  const random = await page.evaluate(() => (window as any).seaside.state().layout.fixtures.filter((f: any) => f.kind === 'shelf').map((f: any) => f.product));
  expect(new Set(random).size).toBe(3);
});

test('daylight follows the clock: golden light at closing time', async ({page}) => {
  const errors = await ready(page, 'manager');
  const morning = await page.evaluate(() => (window as any).seaside.daylight());
  expect(morning.hour).toBeLessThan(10);
  await page.evaluate(() => (window as any).seaside.finishDay());
  await expect.poll(async () => (await page.evaluate(() => (window as any).seaside.daylight())).hour, {timeout:15000}).toBeGreaterThan(16.9);
  const evening = await page.evaluate(() => (window as any).seaside.daylight());
  expect(evening.sun[2]).toBeLessThan(morning.sun[2] - 0.3);
  expect(errors).toEqual([]);
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('after one visit the whole game opens with no internet, and nothing is loaded from another site', async ({page, context, baseURL}) => {
    const origin = new URL(baseURL!).origin;
    const offsite: string[] = [];
    page.on('request', r => { if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== origin) offsite.push(r.url()); });
    // First visit: the home page installs the service worker, which caches every file of the game.
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), {timeout:30000}).toBe(true);
    const cached = await page.evaluate(async () => { const keys = await caches.keys(); const c = await caches.open(keys.find(k => k.startsWith('seaside-'))!); return (await c.keys()).map(r => new URL(r.url).pathname); });
    for (const f of ['/', '/game.html', '/game', '/vendor/babylonjs-7.54.3/babylon.js', '/assets/manifest.json']) expect(cached).toContain(f);
    // Now the internet goes away: the home page, the game and its 3D models all come from the cache.
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', {name:'Seaside Groceries', exact:true})).toBeVisible();
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.getByRole('link', {name:'Play game', exact:true}).click();
    await expect(page.locator('#loading')).toBeHidden({timeout:30000});
    await expect.poll(() => page.evaluate(() => {
      const s = (window as any).BABYLON?.EngineStore?.LastCreatedScene;
      return !!s?.activeCamera && s.getFrameId() > 2 && s.meshes.length > 50;
    }), { timeout: 30000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => (window as any).seaside.state().shoppers.length), {timeout:30000}).toBeGreaterThan(0);
    await expect(page.locator('#error')).toBeHidden();
    // The shop's 3D models loaded too (not the drawn stand-ins).
    await expect.poll(() => page.evaluate(() => (window as any).seaside.assets().ready.length), {timeout:30000}).toBeGreaterThan(5);
    expect((await page.evaluate(() => (window as any).seaside.assets())).failed).toBe(0);
    // A game link with a query (?guide=skip) also opens offline.
    await page.goto('/game.html?guide=skip');
    await expect(page.locator('#loading')).toBeHidden({timeout:30000});
    expect(errors).toEqual([]);
    expect(offsite).toEqual([]);
  });
});

// ---- Breaks and days off (issue #31, Mia's idea) ----
async function seedTeam(page: Page) {
  const rested = { energy: 100, mood: 80, daysWorked: 5, graceUntil: 0, warnings: [] };
  const save = { version: 2, day: 5, cash: 20000, owned: [], served: 10, best: 2, staffGranted: true, nextStaffId: 2,
    rest: { autoBreaks: false, autoDaysOff: false },
    staff: [{ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true, ...rested },
      { id: 's1', name: 'Ravi', role: 'clerk', trait: 'steady', station: null, look: 7, ...rested }] };
  await page.addInitScript(json => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('seaside-groceries-save-v2', json); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(save));
  await page.goto('/game.html?seed=6');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
}
const worker = (page: Page, id: string) => page.evaluate(id => { const s = (window as any).seaside.state(); return s.staff.find((w: any) => w.id === id) ?? null; }, id);
test('staff schedule: break now, back to the register, a day off with who covers, kept after a reload @mobile', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await seedTeam(page);
  await page.locator('#staff-btn').click();
  const roster = page.locator('#staff-roster');
  // Happiness and energy are words and icons, never only a color.
  await expect(roster).toContainText('😊 Happy');
  await expect(roster).toContainText('⚡ Full of energy');
  const auto = roster.getByRole('button', { name: /Auto breaks: Off/ });
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  const breakBtn = page.getByRole('button', { name: 'Break now for Pip' });
  const box = await breakBtn.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await breakBtn.click();
  await expect(roster).toContainText('☕ On a break');
  expect((await worker(page, 's0')).status).toBe('break');
  expect((await worker(page, 's0')).station).toBe(null);
  await page.getByRole('button', { name: 'Back to the shop' }).click();
  // Back at work after the break: on the register again.
  await expect.poll(async () => (await worker(page, 's0'))?.status, { timeout: 60000 }).not.toBe('break');
  expect((await worker(page, 's0')).station).toBe('register');
  // A day off: who covers is shown before it is given.
  await page.locator('#staff-btn').click();
  await expect(roster).toContainText('If Pip has Day 6 off');
  await expect(roster).toContainText('Nobody else can serve customers that day');
  await page.getByRole('button', { name: 'Give Day 6 off to Pip' }).click();
  await expect(roster).toContainText('🏖️ Day off on Day 6');
  await expect(page.getByRole('button', { name: 'Cancel day off for Pip' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the shop' }).click();
  // Saved straight away: a reload keeps the plan.
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  expect((await worker(page, 's0')).dayOff).toBe(6);
  // Day 6: Pip stays home, with nobody at the register and no extra body in the shop.
  await page.evaluate(() => (window as any).seaside.finishDay());
  await page.getByRole('button', { name: /Open Day 6/ }).click();
  const s = await page.evaluate(() => (window as any).seaside.state());
  expect(s.away.map((w: any) => w.id)).toEqual(['s0']);
  expect(s.staff.map((w: any) => w.id)).toEqual(['s1']);
  await page.locator('#staff-btn').click();
  await expect(roster).toContainText('🏖️ Day off today · back on Day 7');
  await page.getByRole('button', { name: 'Back to the shop' }).click();
  // Day 7: back at work, rested.
  await page.evaluate(() => (window as any).seaside.finishDay());
  await page.getByRole('button', { name: /Open Day 7/ }).click();
  const pip = await worker(page, 's0');
  expect([pip.station, pip.daysWorked]).toEqual(['register', 0]);
  expect(pip.energy).toBeGreaterThan(95);
  expect(errors).toEqual([]);
});
test('an unhappy helper warns you, and after sustained neglect leaves with their pay settled', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const save = { version: 2, day: 9, cash: 20000, owned: [], served: 10, best: 2, staffGranted: true, nextStaffId: 3, rest: { autoBreaks: false },
    staff: [{ id: 's0', name: 'Pip', role: 'cashier', trait: 'starter', station: 'register', starter: true, energy: 90, mood: 35, daysWorked: 5, graceUntil: 0, warnings: [] },
      { id: 's2', name: 'Nia', role: 'clerk', trait: 'strong', station: null, pay: 'monthly', hiredDay: 2, owed: 900, energy: 90, mood: 6, daysWorked: 9, graceUntil: 0,
        warnings: [{ day: 7, kind: 'leaving' }, { day: 8, kind: 'leaving' }] }] };
  await page.addInitScript(json => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('seaside-groceries-save-v2', json); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(save));
  await page.goto('/game.html?seed=6');
  await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
  await page.locator('#staff-btn').click();
  await expect(page.locator('#staff-roster')).toContainText('😢 Very unhappy');
  await page.getByRole('button', { name: 'Back to the shop' }).click();
  await page.evaluate(() => (window as any).seaside.finishDay());
  const day = page.locator('#day-stats');
  await expect(day).toContainText('Nia decided to leave');
  await expect(day).toContainText('give helpers a break each day and a day off every week');
  await expect(day).toContainText('Payday for Nia');
  await expect(day).toContainText('Pip: “I haven\'t had a day off in a while.”');
  await page.getByRole('button', { name: /Open Day 10/ }).click();
  const s = await page.evaluate(() => (window as any).seaside.state());
  expect(s.staff.map((w: any) => w.id)).toEqual(['s0']);
  expect(errors).toEqual([]);
});

for (const soldOut of [false, true]) {
  test('the last visitor leaves empty-handed and the next day opens after ' + (soldOut ? 'selling out' : 'high prices'), async ({page}) => {
    test.setTimeout(120000);
    const empty = [];
    for (let shelf = 0; shelf < 6; shelf++) for (const level of [0,1,2])
      for (const side of ['w','e']) for (const j of [0,1,2]) empty.push(`shelf${shelf}-l${level}-${side}${j}`);
    const extra = soldOut ? { stock: { empty, storeroom: {}, sold: empty.length } }
      : { prices: { apples: 250, bread: 500, milk: 700, bananas: 350, peas: 300, tshirt: 2000 } };
    await seedStock(page, 18, false, 0, extra);
    const errors = await ready(page, 'manager');
    await page.locator('#speed').click();
    await expect(page.locator('#day-title')).toHaveText('Day 2 complete!', { timeout: 80000 });
    await expect(page.locator('#next-day')).toBeVisible();
    expect((await S(page)).today.visits).toHaveLength(10);
    expect((await S(page)).today.sales).toBe(0);
    await expect(page.locator('.money-check')).toContainText('It all adds up');
    await page.locator('#next-day').click();
    await page.reload();
    await expect(page.locator('#loading')).toBeHidden({ timeout: 30000 });
    await expect(page.locator('#day')).toHaveText('3');
    await expect(page.locator('#money')).toHaveText('$120.00');
    expect(errors).toEqual([]);
  });
}

test('a changed basket after Back and Undo accepts the total on the new receipt', async ({page},info) => {
  // The Day 2 opening save from the playtest, with Shelly asking for bread and bananas.
  const fixtures = [2,1,3].map((product, i) => ({
    id: 'shelf' + i, kind: 'shelf', product, x: i === 2 ? -1 : -5, z: i === 1 ? 3.6 : 0, rot: 0, day: 0
  }));
  await seedStock(page, 18, false, 36, {
    shopSeed: 1916298011, rng: 2420251287, reputation: 60, layout: { nextId: 6, fixtures }
  });
  const errors = await ready(page, 'manager');
  await page.locator('#pause').click();
  for (const name of ['Bread', 'Bananas']) {
    await chooseFromShopList(page, name);
    await page.getByRole('button', { name: /^Pick 1 for/ }).click();
  }
  await page.evaluate(() => (window as any).seaside.forcePayment('card'));
  await openRegister(page, info);
  await page.getByRole('button', { name: 'Serve customer' }).click();
  await expect(page.locator('#receipt')).toContainText('$1.75');
  await page.locator('#close').click();
  await page.locator('#undo').click();
  await chooseFromShopList(page, 'Bananas');
  await page.getByRole('button', { name: 'Raise the price of Bananas' }).click();
  await page.getByRole('button', { name: /^Pick 1 for/ }).click();
  await openRegister(page, info);
  await page.getByRole('button', { name: 'Serve customer' }).click();
  await expect(page.locator('#receipt')).toContainText('$2.00');
  await page.locator('#answer').fill('4.50');
  await page.locator('#submit').click();
  await expect(page.locator('#money')).toHaveText('$124.50');
  expect((await S(page)).today.firstTry).toBe(1);
  expect(errors).toEqual([]);
});

test('a relief cashier serves on a day off, survives reload and gives the register back', async ({ page }) => {
  test.setTimeout(100000);
  await seedStock(page, 18, false, 30, { day: 6, autoServe: true, staff: [
    { id:'s0', name:'Pip', role:'cashier', trait:'starter', station:'register', starter:true, mood:80, dayOff:6 },
    { id:'s1', name:'Marlo', role:'cashier', trait:'friendly', station:null, pay:'monthly', hiredDay:5, owed:100 },
  ] });
  const errors = await ready(page, 'manager');
  expect((await worker(page, 's1')).station).toBe('register');
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  expect((await worker(page, 's1')).station).toBe('register');
  await page.locator('#staff-btn').click();
  const rows = page.locator('#staff-roster .shop-item');
  await expect(rows.filter({ has: page.getByText('Pip', {exact:true}) })).not.toContainText('on the register');
  await expect(rows.filter({ has: page.getByText('Marlo', {exact:true}) })).toContainText('on the register');
  await expect(rows.filter({ has: page.getByText('Marlo', {exact:true}) })).toContainText('payday on Day 34');
  await page.locator('#staff-close').click();
  await chooseFromShopList(page, /^Marlo ·/);
  await expect(page.locator('#sel-note')).toContainText('paid every month · payday on Day 34');
  await page.keyboard.press('Escape');
  await page.locator('#speed').click();
  await expect.poll(() => page.evaluate(() => (window as any).seaside.state().today.auto), {timeout:45000}).toBeGreaterThan(0);
  await page.evaluate(() => (window as any).seaside.finishDay());
  await page.getByRole('button', { name: /Open Day 7/ }).click();
  expect((await worker(page, 's0')).station).toBe('register');
  expect((await worker(page, 's1')).station).toBeNull();
  expect(errors).toEqual([]);
});

test('price labels repaint in place, including the freezer, and orders show losses after reload', async ({ page }) => {
  await seedStock(page, 18, false, 30, { owned:['freezer'], prices:{ milk:200 } });
  const errors = await ready(page, 'manager');
  const labels = () => page.evaluate(() => {
    const scene = (window as any).BABYLON.EngineStore.LastCreatedScene;
    return ['label Milk A', 'label Milk B', 'end label Milk', 'freezer sign'].map(name => {
      const tex = scene.textures.find((t:any) => t.name === name);
      const pixels = tex.getContext().getImageData(0, 110, 768, 72).data;
      return [tex.uniqueId, pixels.reduce((n:number, x:number, i:number) => (n + x * i) >>> 0, 0)];
    });
  });
  const before = await labels();
  for (const name of ['Milk', 'Ice cream']) {
    await chooseFromShopList(page, name);
    await page.getByRole('button', { name:'Lower the price of ' + name }).click();
    await page.keyboard.press('Escape');
  }
  const updated = await labels();
  for (const [i, [id, pixels]] of updated.entries()) {
    expect(id).toBe(before[i][0]);
    expect(pixels).not.toBe(before[i][1]);
  }
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  expect((await labels()).map(row => row[1])).toEqual(updated.map(row => row[1]));
  await page.locator('#order-btn').click();
  await expect(page.locator('.supply-row').filter({hasText:'Milk · box of 6'})).toContainText('You sell for $1.75 · you lose $0.15 each');
  expect(errors).toEqual([]);
});

test('a new report starts with its title even after scrolling the upgrade shop @mobile', async ({ page }) => {
  await seedStock(page, 18, false, 30, { day:6, cash:60000, plots:['annex'] });
  const errors = await ready(page, 'manager');
  const report = page.locator('#day-panel article');
  await page.evaluate(() => (window as any).seaside.finishDay());
  await page.locator('#shop-list .shop-item', {hasText:'Book corner'}).getByRole('button').click();
  await expect(page.locator('#shop-list .shop-item', {hasText:'Book corner'})).toContainText('Owned');
  expect(await report.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.locator('#next-day').click();
  await page.evaluate(() => (window as any).seaside.finishDay());
  await expect(page.locator('#day-title')).toHaveText('Day 7 complete!');
  await expect(page.locator('#day-title')).toBeInViewport();
  expect(await report.evaluate(el => el.scrollTop)).toBe(0);
  expect(errors).toEqual([]);
});

test('stamp book offers six optional goals and keeps a choice through reload @mobile', async ({ page }) => {
  test.setTimeout(120000);
  await seedStock(page, 18, false, 30, { day:5, autoServe:true });
  const errors = await ready(page, 'manager');
  const button = page.locator('#stamp-btn');
  await expect(button).toContainText('Full baskets');
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.locator('#pause').click();
  await button.click();
  await expect(page.locator('.stamp-grid button')).toHaveCount(6);
  const turtle = page.getByRole('button', {name:/^Turtle stamp/});
  expect((await turtle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await turtle.click();
  await expect(turtle).toHaveAttribute('aria-pressed', 'true');
  await expect(button).toContainText('Different goods sold');
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({ timeout:30000 });
  await expect(button).toContainText('Different goods sold');
  await page.locator('#speed').click();
  await expect(button).toContainText('Stamp ready!', { timeout:65000 });
  await page.evaluate(() => (window as any).seaside.finishDay());
  await expect(page.locator('.stamp-report')).toContainText('Turtle stamp earned!');
  await page.locator('#next-day').click();
  await button.click();
  await expect(turtle).toBeDisabled();
  await expect(turtle).toContainText('Collected');
  expect(errors).toEqual([]);
});

test('buying the fish tank and reloading preserves custom shelves and a second checkout', async ({page}) => {
  const layout = { nextId:9, fixtures:[
    {id:'shelf0',kind:'shelf',x:-5,z:0,rot:0,day:0,product:2},
    {id:'shelf1',kind:'shelf',x:-5,z:3.6,rot:0,day:0,product:1},
    {id:'shelf2',kind:'shelf',x:-1,z:0,rot:0,day:0,product:3},
    {id:'decor6',kind:'plant',x:5.5,z:4.5,rot:0,day:3},
    {id:'shelf7',kind:'shelf',x:10.5,z:2,rot:0,day:4,product:7},
    {id:'checkout8',kind:'checkout',x:10.5,z:-2,rot:0,day:7},
  ] };
  await seedStock(page, 18, false, 30, { day:18, cash:30000, plots:['annex'], layout });
  const errors = await ready(page,'manager');
  await page.evaluate(() => (window as any).seaside.finishDay());
  await page.locator('#shop-list .shop-item', {hasText:'Fish tank'}).getByRole('button').click();
  await expect(page.locator('#shop-list .shop-item', {hasText:'Fish tank'})).toContainText('Owned');
  await page.reload();
  await expect(page.locator('#loading')).toBeHidden({timeout:30000});
  const after = await S(page);
  expect(after.owned).toContain('aquarium');
  expect(after.layout.fixtures.filter((f:any) => !f.fixed)).toEqual(layout.fixtures);
  expect(errors).toEqual([]);
});

test('the day goal stays visible and Auto serve leaves room for Undo on narrow phones @mobile', async ({page}) => {
  await page.setViewportSize({ width:320, height:568 });
  await seedStock(page, 18, true, 30, { day:15, autoServe:true });
  const errors = await ready(page,'manager');
  await page.locator('#pause').click();
  const auto = page.locator('#auto-serve');
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height:740 });
    await expect(page.locator('#goal')).toBeVisible();
    await expect(page.locator('#day')).toHaveText('15');
    await expect(page.locator('#stamp-btn')).toBeVisible();
    expect((await page.locator('#undo').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const on of [true, false]) {
      await expect(auto).toHaveAttribute('aria-pressed', String(on));
      const card = (await page.locator('#order-card').boundingBox())!;
      const button = (await auto.boundingBox())!;
      expect(card.x + card.width).toBeLessThan(button.x);
      expect(button.x + button.width).toBeLessThanOrEqual(width);
      await auto.click();
    }
  }
  expect(errors).toEqual([]);
});
