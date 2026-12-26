// Ordering stock from Harbor Wholesale (issue #11): the order screen, the cart and the delivery pile.
import { money, currentObjective, STAFF_DOOR, fixtureForProduct, stockOf, SUPPLIER, caseCost, marginOf, priceOf, suggestions, incomingUnits, spendable, AUTO_DEFAULT, MAX_CASES_PER_LINE, MAX_CASES_PER_ORDER, MAX_OPEN_ORDERS, openOrders } from '../sim/index.js';
import { el, rememberRowButton } from './dom.js';

export function createOrders(deps){
const {$,node,products,S,simClock,persist,run,tone,cardboardBox,pellySays,refresh,toast,clearInput}=deps;
let cart={},cartRef=null,payConfirm=false,cancelConfirm=null;
const newCartRef=()=>'cart-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*1e6).toString(36);
const isUnlocked=i=>!products[i].unlockedBy||S.owned.includes(products[i].unlockedBy)||S.layout.plots.includes(products[i].unlockedBy);
const unlockedProducts=()=>products.map((p,i)=>i).filter(isUnlocked);
function cartLines(){return Object.entries(cart).filter(([,n])=>n>0).map(([p,n])=>({product:+p,cases:n}));}
const boxCount=()=>Object.values(cart).reduce((sum,n)=>sum+n,0);
function cartCost(){return cartLines().reduce((t,l)=>t+l.cases*caseCost(l.product),0);}
function orderLabel(o){return o.lines.map(l=>products[l.product].emoji+'×'+l.cases).join(' ');}
function orderStatus(o){
  if(o.status==='ordered')return '🚚 Arrives in '+Math.max(1,Math.ceil(o.dueAt-S.time))+'s';
  if(o.status==='waiting'){const left=o.lines.reduce((n,l)=>n+l.units-l.delivered,0);return '📦 '+left+' waiting for room in the storeroom';}
  if(o.status==='delivered')return '✅ Delivered';
  return 'Cancelled · '+money(o.refunded)+' back';
}
function renderOrders(){
  const list=$('supply-list'),restoreFocus=rememberRowButton(list);
  list.replaceChildren();const sug=suggestions(S);
  const ordering=currentObjective(S)?.id==='order';
  const boxes=boxCount(),full=boxes>=MAX_CASES_PER_ORDER,waiting=openOrders(S).length>=MAX_OPEN_ORDERS;
  {$('order-panel').querySelector('.panel-guide')?.remove();if(ordering){const g=pellySays(Object.values(cart).some(n=>n>0)?'Now tap the button at the bottom to pay for your box.':'Tap + to add a box of something.');if(g)list.before(g);}}
  // Only things the shop has a shelf for can be ordered.
  for(const i of unlockedProducts().filter(i=>fixtureForProduct(S,i))){
    const p=products[i],f=fixtureForProduct(S,i),st=f&&stockOf(S,f.id),n=cart[i]??0,auto=S.autoOrder.skus[p.id];
    const row=el('div','supply-row');row.append(el('span','shop-icon',p.emoji));
    const text=el('div');text.append(el('strong',null,p.name+' · box of '+p.caseSize));
    text.append(el('small',null,money(caseCost(i))+' a box ('+money(p.cost)+' each)'));
    const margin=marginOf(i,S);
    text.append(el('small','margin','You sell for '+money(priceOf(S,i))+' · you '+(margin<0?'lose ':'keep ')+money(Math.abs(margin))+' each'));
    text.append(el('small',null,(st?'Shelf '+st.onShelf+'/'+st.capacity+' · ':'')+'Storeroom '+(S.stock.storeroom[p.id]??0)+(incomingUnits(S,i)?' · Coming '+incomingUnits(S,i):'')));
    if(sug[i])text.append(el('span','suggest','💡 Suggested: '+sug[i]+(sug[i]===1?' box':' boxes')));
    row.append(text);
    const ctl=el('div','supply-controls'),step=el('div','stepper');
    const minus=el('button',null,'−');minus.type='button';minus.setAttribute('aria-label','Fewer '+p.name+' boxes');minus.disabled=n<=0;minus.onclick=()=>{cart[i]=Math.max(0,n-1);payConfirm=false;renderOrders();};
    const out=el('output',null,String(n));out.setAttribute('aria-label',p.name+' boxes in your order');
    const plus=el('button',null,'+');plus.type='button';plus.setAttribute('aria-label','More '+p.name+' boxes');plus.disabled=full||n>=MAX_CASES_PER_LINE;plus.onclick=()=>{cart[i]=n+1;payConfirm=false;renderOrders();};if(ordering&&!Object.values(cart).some(n=>n>0)&&!list.querySelector('.guide-glow'))plus.classList.add('guide-glow');
    step.append(minus,out,plus);
    const at=el('button','auto-toggle','Auto: '+(auto?.on?'On':'Off'));at.type='button';at.setAttribute('aria-pressed',String(!!auto?.on));at.setAttribute('aria-label','Auto-order '+p.name);
    at.onclick=()=>{const r=run('setAutoOrder',i,{on:!auto?.on});if(!r.ok)toast(r.reason);persist();renderOrders();};
    ctl.append(step,at);row.append(ctl);list.append(row);
  }
  const cost=cartCost(),can=spendable(S);
  $('cart-summary').replaceChildren(el('strong',null,boxes?boxes+(boxes===1?' box':' boxes')+' · '+money(cost)+(full?' · Van full':''):'Nothing in your order yet'),el('small',null,'Store money '+money(S.cash)+(boxes&&cost<=can?' → '+money(S.cash-cost)+' after paying':'')+(can<S.cash?" · today's sales can be spent after closing":'')));
  const place=$('order-place');place.classList.toggle('confirm',payConfirm);place.classList.toggle('guide-glow',ordering&&Object.values(cart).some(n=>n>0));
  place.textContent=waiting?'Wait for a delivery':!boxes?'Choose some boxes':cost>can?'Not enough money to spend':payConfirm?'Tap again to pay '+money(cost):'Order '+boxes+(boxes===1?' box':' boxes')+' · '+money(cost);
  place.disabled=waiting||!boxes||cost>can;
  $('order-suggest').disabled=full||!Object.entries(sug).some(([p,n])=>n>(cart[p]??0));
  const hist=$('order-history');hist.replaceChildren();
  const orders=[...S.orders].reverse();
  if(!orders.length)hist.append(el('p','staff-empty','No orders yet. Your first delivery from '+SUPPLIER+' will show up here.'));
  for(const o of orders){
    const row=el('div','order-row'),t=el('div');t.append(el('strong',null,o.id+' · '+orderLabel(o)+' · '+money(o.cost)+(o.auto?' · auto':'')),el('small',null,orderStatus(o)));row.append(t);
    if(o.status==='ordered'||o.status==='waiting'){
      const b=el('button',cancelConfirm===o.id?'confirm':'',cancelConfirm===o.id?'Tap again to cancel':'Cancel');b.type='button';b.setAttribute('aria-label',cancelConfirm===o.id?'Tap again to cancel '+o.id:'Cancel '+o.id);
      b.onclick=()=>{if(cancelConfirm!==o.id){cancelConfirm=o.id;renderOrders();return;}cancelConfirm=null;const r=run('cancelOrder',o.id);if(!r.ok)toast(r.reason);renderOrders();};row.append(b);
    }
    hist.append(row);
  }
  restoreFocus();
  $('reserve-amount').textContent=money(S.autoOrder.reserve);
  $('reserve-down').disabled=S.autoOrder.reserve===0;
  $('reserve-up').disabled=S.autoOrder.reserve+500>1000000;
  $('auto-note').textContent='Turn on Auto for a product and '+SUPPLIER+' sends '+AUTO_DEFAULT.cases+' boxes whenever its storeroom drops to '+AUTO_DEFAULT.threshold+' or fewer, as long as you keep the money below. Nothing is ever bought unless you switch it on.';
}
function placeCartOrder(){
  if(!payConfirm){payConfirm=true;renderOrders();return;}
  payConfirm=false;
  const r=run('placeOrder',cartLines(),{ref:cartRef});
  if(!r.ok){toast(r.reason);tone(false);renderOrders();return;}
  cart={};cartRef=newCartRef();$('order-note').hidden=true;renderOrders();
}
function openOrders_(){
  clearInput();if(!cartRef)cartRef=newCartRef();payConfirm=false;cancelConfirm=null;
  // The player may have sold the last shelf for an item since closing this draft.
  const removed=cartLines().filter(l=>!fixtureForProduct(S,l.product));
  for(const l of removed)delete cart[l.product];
  const note=$('order-note');
  note.hidden=!removed.length;
  note.textContent=removed.length?'You no longer have a shelf for '+removed.map(l=>products[l.product].name).join(', ')+'. We took those boxes out of your order.':'';
  const fromReport=!$('day-panel').hidden;
  $('order-close').textContent=fromReport?'Report':'Back';
  $('order-close').setAttribute('aria-label',fromReport?'Back to the day report':'Back to the shop');
  renderOrders();$('order-panel').hidden=false;simClock.paused=true;
  $('order-panel').querySelector('.menu-body').scrollTop=0;
}
function closeOrders(){$('order-panel').hidden=true;if($('day-panel').hidden&&$('staff-panel').hidden)simClock.paused=false;refresh();}
$('order-btn').onclick=openOrders_;$('day-order').onclick=openOrders_;$('order-close').onclick=closeOrders;$('order-place').onclick=placeCartOrder;
$('order-suggest').onclick=()=>{
  let room=MAX_CASES_PER_ORDER-boxCount();
  for(const [p,n] of Object.entries(suggestions(S))){
    const have=cart[p]??0,add=Math.min(room,Math.max(0,n-have));
    cart[p]=have+add;room-=add;
    if(!room)break;
  }
  payConfirm=false;renderOrders();
};
$('reserve-down').onclick=()=>{run('setAutoReserve',Math.max(0,S.autoOrder.reserve-500));persist();renderOrders();};
$('reserve-up').onclick=()=>{run('setAutoReserve',S.autoOrder.reserve+500);persist();renderOrders();};
// Boxes from the van, stacked by the Staff only door for a moment before they are carried in.
let deliveryPile=null,deliveryUntil=0;
function showDelivery(boxes){
  if(deliveryPile)deliveryPile.dispose();deliveryPile=node('delivery pile',STAFF_DOOR.x+.42,0,STAFF_DOOR.z-1.05);
  for(let i=0;i<Math.min(4,boxes);i++)cardboardBox(deliveryPile,(i%2)*.06,.22+i*.45,(i%2)*-.05,1.4);
  deliveryUntil=performance.now()+9000;
}

return {isUnlocked,orderLabel,renderOrders,openOrders_,closeOrders,showDelivery,get deliveryPile(){return deliveryPile;},set deliveryPile(v){deliveryPile=v;},get deliveryUntil(){return deliveryUntil;},set deliveryUntil(v){deliveryUntil=v;}};
}
