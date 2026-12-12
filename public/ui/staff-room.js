// The staff room (issue #8) and job interviews (issue #30, Mia's idea).
import { staffLimit, QUESTIONS, REQUIRED_QUESTIONS, STRENGTHS, PAY, answerOf, nextPayday, money, ROLES, TRAITS, wagesSoFar, dailyWage, currentObjective } from '../sim/index.js';
import { el } from './dom.js';

export function createStaffRoom(deps){
const {$,S,simClock,people,run,pellySays,refresh,toast,clearInput,clampTarget,updateCutaway,select}=deps;
function renderStaffPanel(){
  const roster=$('staff-roster'),cands=$('staff-candidates');roster.replaceChildren();cands.replaceChildren();
  const working=S.staff.filter(w=>w.status!=='leaving');
  const hiring=currentObjective(S)?.id==='hire';
  {const old=$('staff-panel').querySelector('.panel-guide');old?.remove();if(hiring){const g=pellySays(interviewing?'Ask your questions, pick 📦 Stock clerk, then tap Hire.':'Tap Interview to meet someone. We need a 📦 stock clerk!');if(g)$('staff-roster').before(g);}}
  $('staff-count').textContent=working.length+' of '+staffLimit(S)+' · wages so far today '+money(wagesSoFar(S));
  for(const w of working){
    const row=document.createElement('div');row.className='shop-item';
    const icon=document.createElement('span');icon.className='shop-icon';icon.textContent=ROLES[w.role].emoji;
    const text=document.createElement('div');const t=document.createElement('strong');t.textContent=w.name;const d=document.createElement('small');d.textContent=ROLES[w.role].name+' · '+TRAITS[w.trait].name+(w.station==='register'?' · on the register':'')+(w.pay?' · paid '+PAY[w.pay].name.toLowerCase()+': '+money(w.owed??0)+' earned so far, payday on Day '+nextPayday(w,S.day):'');text.append(t,d);
    const b=document.createElement('button');b.type='button';b.textContent='Find';b.setAttribute('aria-label','Find '+w.name);b.onclick=()=>{closeStaff();select({kind:'staff',id:w.id});const m=people.get(w.walker);if(m){deps.mgr.target.x=m.x;deps.mgr.target.z=m.z;clampTarget();updateCutaway();}};
    row.append(icon,text,b);roster.append(row);
  }
  if(interviewing&&S.candidates.some(c=>c.id===interviewing)){renderInterview(cands,S.candidates.find(c=>c.id===interviewing),working);return;}
  interviewing=null;
  if(!S.candidates.length){const p=document.createElement('p');p.className='staff-empty';p.textContent='Nobody else is looking for work today. Check again tomorrow!';cands.append(p);}
  for(const c of S.candidates){
    const row=document.createElement('div');row.className='shop-item';
    const icon=el('span','shop-icon interview-face',faceOf(c));
    const text=document.createElement('div');text.append(el('strong',null,c.name),el('small',null,(S.interviews[c.id]?.length?'You started an interview.':'Looking for a job. Interview them to find out more!')));
    const b=document.createElement('button');b.type='button';b.textContent='💬 Interview';b.setAttribute('aria-label','Interview '+c.name);if(hiring&&!cands.querySelector('.guide-glow'))b.classList.add('guide-glow');b.onclick=()=>{interviewing=c.id;interviewRole=null;renderStaffPanel();};
    row.append(icon,text,b);cands.append(row);
  }
}
// ---- Job interviews (issue #30, Mia's idea) ----
// Ask what they are best at and how they want to be paid, then choose their job and hire them.
let interviewing=null,interviewRole=null;
const faceOf=c=>['🧑','👩','👨','🧒','👵','👴'][(c.look>>>0)%6];
function renderInterview(box,c,working){
  const asked=S.interviews[c.id]??[],card=el('div','interview');card.setAttribute('aria-label','Interview with '+c.name);
  const head=el('div','interview-head');head.append(el('span','interview-face big',faceOf(c)),el('strong',null,'Interview with '+c.name));card.append(head);
  const talk=el('div','interview-talk');talk.setAttribute('aria-live','polite');
  for(const q of Object.keys(QUESTIONS)){
    if(!asked.includes(q))continue;
    talk.append(el('p','you-ask','You: '+QUESTIONS[q]),el('p','they-say',c.name+': '+answerOf(c,q)));
  }
  card.append(talk);
  const qs=el('div','interview-questions');
  for(const q of Object.keys(QUESTIONS)){
    if(asked.includes(q))continue;
    const b=document.createElement('button');b.type='button';b.textContent=QUESTIONS[q]+(REQUIRED_QUESTIONS.includes(q)?'':' (if you like)');b.onclick=()=>{run('askCandidate',c.id,q);renderStaffPanel();};qs.append(b);
  }
  if(qs.children.length)card.append(qs);
  if(REQUIRED_QUESTIONS.every(q=>asked.includes(q))){
    // While Pelly asks for a stock clerk, the clerk job starts picked (playtest: Cashier was picked and the big Hire button hired the wrong job).
    const st=STRENGTHS[c.trait],suggested=st?.role??c.role;interviewRole=interviewRole??(currentObjective(S)?.id==='hire'?'clerk':suggested);
    const sumBox=el('div','interview-summary');
    sumBox.append(el('p',null,'⭐ Best at: '+(st?.short??TRAITS[c.trait].name)+'. '+(st?.why??'')));
    sumBox.append(el('p',null,'💡 We suggest: '+ROLES[suggested].name+'. You choose!'));
    const roles=el('div','interview-roles');roles.setAttribute('role','group');roles.setAttribute('aria-label','Choose a job for '+c.name);
    for(const r of Object.keys(ROLES)){const b=document.createElement('button');b.type='button';b.textContent=ROLES[r].emoji+' '+ROLES[r].name+(r===suggested?' ⭐':'');b.setAttribute('aria-pressed',String(interviewRole===r));b.onclick=()=>{interviewRole=r;renderStaffPanel();};if(r==='clerk'&&currentObjective(S)?.id==='hire'&&interviewRole!=='clerk')b.classList.add('guide-glow');roles.append(b);}
    sumBox.append(roles);
    const day=dailyWage(interviewRole),every=PAY[c.pay].days,first=nextPayday({pay:c.pay,hiredDay:S.day},S.day);
    sumBox.append(el('p',null,'💰 Wages: about '+money(day)+' a day, paid '+PAY[c.pay].name.toLowerCase()+' (about '+money(day*every)+' each payday). First payday: Day '+first+'.'));
    card.append(sumBox);
    const go=el('div','interview-go'),hire=document.createElement('button');hire.type='button';hire.className='primary';hire.textContent='✓ Hire '+c.name+' as '+ROLES[interviewRole].name.toLowerCase();
    hire.disabled=working.length>=staffLimit(S);if(currentObjective(S)?.id==='hire'&&interviewRole==='clerk')hire.classList.add('guide-glow');
    hire.onclick=()=>{hire.disabled=true;const r=run('hire',c.id,{role:interviewRole});if(!r.ok){toast(r.reason);hire.disabled=false;return;}interviewing=null;interviewRole=null;toast('Welcome to the team, '+c.name+'!');renderStaffPanel();};
    go.append(hire);card.append(go);
  }
  const back=document.createElement('button');back.type='button';back.textContent='Not today';back.className='interview-back';back.setAttribute('aria-label','Not today: back to job seekers');back.onclick=()=>{interviewing=null;interviewRole=null;renderStaffPanel();};
  card.append(back);box.append(card);
}
function openStaff(){clearInput();renderStaffPanel();$('staff-panel').hidden=false;simClock.paused=true;}
function closeStaff(){$('staff-panel').hidden=true;if($('day-panel').hidden)simClock.paused=false;refresh();}
$('staff-btn').onclick=openStaff;$('staff-close').onclick=closeStaff;
return {closeStaff};
}
