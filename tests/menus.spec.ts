import { test, expect, type Locator, type Page } from '@playwright/test';

test.use({ hasTouch: true });

async function openShop(page: Page, tablet = false) {
  await page.setViewportSize(tablet ? { width:768, height:1024 } : { width:320, height:568 });
  await page.addInitScript(() => {
    localStorage.setItem('seaside-groceries-save-v2', JSON.stringify({
      version:2, day:8, served:40, cash:12576, plots:['annex'], staffGranted:true, nextStaffId:2, rng:20, shopSeed:123,
      staff:[
        { id:'s0', name:'Pip', role:'cashier', trait:'starter', station:'register', starter:true },
        { id:'s1', name:'Ravi', role:'clerk', trait:'steady', station:null, look:7 },
      ],
    }));
  });
  await page.goto('/game.html?guide=skip&starter=apples,bread,milk&look=classic');
  await expect(page.locator('#loading')).toBeHidden({ timeout:40000 });
  await expect(page.locator('#error')).toBeHidden();
  await page.locator('#pause').tap();
  await expect(page.locator('#paused-chip')).toBeVisible();
}

const state = (p: Page) => p.evaluate(() => (window as any).seaside.state());
async function reachable(button: Locator) {
  await expect(button).toBeInViewport({ ratio:1 });
  await expect.poll(() => button.evaluate(b => {
    const r=b.getBoundingClientRect();
    return r.width>=44 && r.height>=44 && b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  })).toBe(true);
}
async function closeMenu(menu: Locator) {
  const button=menu.locator('.menu-close');
  await expect(button).toHaveAccessibleName(/^Close/);
  await reachable(button);
  await button.tap();
  await expect(menu).toBeHidden();
}

test('phone controls and menu exits work after scrolling and rotation @smoke', async ({page,browserName}) => {
  await openShop(page);
  const before=await state(page);
  if(browserName==='chromium'){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34}});
    await expect.poll(()=>page.evaluate(()=>{
      const bounds=(id:string)=>document.getElementById(id)!.getBoundingClientRect();
      return bounds('hud').top>=59 && bounds('hud').bottom<=bounds('order-card').top &&
        bounds('mgr-bar').bottom<=innerHeight-34;
    })).toBe(true);
    await page.locator('#manager-list').tap();
    const list=page.locator('#shop-dialog');
    await expect.poll(()=>list.evaluate(e=>e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(59);
    await closeMenu(list);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{}});
    await cdp.detach();
  }
  for (const id of ['home-link','settings-open','sound','speed','auto-serve','paused-chip','center-view','pause','manager-list','staff-btn','order-btn','build-btn']) {
    await reachable(page.locator('#'+id));
  }
  await page.locator('#sound').tap();
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed','false');
  await page.locator('#settings-open').tap();
  const settings=page.locator('.settings-dialog');
  await settings.getByLabel('Larger text').check();
  await settings.getByLabel('Left-handed controls').check();
  await settings.evaluate(e=>e.scrollTop=e.scrollHeight);
  await closeMenu(settings);
  await page.locator('#manager-list').tap();
  const list=page.locator('#shop-dialog');
  await list.evaluate(e=>e.scrollTop=e.scrollHeight);
  await closeMenu(list);
  await page.locator('#manager-list').tap();
  await list.getByRole('button',{name:'Milk',exact:true}).tap();
  const card=page.locator('#select-card');
  await expect(card.locator('#sel-title')).toContainText('Milk');
  await page.setViewportSize({ width:568, height:320 });
  await card.locator('.menu-body').evaluate(e=>e.scrollTop=e.scrollHeight);
  await closeMenu(card);
  await page.locator('#manager-list').tap();
  const editor=page.locator('#guide-editor');
  await list.getByRole('button',{name:/Your guide/}).tap();
  await editor.getByLabel('Guide name').fill('Oops');
  await editor.locator('summary').tap();
  await closeMenu(editor);
  expect((await state(page)).guide.name).toBe(before.guide.name);
  await page.locator('#view-toggle').tap();
  await reachable(page.locator('#action'));
  await reachable(page.locator('#look-speed'));
  await page.locator('#look-speed').tap();
  await expect(page.locator('#look-speed')).not.toHaveText('Look: normal');
  await page.locator('#view-toggle').tap();
  await page.locator('#build-btn').tap();
  const picker=page.locator('#build-fixture');
  await reachable(picker);
  await picker.selectOption({label:'Milk'});
  const sell=page.locator('#build-actions .bye');
  await reachable(sell);
  await sell.tap();
  const confirm=page.locator('#build-actions .confirm');
  await reachable(confirm);
  await page.setViewportSize({width:320,height:568});
  await reachable(confirm);
  await page.locator('#build-actions').getByRole('button',{name:'Back'}).tap();
  await page.getByRole('button',{name:/^Build a shelf/}).tap();
  await reachable(page.locator('#build-next'));
  await page.locator('#build-actions').getByRole('button',{name:/Cancel/}).tap();
  await page.locator('#build-done').tap();
  await expect(page.locator('#build-bar')).toBeHidden();
  expect((await state(page)).layout.fixtures).toEqual(before.layout.fixtures);
  expect((await state(page)).time).toBe(before.time);
  await page.locator('#paused-chip').tap();
  await expect.poll(async ()=>(await state(page)).time).toBeGreaterThan(before.time);
});

test('tablet staff, cart and day report can be closed without hiring, paying or opening tomorrow @smoke', async ({page}) => {
  await openShop(page,true);
  const before=await state(page);
  const staff=page.locator('#staff-panel'),order=page.locator('#order-panel'),report=page.locator('#day-panel');
  await page.locator('#staff-btn').tap();
  await staff.getByRole('button',{name:/^Interview /}).first().tap();
  await expect(staff.locator('.interview')).toBeVisible();
  await staff.locator('.menu-body').evaluate(e=>e.scrollTop=e.scrollHeight);
  await closeMenu(staff);
  expect((await state(page)).staff).toHaveLength(before.staff.length);
  await page.locator('#order-btn').tap();
  await order.getByRole('button',{name:'More Milk boxes'}).tap();
  await order.locator('#order-place').tap();
  await expect(order.locator('#order-place')).toContainText('Tap again');
  await page.setViewportSize({ width:1024, height:768 });
  await order.locator('.menu-body').evaluate(e=>e.scrollTop=e.scrollHeight);
  await reachable(order.locator('#order-place'));
  await closeMenu(order);
  const after=await state(page);
  expect(after.cash).toBe(before.cash);
  expect(after.orders).toHaveLength(before.orders.length);
  await page.locator('#order-btn').tap();
  await expect(order.locator('#cart-summary')).toContainText('1 box');
  await expect(order.locator('#order-place')).not.toContainText('Tap again');
  await page.keyboard.press('Escape');
  await expect(order).toBeHidden();
  await page.locator('#paused-chip').tap();
  await page.evaluate(()=>(window as any).seaside.finishDay());
  await page.locator('#day-order').tap();
  await expect(order.locator('#order-close')).toHaveAccessibleName('Back to the day report');
  await closeMenu(order);
  await expect(report).toBeVisible();
  await report.locator('article').evaluate(e=>e.scrollTop=e.scrollHeight);
  await reachable(report.locator('.menu-close'));
  await report.locator('.menu-close').tap();
  await expect(report.locator('#shop-list')).toBeHidden();
  await expect(report.locator('#report-reopen')).toBeVisible();
  await expect(report.locator('#next-day')).toHaveText('Open Day 9 ▶');
  const time=(await state(page)).time;
  await report.locator('#report-reopen').tap();
  await expect(report.locator('#day-stats')).toBeVisible();
  expect((await state(page)).time).toBe(time);
  await page.keyboard.press('Escape');
  await report.locator('#next-day').tap();
  await expect(report).toBeHidden();
  expect((await state(page)).day).toBe(9);
});
