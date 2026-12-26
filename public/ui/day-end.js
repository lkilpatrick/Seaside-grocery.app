// End of day: stars, the tip jar, the money story and the upgrade shop.
import { UPGRADES, money, dayGoal, workerById, WARNINGS, currentObjective } from '../sim/index.js';
import { el } from './dom.js';
import { stampReport } from './stamps.js';

// Accuracy applies only to questions the player answered. Team service is
// measured by how many customers paid before half their patience ran out.
export function checkoutRows(s){
  const manual=s.sales-s.auto;
  const rows=[['Customers served',String(s.sales)]];
  if(manual)rows.push(['You got it right first time',s.firstTry+' of '+manual],['Your best streak',String(s.best)]);
  if(s.auto)rows.push(['Your team served quickly',s.autoGood+' of '+s.auto]);
  return rows;
}

export function createDayEnd(deps){
const {$,canvas,cam,EYE,say,disposeCustomer,touchMode,S,simClock,people,owned,persist,run,chime,refresh,toast,confetti,clearInput}=deps;
// ---- End of day: stars, the tip jar and the upgrade shop ----
function endDay(){
  if(!$('day-panel').hidden)return;
  const r=run('closeDay');if(!r.ok)return;
  const s=r.events[0].summary;simClock.paused=true;clearInput();
  $('day-title').textContent='Day '+s.day+' complete!';
  $('day-stars').textContent='★'.repeat(s.stars)+'☆'.repeat(3-s.stars);$('day-stars').setAttribute('aria-label',s.stars+' out of 3 stars');
  $('day-stats').replaceChildren();
  if(s.stamp)$('day-stats').append(stampReport(s.stamp));
  else if(S.day>=5&&!currentObjective(S))$('day-stats').append(el('p','stamp-report','🐬 Tomorrow you can collect sea stamps! Tap Stamp book under the shopping list to choose your first one.'));
  renderMoneyStory(s);
  // Payday: every helper gets their coins.
  for(const ps of s.payslips||[]){const w=workerById(S,ps.id);const m=w&&people.get(w.walker);if(m)say(m,'💰 Payday!');}
  for(const [k,v] of checkoutRows(s)){const row=document.createElement('div');row.className='receipt-line';const a=document.createElement('span');a.textContent=k;const b=document.createElement('strong');b.textContent=v;row.append(a,b);$('day-stats').append(row);}
  persist();renderShop();$('next-day').textContent='Open Day '+S.day+' ▶';
  $('day-panel').classList.remove('summary');
  $('report-actions').hidden=true;
  $('day-panel').hidden=false;
  $('day-panel').querySelector('article').scrollTop=0;
  chime([523,659,784,659,1047],'triangle',.16);confetti(80);refresh();
}
// Closing the report must leave the store closed. Only Open Day starts the clock.
function toggleReport(){
  const panel=$('day-panel'), compact=panel.classList.toggle('summary');
  $('report-actions').hidden=!compact;
  panel.querySelector('article').scrollTop=0;
  (compact?$('report-reopen'):$('day-title')).focus({preventScroll:true});
}
$('report-reopen').onclick=toggleReport;
// The day's money story: three big rows for kids, the full report for grown-ups.
function renderMoneyStory(s){
  const box=$('day-stats'),moneyIn=s.earn+s.tips+(s.guide??0),moneyOut=s.supplies+s.wages+s.building+s.upgrades,left=moneyIn-moneyOut;
  const story=document.createElement('div');story.className='money-story';
  for(const [icon,label,v,cls] of [['🪙','Money in',moneyIn,'in'],['🧾','Money out',moneyOut,'out'],[left>=0?'😊':'🌱','Left over',left,left>=0?'good':'low']]){
    const row=document.createElement('div');row.className='money-row '+cls;const a=document.createElement('span');a.textContent=icon+' '+label;const b=document.createElement('strong');b.textContent=(v&&(cls==='out'||(cls==='low'&&left<0))?'−':'')+money(Math.abs(v));row.append(a,b);story.append(row);}
  // Shoppers' reviews, the rating change and the one or two most useful tips.
  if(s.reviews){const rc=document.createElement('p');rc.className='rep-change';rc.textContent='Shop rating: '+'🐚'.repeat(s.shellsBefore)+(s.shellsAfter!==s.shellsBefore?' → '+'🐚'.repeat(s.shellsAfter):'')+(s.shellsAfter>s.shellsBefore?' Up!':s.shellsAfter<s.shellsBefore?' Down a little':'');box.append(rc);
    const rv=document.createElement('div');rv.className='reviews';for(const r of s.reviews){const d=document.createElement('div');d.className='review';const st=document.createElement('small');st.textContent='★'.repeat(r.stars)+'☆'.repeat(5-r.stars);d.append(st,document.createTextNode('“'+r.text+'”'));rv.append(d);}box.append(rv);
    for(const a of s.advice||[]){const d=document.createElement('p');d.className='advice';d.textContent='💡 '+a;box.append(d);}}
  const msg=document.createElement('p');msg.className='money-msg';
  // One number for kids: "Left over" above. Profit (which also counts what the groceries cost) lives
  // in Grown-up details, so the card never shows two different "how much did we make" numbers.
  if(left<=0&&s.operating>0){
    const spent=s.building+s.upgrades>0?'growing the shop':s.supplies>0?'buying stock':'paying the team';
    msg.textContent='Sales made a profit! You also spent money '+spent+'.';
  }else msg.textContent=left>0?'Great work! 🎉':"Let's try to sell more tomorrow.";
  if(s.wagesDue>0)msg.textContent+=' There wasn\'t enough to pay everyone: '+money(s.wagesDue)+' is waiting for the next payday.';
  for(const p of s.payday||[])msg.textContent+=' 💰 Payday for '+p.name+': '+money(p.amount)+'!';
  if(s.owedLater>0)msg.textContent+=' The team has earned '+money(s.owedLater)+' that will be paid on their paydays.';
  story.append(msg);
  // How the team feels (issue #31): warnings with what to do, and anyone who decided to leave.
  for(const n of s.staffNotes||[]){
    if(n.kind==='dayOff'&&s.autoDayOff?.id===n.id)continue;
    const d=el('p','advice team-note',WARNINGS[n.kind].icon+' '+n.name+': “'+WARNINGS[n.kind].say+'” '+WARNINGS[n.kind].fix);story.append(d);
  }
  for(const q of s.quits||[])story.append(el('p','advice team-note quit','👋 '+q.name+' decided to leave: they worked too many tiring days without breaks or a day off. Their pay is all settled. Next time, give helpers a break each day and a day off every week, and they will stay happy.'));
  if(s.autoDayOff)story.append(el('p','advice team-note','🏖️ '+s.autoDayOff.name+' has tomorrow off to rest.'));
  const det=document.createElement('details');det.className='money-details';const sum=document.createElement('summary');sum.textContent='Grown-up details';det.append(sum);
  const rows=[['Money at the start of the day',s.startCash,'start'],['Sales','+'+money(s.earn),'Money customers paid'],['Cost of the things we sold',(s.cogs?'−':'')+money(s.cogs),'What those things cost us from Harbor Wholesale'],['Gross profit',s.gross,'Sales minus what the things cost'],['Tips','+'+money(s.tips),'Thank-yous from happy customers'],...(s.guide?[['Gifts from your guide','+'+money(s.guide),'Rewards for learning something new']]:[]),['Wages',(s.todayWages?'−':'')+money(s.todayWages),'Paid to helpers for their time today'+(s.wages!==s.todayWages?' ('+money(s.wages)+' paid now)':'')],['Operating profit',s.operating,'What the shop really earned today'],['Stock bought',(s.supplies?'−':'')+money(s.supplies),"Cash spent on boxes. Not a cost yet: it's still on the shelves"],['Building and upgrades',(s.building+s.upgrades?'−':'')+money(s.building+s.upgrades),'Things the shop keeps'],['Money at the end of the day',s.endCash,'end']];
  rows.push(['Profit today',s.operating,'Sales and tips, minus what the things cost and today\'s wages']);
  for(const [k,v,why] of rows){const row=document.createElement('div');row.className='receipt-line';const a=document.createElement('span');a.textContent=k;const b=document.createElement('strong');b.textContent=typeof v==='number'?money(v):v;row.append(a,b);row.title=why;det.append(row);
    if(why&&!['start','end'].includes(why)){const n=document.createElement('small');n.className='money-why';n.textContent=why;det.append(n);}}
  const chk=document.createElement('p');chk.className='money-check';chk.textContent=s.reconciles?'✓ Start + money in − money out = end. It all adds up!':'⚠️ Something does not add up. Please tell a grown-up.';det.append(chk);
  box.append(story,det);
}
function renderShop(){
  const list=$('shop-list');list.replaceChildren();
  for(const u of UPGRADES){
    // The Book corner only shows up once the shop has grown (a little surprise for later).
    if(u.needsRoom&&S.layout.plots.length<2&&!owned.has(u.id))continue;
    const has=owned.has(u.id),row=document.createElement('div');row.className='shop-item'+(has?' owned':'');
    const icon=document.createElement('span');icon.className='shop-icon';icon.textContent=u.emoji;
    const text=document.createElement('div');const t=document.createElement('strong');t.textContent=u.name;const d=document.createElement('small');d.textContent=u.desc;text.append(t,d);
    const b=document.createElement('button');b.type='button';
    if(has){b.textContent='Owned ✓';b.disabled=true;}
    else{b.textContent='Buy '+money(u.cost);b.disabled=S.cash<u.cost;b.onclick=()=>buy(u);}
    row.append(icon,text,b);list.append(row);
  }
  $('shop-cash').textContent=money(S.cash);
}
function buy(u){if(run('buyUpgrade',u.id).ok){persist();renderShop();}}
function startDay(){
  if(!run('startDay').ok)return;
  $('day-panel').hidden=true;simClock.paused=false;
  for(const m of people.values())disposeCustomer(m);people.clear();cam.position.set(1,EYE,-5.8);cam.rotation.set(0,0,0);refresh();
  toast('Day '+S.day+': serve '+dayGoal(S)+' customers!',2200);if(!touchMode.matches)canvas.focus({preventScroll:true});
}
$('next-day').onclick=startDay;
return {endDay,toggleReport};
}
