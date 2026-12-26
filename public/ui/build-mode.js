// Build mode (issue #12): the grid, the ghost preview, the build panel, and placing, moving and selling.
import { checkoutsOf, baseShelvesLeft, MAX_EXTRA_CHECKOUTS, snapToGrid, cellSizeOf, BUILD_GRID, money, commands as Cmd, stockOf, shelfPorts, sizeOf, FIXTURE_KINDS, BUILDABLE, RESERVED, PLOT_IDS, onFloor, floorBounds } from '../sim/index.js';

export function createBuildMode(deps){
const {$,canvas,scene,material,mesh,box,cylinder,node,texMaterial,products,fixtureModel,S,simClock,persist,run,tone,refresh,toast,isUnlocked,modalOpen,clearInput,select,cardButton,floorPoint}=deps;
// Time stops while building. Pick something from the catalog, tap the floor to see where it goes
// (green fits, red says why not), turn it, then Place. Tap something already built to move, turn or sell it.
let building=false,tool=null,buildSel=null,sellConfirm=null,buildProduct=null;
// Snap so the footprint's edges sit on grid lines (sim/layout.js snapToGrid).
const snapTool=(x,z)=>{const p=snapToGrid(tool.kind,tool.rot,x,z);tool.x=p.x;tool.z=p.z;};
// The floor grid and the no-build areas, drawn once and shown only while building.
// Drawn for the floor the shop owns right now (it grows with expansion plots).
let gridOverlay=null;
function showGridOverlay(on){
  if(gridOverlay){gridOverlay.material.diffuseTexture?.dispose();gridOverlay.material.dispose();gridOverlay.dispose();gridOverlay=null;}
  if(!on)return;
  const b=floorBounds(S.layout),wM=b.maxX-b.minX,dM=b.maxZ-b.minZ,PX=48,W=Math.round(wM*PX),H=Math.round(dM*PX);
  const tm=texMaterial('build grid',W,H,(ctx)=>{
    ctx.clearRect(0,0,W,H);const px=x=>(x-b.minX)*PX,pz=z=>(b.maxZ-z)*PX;
    ctx.fillStyle='rgba(22,61,70,.55)';for(let x=b.minX;x<b.maxX;x+=.5)for(let z=b.minZ;z<b.maxZ;z+=.5)if(!onFloor(x+.25,z+.25,0,S.layout))ctx.fillRect(px(x),pz(z+.5),PX/2,PX/2);
    ctx.fillStyle='rgba(233,107,93,.35)';for(const r of RESERVED)ctx.fillRect(px(r.minX),pz(r.maxZ),(r.maxX-r.minX)*PX,(r.maxZ-r.minZ)*PX);
    const line=(v,draw)=>{const whole=Math.abs(v-Math.round(v))<1e-6;ctx.strokeStyle=whole?'rgba(22,61,70,.42)':'rgba(22,61,70,.2)';ctx.lineWidth=whole?2:1;ctx.beginPath();draw();ctx.stroke();};
    for(let x=Math.ceil(b.minX/BUILD_GRID)*BUILD_GRID;x<=b.maxX+1e-6;x+=BUILD_GRID)line(x,()=>{ctx.moveTo(px(x),0);ctx.lineTo(px(x),H);});
    for(let z=Math.ceil(b.minZ/BUILD_GRID)*BUILD_GRID;z<=b.maxZ+1e-6;z+=BUILD_GRID)line(z,()=>{ctx.moveTo(0,pz(z));ctx.lineTo(W,pz(z));});
  },true);
  tm.texture.hasAlpha=true;tm.material.useAlphaFromDiffuseTexture=true;tm.material.alpha=.99;
  gridOverlay=mesh('build grid','CreateGround',{width:wM,height:dM},(b.minX+b.maxX)/2,.035,(b.minZ+b.maxZ)/2,tm.material);gridOverlay.isPickable=false;
}
const ghostMat={ok:material('ghost ok','#58C98C',{alpha:.45,emissive:'#2E8F5C'}),bad:material('ghost bad','#E96B5D',{alpha:.5,emissive:'#A33A2C'})};
const ghost=box('build ghost',0,.5,0,1,1,1,ghostMat.ok);ghost.isPickable=false;ghost.setEnabled(false);
const ghostRoot=node('curated build ghost');
let ghostKind=null;
const footMat={ok:material('footprint ok','#2FA36B',{alpha:.55,emissive:'#1F7A4E'}),bad:material('footprint bad','#D9534F',{alpha:.55,emissive:'#A33A2C'})};
const footprint=mesh('build footprint','CreateGround',{width:1,height:1},0,.045,0,footMat.ok);footprint.isPickable=false;footprint.setEnabled(false);
const ghostPorts=[0,1].map(()=>{const d=cylinder('ghost port',0,.06,0,.5,.5,.04,material('port marker','#F9D05D',{alpha:.8,emissive:'#B98C28'}));d.isPickable=false;d.setEnabled(false);return d;});
function candidate(){return tool&&tool.x!=null?{kind:tool.kind,x:tool.x,z:tool.z,rot:tool.rot,...(FIXTURE_KINDS[tool.kind].needsProduct?{product:tool.product}:{})}:null;}
function showGhost(){
  const c=candidate();
  if(!c||(FIXTURE_KINDS[c.kind].needsProduct&&c.product==null)){ghost.setEnabled(false);ghostRoot.setEnabled(false);footprint.setEnabled(false);ghostPorts.forEach(d=>d.setEnabled(false));return null;}
  const chk=Cmd.checkPlacement(S,c,tool.id??null),{w,d}=sizeOf(c),h=c.kind==='shelf'?2:.9;
  const mat=chk.ok?ghostMat.ok:ghostMat.bad;
  if(ghostKind!==c.kind){
    for(const m of ghostRoot.getChildren())m.dispose();
    fixtureModel(c.kind,ghostRoot);
    ghostKind=c.kind;
  }
  const parts=ghostRoot.getChildMeshes().filter(m=>m.getTotalVertices()>0);
  const curated=parts.length>0;
  ghostRoot.setEnabled(curated);ghostRoot.position.set(c.x,0,c.z);
  ghostRoot.rotation.y=c.rot===90?-Math.PI/2:0;
  for(const m of parts)m.material=mat;
  ghost.setEnabled(!curated);ghost.position.set(c.x,h/2,c.z);ghost.scaling.set(w,h,d);ghost.material=mat;
  // The grid squares it will take, flat on the floor: green if it fits, red if not.
  const cs=cellSizeOf(c);footprint.setEnabled(true);footprint.position.set(c.x,.045,c.z);footprint.scaling.set(cs.w,1,cs.d);footprint.material=chk.ok?footMat.ok:footMat.bad;
  const ports=c.kind==='shelf'?shelfPorts({fixtures:[{...c,id:'g'}]}):[];
  ghostPorts.forEach((p,i)=>{p.setEnabled(!!ports[i]);if(ports[i])p.position.set(ports[i].x,.06,ports[i].z);});
  return chk;
}
// Keep all five fixtures on screen. Groceries scroll by touch, keyboard or a page at a time.
const prods=$('build-products'),prev=$('build-prev'),next=$('build-next');
function updateArrows(){
  prev.disabled=prods.scrollLeft<=1;
  next.disabled=prods.scrollLeft+prods.clientWidth>=prods.scrollWidth-1;
}
function revealProduct(){
  if(document.body.hasAttribute('data-placing')){
    prods.querySelector('[aria-pressed=true]')?.scrollIntoView({inline:'center',block:'nearest'});
    updateArrows();
  }
}
prev.onclick=()=>{prods.scrollLeft-=prods.clientWidth;updateArrows();};
next.onclick=()=>{prods.scrollLeft+=prods.clientWidth;updateArrows();};
prods.addEventListener('scroll',updateArrows);
new ResizeObserver(revealProduct).observe(prods);
// Redrawing the preview on each tile should not reset the player's scroll or focus.
let lastTool,lastProduct,lastRevision;
function renderChoices(placing){
  if(tool&&tool===lastTool&&tool.product===lastProduct&&S.layout.rev===lastRevision)return;
  lastTool=tool;lastProduct=tool?.product;lastRevision=S.layout.rev;
  const cat=$('build-catalog');cat.replaceChildren();
  for(const k of BUILDABLE){
    const kind=FIXTURE_KINDS[k],b=document.createElement('button');b.type='button';b.className='build-card';
    const i=document.createElement('b');i.textContent=kind.emoji;const n=document.createElement('span');const c=document.createElement('small');c.textContent=money(kind.cost);
    n.textContent=placing?({plant:'Plant',shells:'Shells'}[k]??kind.name):kind.name;
    b.append(i,n,c);b.setAttribute('aria-pressed',String(tool?.mode==='new'&&tool.kind===k));b.setAttribute('aria-label','Build a '+kind.name.toLowerCase()+', '+money(kind.cost));
    b.onclick=()=>{buildSel=null;sellConfirm=null;tool={mode:'new',kind:k,rot:0,x:null,z:null,product:kind.needsProduct?buildProduct:undefined};showGhost();renderBuild();};
    // The first room fits three more shelves than a new shop opens with; then the Shelf card locks
    // until a new room is bought. Checkouts still need a new room.
    const shelvesLeft=baseShelvesLeft(S.layout);
    if(k==='shelf'&&Number.isFinite(shelvesLeft)&&shelvesLeft>0)c.textContent=money(kind.cost)+' · '+shelvesLeft+' left';
    if(k==='checkout'&&S.layout.plots.length>=2&&checkoutsOf(S.layout).length>=MAX_EXTRA_CHECKOUTS){c.textContent='All built';b.classList.add('locked');b.onclick=()=>{tool=null;showGhost();renderBuild();setBuildStatus('Your shop has room for '+MAX_EXTRA_CHECKOUTS+' extra checkouts.');};}
    if((k==='shelf'&&shelvesLeft===0)||(k==='checkout'&&S.layout.plots.length<2)){
      c.textContent='🔒 Buy a room first';b.classList.add('locked');b.setAttribute('aria-label',kind.name+', locked: buy a new room first');
      b.onclick=()=>{tool=null;showGhost();renderBuild();setBuildStatus(k==='shelf'?'Your shop is full! Buy a new room, then you can add more shelves.':'Grow your shop first! Buy a new room, then you can add another checkout.');};
    }
    b.title=b.getAttribute('aria-label');cat.append(b);
  }
  // Shelves sell one product: choose it here.
  const picker=$('build-picker');picker.hidden=!(tool?.mode==='new'&&FIXTURE_KINDS[tool.kind].needsProduct);
  prods.replaceChildren();
  // Grouped by department, so a fruit stand, a bakery or a deli is easy to plan.
  const DEPTS=['Produce','Bakery','Chilled','Drinks','Pantry','Freezer','Clothing','Beach','Seafood','Books'],deptRank=d=>{const r=DEPTS.indexOf(d);return r<0?99:r;};
  if(!picker.hidden)for(const i of products.map((p,i)=>i).filter(isUnlocked).sort((a,b)=>deptRank(products[a].dept)-deptRank(products[b].dept)||a-b)){
    const b=document.createElement('button');b.type='button';b.textContent=products[i].emoji+' '+products[i].name;b.title=products[i].dept;b.setAttribute('aria-pressed',String(tool.product===i));
    b.onclick=()=>{
      const keyboard=b.matches(':focus-visible');
      tool.product=i;buildProduct=i;showGhost();renderBuild();
      if(keyboard)prods.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    };prods.append(b);
  }
  if(!picker.hidden)revealProduct();
}
function renderBuild(){
  if(!building)return;
  $('build-balance').textContent=money(S.cash);
  $('build-undo').disabled=!S.building?.undo.length;
  // Page through the groceries from the first tap, before a product is chosen.
  const placing=!!tool;
  $('build-bar').classList.toggle('editing',!!buildSel&&!tool);
  document.body.toggleAttribute('data-placing',placing);
  renderChoices(placing);
  const fixtureSelect=$('build-fixture');
  fixtureSelect.hidden=!!tool;
  fixtureSelect.replaceChildren(new Option('Choose a fixture',''));
  for(const f of S.layout.fixtures)if(!FIXTURE_KINDS[f.kind].fixed){
    fixtureSelect.add(new Option(deps.fixtureLabel(f),f.id));
  }
  fixtureSelect.value=buildSel??'';
  const st=$('build-status'),acts=$('build-actions');acts.replaceChildren();st.className='';
  const btn=(label,fn,{primary=false,enabled=true,cls=''}={})=>{const b=cardButton(label,fn,enabled,primary);if(cls)b.classList.add(cls);acts.append(b);return b;};
  $('build-tip').textContent='';
  if(tool){
    const kind=FIXTURE_KINDS[tool.kind],chk=showGhost();
    if(kind.needsProduct&&tool.product==null)st.textContent='What will this shelf sell? Choose a grocery above.';
    else if(tool.x==null)st.textContent=(tool.mode==='move'?'Tap where the ':'Tap the floor where the ')+kind.name.toLowerCase()+' should go.'+keyHint(' You can use the arrow keys.');
    else if(chk.ok){st.textContent='✓ Fits here'+(chk.cost?' · '+money(chk.cost):' · moving is free');st.className='good';}
    else{st.textContent='✕ '+chk.reason;st.className='bad';}
    $('build-tip').textContent=tool.x==null||(kind.needsProduct&&tool.product==null)?'':chk?.ok?(tool.locked?'Tap the same spot again'+keyHint(', or press Enter,')+' to '+(tool.mode==='move'?'move it here.':'place it.'):'Tap to choose this spot.'):'';
    btn('⟳ Turn'+keyHint(' (R)'),turnTool);
    btn((tool.mode==='move'?'✓ Move here':'✓ Place')+keyHint(' (Enter)'),placeTool,{primary:true,enabled:!!chk?.ok});
    btn('✕ Cancel',()=>{tool=null;showGhost();renderBuild();});
  }else if(buildSel){
    const f=S.layout.fixtures.find(x=>x.id===buildSel);
    if(!f){buildSel=null;renderBuild();return;}
    const kind=FIXTURE_KINDS[f.kind],st2=f.kind==='shelf'?stockOf(S,f.id):null,refund=Cmd.refundFor(S,f);
    st.textContent=kind.emoji+' '+(f.kind==='shelf'?kind.name:deps.fixtureLabel(f))+(f.kind==='shelf'?' · '+deps.fixtureLabel(f)+' · '+st2.onShelf+' on it':'')+(f.day===S.day?' · built today':'');
    btn('✥ Move',()=>{sellConfirm=null;tool={mode:'move',id:f.id,kind:f.kind,product:f.product,rot:f.rot,x:f.x,z:f.z};buildSel=null;showGhost();renderBuild();},{primary:true});
    btn('⟳ Turn',()=>{sellConfirm=null;const r=run('moveFixture',f.id,{rot:f.rot===90?0:90});if(!r.ok){toast(r.reason);tone(false);setBuildStatus(r.reason);}});
    btn(sellConfirm===f.id?'Tap again: sell for '+money(refund):'Sell · '+money(refund)+' back',()=>{if(sellConfirm!==f.id){sellConfirm=f.id;renderBuild();return;}sellConfirm=null;const r=run('sellFixture',f.id);if(r.ok)buildSel=null;renderBuild();if(!r.ok){setBuildStatus(r.reason);tone(false);}},{cls:sellConfirm===f.id?'confirm':'bye'});
    btn('Back',()=>{buildSel=null;sellConfirm=null;renderBuild();$('build-fixture').focus({preventScroll:true});});
  }else st.textContent='Tap a fixture to move it.'+(PLOT_IDS.some(id=>!S.layout.plots.includes(id))?' For more space, tap Done and choose a For sale plot.':'');
}
// Keyboard hints only where there is a keyboard and mouse.
const keyHint=s=>matchMedia('(pointer: fine)').matches?s:'';
function turnTool(){tool.rot=tool.rot===90?0:90;if(tool.x!=null)snapTool(tool.x,tool.z);showGhost();renderBuild();}
function setBuildStatus(text){const st=$('build-status');st.textContent='✕ '+text;st.className='bad';}
function placeTool(){
  const c=candidate();if(!c)return;
  const r=tool.mode==='move'?run('moveFixture',tool.id,{x:c.x,z:c.z,rot:c.rot}):run('placeFixture',c.kind,c);
  if(!r.ok){setBuildStatus(r.reason);tone(false);return;}
  tool=null;showGhost();renderBuild();
}
function buildTapAt(clientX,clientY){
  if(tool){
    const p=floorPoint(clientX,clientY);if(!p)return;
    canvas.focus({preventScroll:true});
    const was={x:tool.x,z:tool.z};snapTool(p.x,p.z);
    // Tapping the same spot again places it (when it fits); otherwise the spot stays put
    // until the next tap, so reaching for the Place button can't drag it somewhere else.
    if(tool.locked&&was.x===tool.x&&was.z===tool.z&&showGhost()?.ok){placeTool();return;}
    tool.locked=true;renderBuild();return;
  }
  const r=canvas.getBoundingClientRect();
  const hit=scene.pick(clientX-r.left,clientY-r.top,m=>!!m.metadata?.pick?.fixture&&m.isEnabled(),false,deps.mgr);
  const id=hit?.hit?hit.pickedMesh.metadata.pick.fixture:null,f=id&&S.layout.fixtures.find(x=>x.id===id);
  buildSel=f&&!FIXTURE_KINDS[f.kind].fixed?f.id:null;sellConfirm=null;
  if(f&&FIXTURE_KINDS[f.kind].fixed)setBuildStatus('The '+FIXTURE_KINDS[f.kind].name.toLowerCase()+" can't be moved yet.");else renderBuild();
}
function buildHover(clientX,clientY){
  if(!tool||tool.locked)return;const p=floorPoint(clientX,clientY);if(!p)return;
  const was={x:tool.x,z:tool.z};snapTool(p.x,p.z);if(tool.x===was.x&&tool.z===was.z)return;renderBuild();
}
function enterBuild(){
  if(building||deps.mode!=='manager'||modalOpen())return;
  const r=run('beginBuild');if(!r.ok){toast(r.reason);tone(false);return;}
  building=true;tool=null;buildSel=null;sellConfirm=null;select(null);clearInput();simClock.paused=true;
  document.body.dataset.build='1';$('build-bar').hidden=false;$('build-chip').hidden=false;showGridOverlay(true);renderBuild();
}
function exitBuild(){
  if(!building)return;
  run('endBuild');building=false;tool=null;buildSel=null;showGhost();
  delete document.body.dataset.build;document.body.removeAttribute('data-placing');footprint.setEnabled(false);$('build-bar').hidden=true;$('build-chip').hidden=true;showGridOverlay(false);
  if($('day-panel').hidden&&$('staff-panel').hidden&&$('order-panel').hidden)simClock.paused=false;
  persist();refresh();$('build-btn').focus({preventScroll:true});
}
$('build-btn').onclick=enterBuild;$('build-done').onclick=exitBuild;$('build-undo').onclick=()=>{const r=run('undoBuild');if(!r.ok)toast(r.reason);};
return {snapTool,showGhost,renderBuild,turnTool,setBuildStatus,placeTool,buildTapAt,buildHover,exitBuild,get building(){return building;},set building(v){building=v;},get tool(){return tool;},set tool(v){tool=v;},get buildSel(){return buildSel;},set buildSel(v){buildSel=v;},get sellConfirm(){return sellConfirm;},set sellConfirm(v){sellConfirm=v;}};
}
