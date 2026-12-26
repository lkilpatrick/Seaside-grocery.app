import { objectiveText, checkoutsOf, laneSpots, laneCashier, WALK_SPEED, BUILD_GRID, PRODUCTS, money, SHELVES, FREEZER, DOOR, gridFor, cellCenter, COLS, ROWS, shelfSlots, freezerSlots, createState, pickStarter, dayGoal, orderComplete, basketProducts, focusShopper, shopperById, takenSlots, isHelpable, ROLES, TRAITS, STAFF_LIMIT, workerById, registerWorker, countOf, slotById, progressOf, commands as Cmd, createClock, advanceClock, loadProgress, saveProgress, resetProgress, walkSpeedOf, POSSESS_BOOST, priceOf, priceRange, reactionTo, REACTION, PRICE_STEP, wageRate, wageOf, PAY, nextPayday, itemPrice, currentObjective, toolShown, shellsFor, modifiers, REP_WEIGHTS, decorCount, STAFF_DOOR, STORE_SPOT, STORE_REACH, ALERT_AT, fixtures, fixtureById, fixtureForProduct, stockOf, shelfPorts, slotsOfFixture, fixtureRect, sizeOf, FIXTURE_KINDS, FLOOR, PLOTS, PLOT_IDS, WORLD, onFloor, DECOR, decorShown, wallSegments, SUPPLIER, DELIVERY_TIME, openOrders, moodOf, energyOf, onBreak, WARNINGS, BREAK_TIME } from './sim/index.js';
import { setupSettings, readSettings } from './settings.js';
import { createAssets } from './render/assets.js';
import { setupLook } from './render/look.js';
import { createKit } from './render/kit.js';
import { buildShell } from './render/shell.js';
import { PAINT, cloud, paintSky, paintSea } from './render/scenery.js';
import { buildOutside } from './render/outside.js';
import { createDecor } from './render/decor.js';
import { createPeople } from './render/people.js';
import { movePerson } from './render/motion.js';
import { createSky } from './render/sky.js';
import { createQuality } from './render/quality.js';
import { cheaperShaders, createGroundLight } from './render/fast.js';
import { shouldShow, showWhatsNew } from './whats-new.js';
import { createBuildMode } from './ui/build-mode.js';
import { createOrders } from './ui/orders.js';
import { createStaffRoom } from './ui/staff-room.js';
import { createDayEnd } from './ui/day-end.js';
import { el } from './ui/dom.js';
import { drawPelly, smile, createGuideEditor } from './ui/pelly.js';
import { refreshStamp, stampChoices } from './ui/stamps.js';
import { track, trackSim } from './analytics.js';
(async () => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game');
function fail(message) { $('loading').hidden = true; $('error').hidden = false; $('error').textContent = message; }
if (!window.BABYLON) { fail('The 3D engine could not load. Check your internet connection and refresh.'); return; }
const B = BABYLON, V = B.Vector3, C = B.Color3;
let engine;
// The anime look draws its own lines, so smooth edges on the canvas itself would only cost time.
const wantsClassic=()=>new URLSearchParams(location.search).get('look')==='classic'||readSettings({getItem:key=>{try{return localStorage.getItem(key);}catch{return null;}}}).classic;
try { engine = new B.Engine(canvas, wantsClassic(), { preserveDrawingBuffer:false, stencil:true, adaptToDeviceRatio:false }); }
catch (e) { fail('This browser could not start 3D graphics. Try a newer browser or another device.'); return; }
const shaders = cheaperShaders(B);
const scene = new B.Scene(engine);
scene.clearColor = new B.Color4(.66,.87,.95,1);
scene.ambientColor = new C(.55,.58,.60);
// The drawn look (issue #53) must be set up before any material is made (see render/look.js).
const drawnLook=setupLook(B,scene,()=>[cam,mgr]);
const cam = new B.UniversalCamera('player',new V(1,1.65,-5.8),scene);
cam.rotation.set(0,0,0); cam.minZ=.04; cam.maxZ=70; cam.fov=1.12; cam.inertia=0; cam.inputs.clear();
scene.activeCamera=cam;
// Layer 0x10000000 is only seen from inside the shop (the ceiling, lights and mobile hide in manager view).
const WALK_ONLY=0x10000000;cam.layerMask=0x1FFFFFFF;
const BUBBLE_LAYER=0x20000000;
const sky = new B.HemisphericLight('soft skylight',new V(0,1,0),scene);
// Warm light (art pass): a peachy sun, and light bouncing up warm off the sandy floor.
sky.intensity=.84; sky.diffuse=new C(1,.98,.94); sky.groundColor=new C(.66,.60,.52);
const sun = new B.DirectionalLight('warm morning',new V(-.65,-1,.45),scene);
sun.intensity=.52; sun.diffuse=new C(1,.90,.74);
// Gentle filmic grading: brighter whites, richer colors and a soft vignette.
const ip=scene.imageProcessingConfiguration;
ip.toneMappingEnabled=true;ip.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
ip.exposure=1.18;ip.contrast=1.12;ip.vignetteEnabled=true;ip.vignetteWeight=1.6;ip.vignetteColor=new B.Color4(.06,.18,.22,0);
const EYE=1.62;
const kit=createKit(B,scene);
kit.groundLight=createGroundLight(B,scene,{sun,sky,drawn:drawnLook.isOn});
const {material,materials,M,mesh,box,wallBox,sphere,cylinder,node,obstacle,shadow,texMaterial,artMaterial,fitText,panel,sign,plant}=kit;
const {rnd,drawTiles,floor,wallpaper,PAPERS,seaPaper,creamPaper,view}=buildShell({B,...kit});
const backCornerPlant=plant(-7,6.5);plant(7,6.5);plant(-7,-6.6);
box('entry mat',0,.02,-6.7,3.3,.04,1.0,M.deep);sign('entry sign','WELCOME','FRESH FOOD & FRIENDLY FACES',0,2.58,-7.35,4.4,.75,Math.PI);
const products=PRODUCTS;
// Mia Kingtide art (Luke's own books): Book 1's cover on storybooks, the series logo on T-shirts.
const KINGTIDE={book:artMaterial('kingtide book','/art/kingtide/book1-cover.webp'),tee:artMaterial('kingtide tee','/art/kingtide/tee-print.webp')};
// Modelled products replace the drawn shapes when they load (see docs/assets.md).
let assets={has:()=>false,instantiate:()=>null,stats:()=>({off:true}),manifest:{products:{}}};
function productModel(p,parent,scale=1){
  const o=node(p.name+' model',0,0,0,parent);o.scaling.setAll(scale);
  const asset=assets.manifest.products?.[p.type];
  if(asset&&assets.has(asset)&&assets.instantiate(asset,o,p.name))return o;
  switch(p.type){
    case 'apple': sphere('apple',0,.18,0,.32,.33,.32,M.red,o);cylinder('stem',0,.36,0,.025,.035,.08,M.edge,o,8);{const leaf=sphere('apple leaf',.055,.39,0,.14,.035,.07,M.green,o);leaf.rotation.z=.35;}break;
    case 'bread': box('paper band',0,.11,0,.35,.14,.31,M.breadLight,o);sphere('loaf',0,.16,0,.36,.28,.33,M.bread,o);for(let i=-1;i<=1;i++){const slit=box('loaf score',i*.08,.29,0,.035,.02,.14,M.breadLight,o);slit.rotation.y=.35;}break;
    case 'milk': box('carton',0,.19,0,.26,.38,.25,M.white,o);box('blue label',0,.15,-.128,.235,.17,.012,M.blue,o);box('blue label back',0,.15,.128,.235,.17,.012,M.blue,o);{const roof=box('folded carton',0,.39,0,.27,.10,.25,M.blue,o);roof.rotation.z=.10;}cylinder('cap',.06,.455,0,.10,.10,.045,M.white,o,12);break;
    case 'banana': for(let i=-1;i<=1;i++){const a=sphere('banana fruit',i*.085,.14,0,.12,.25,.29,M.yellow,o);a.rotation.x=-.65;a.rotation.z=i*.24;const b=sphere('banana tip',i*.085,.24,.1,.08,.17,.13,M.yellow,o);b.rotation.x=.2;}box('banana stems',0,.34,.08,.17,.07,.07,M.edge,o);break;
    case 'peas': cylinder('tin',0,.16,0,.27,.27,.32,M.green,o);cylinder('tin lid',0,.326,0,.28,.28,.025,M.metal,o);cylinder('label band',0,.18,0,.275,.275,.11,M.white,o);for(let i=-1;i<=1;i++)sphere('pea print',i*.065,.18,-.136,.047,.047,.018,M.green,o);break;
    case 'shirt': box('folded tee',0,.065,0,.37,.13,.31,M.teal,o);box('fold',0,.135,0,.34,.035,.25,M.blue,o);box('tee collar',0,.157,-.045,.12,.018,.09,M.deep,o);
      // The print on the tee is the Mia Kingtide wave logo (an Easter egg; the shop just calls it a T-shirt).
      {const pr=panel('tee print',0,.155,.035,.3,.11,KINGTIDE.tee,0,o);pr.rotation.x=Math.PI/2;}break;
    // Books lie face up, like a display table, so the cover shows from above and from the aisle.
    case 'book': box('book pages',0,.03,0,.27,.06,.42,M.white,o);box('book spine',-.135,.03,0,.012,.062,.42,M.navy,o);{const c=panel('book cover',0,.062,0,.27,.42,KINGTIDE.book,0,o);c.rotation.x=Math.PI/2;}break;
    case 'sunscreen': cylinder('bottle',0,.17,0,.17,.2,.34,M.coral,o);cylinder('bottle cap',0,.37,0,.09,.11,.07,M.white,o);box('sun label',0,.18,-.095,.15,.13,.01,M.yellow,o);break;
    case 'fish': box('ice tray',0,.035,0,.44,.07,.3,M.white,o);sphere('fish body',0,.13,0,.4,.14,.16,M.blue,o);{const t=sphere('fish tail',.22,.13,0,.1,.13,.04,M.blue,o);t.rotation.z=.4;}sphere('fish eye',-.15,.16,-.07,.035,.035,.02,M.dark,o);break;
    default: if(!['apple','bread','milk','banana','peas','shirt','book','sunscreen','fish','icecream'].includes(p.type)){
      // New products before their model loads (or with ?assets=off): a little box in the product's colour.
      box('product box',0,.11,0,.26,.22,.22,material('product '+p.type,p.theme),o);box('product label',0,.12,-.112,.2,.1,.01,M.white,o);}
      break;
    case 'icecream': {const cone=cylinder('cone',0,.13,0,.17,.02,.26,M.bread,o,10);cone.rotation.x=0;sphere('scoop',0,.29,0,.19,.17,.19,M.pink,o);sphere('scoop top',0,.38,0,.14,.13,.14,M.mint,o);sphere('cherry',0,.46,0,.05,.05,.05,M.red,o);}break;
  }
  return o;
}
const items=[],stockMeshes=new Map();
const batchStock=engine.getCaps().instancedArrays;
let stockDirty=false;
// Slot roots still provide the positions and visibility used for picking.
function addSlotModel(slot){
  const p=products[slot.product],root=node(p.name,slot.x,slot.y,slot.z);
  root.rotation.y=slot.axis==='x'?(slot.side===1?-Math.PI/2:Math.PI/2):(slot.side===1?Math.PI:0);
  // Hand-stocked look: each slot gets its own small turn and nudge (the same every visit).
  {let h=2166136261;for(const ch of String(slot.id))h=Math.imul(h^ch.charCodeAt(0),16777619);const a=((h>>>0)%1000)/1000,b=((h>>>10)%1000)/1000;root.rotation.y+=(a-.5)*.42;root.position.x+=(b-.5)*.05;root.position.z+=(a-b)*.04;}
  if(!batchStock)productModel(p,root);
  items.push({mesh:root,p,slot});stockDirty=true;
}
function syncStockMeshes(){
  if(!batchStock||!stockDirty)return;
  stockDirty=false;
  const matrices=new Map();
  for(const {mesh,p} of items){
    if(!mesh.isEnabled())continue;
    if(!matrices.has(p.id))matrices.set(p.id,[]);
    matrices.get(p.id).push(mesh.computeWorldMatrix(true));
  }
  for(const p of products){
    const slots=matrices.get(p.id);
    let batch=stockMeshes.get(p.id);
    if(!slots?.length){batch?.setEnabled(false);continue;}
    if(!batch){
      const model=productModel(p,null);
      const parts=model.getChildMeshes().filter(m=>m.getTotalVertices()>0);
      for(const part of parts)part.computeWorldMatrix(true);
      const asset=parts[0].metadata?.asset;
      batch=B.Mesh.MergeMeshes(parts,true,true,undefined,false,true);
      // Merging a loaded model (stored mirrored) turns its faces round but keeps the old direction mark.
      if(asset)batch.sideOrientation=B.Material.CounterClockWiseSideOrientation;
      batch.metadata=asset?{asset}:null;
      model.dispose(false,false);
      batch.name=p.name+' shelf stock';batch.isPickable=false;
      stockMeshes.set(p.id,batch);
    }
    const buffer=new Float32Array(slots.length*16);
    slots.forEach((matrix,i)=>matrix.copyToArray(buffer,i*16));
    batch.thinInstanceSetBuffer('matrix',buffer,16,true);
    batch.setEnabled(true);
  }
}
function fixtureModel(kind,parent){
  const id=assets.manifest.fixtures?.[kind];
  return id&&assets.instantiate(id,parent,'shop '+kind);
}
// Front doors: customers come in from the boardwalk through sliding glass doors.
const outside=texMaterial('boardwalk',512,512,(ctx,W,H)=>{
  const horizon=H*.5;paintSky(ctx,W,horizon);cloud(ctx,W*.3,horizon-6,70);cloud(ctx,W*.86,horizon-40,44);
  paintSea(ctx,W,horizon,H*.64,rnd);
  ctx.fillStyle=PAINT.foam;ctx.fillRect(0,H*.635,W,6);ctx.fillStyle=PAINT.sand;ctx.fillRect(0,H*.645,W,H);
  // The boardwalk runs away towards the water.
  ctx.fillStyle='#DDA263';ctx.beginPath();ctx.moveTo(W*.08,H);ctx.lineTo(W*.4,H*.66);ctx.lineTo(W*.6,H*.66);ctx.lineTo(W*.92,H);ctx.fill();
  ctx.fillStyle='#A8683C';for(let k=0;k<9;k++){const t=(k/9)**1.8,y=H*(.67+t*.33),w=W*(.1+t*.32);ctx.fillRect(W/2-w,y,w*2,2+t*4);}
  // A beach umbrella.
  ctx.fillStyle='#FFFDF6';ctx.fillRect(84,H*.5,7,H*.25);
  for(let k=0;k<4;k++){ctx.fillStyle=k%2?'#FFFDF6':'#FF7F6B';ctx.beginPath();ctx.moveTo(87,H*.4);ctx.lineTo(17+k*35,H*.53);ctx.lineTo(52+k*35,H*.53);ctx.fill();}
},true);
panel('door opening',0,1.1,-7.39,2.2,2.2,outside.material,Math.PI);
// Daylight follows the clock (morning to a golden sunset), including the painted views.
const daylight=createSky({B,scene,sun,sky,views:[view.material,outside.material]});
const palms=buildOutside({B,scene,rnd,...kit});
box('door frame top',0,2.26,-7.36,2.5,.14,.16,M.wood);
for(const s of [-1,1])box('door frame side',s*1.18,1.1,-7.36,.14,2.2,.16,M.wood);
const doors=[-1,1].map(s=>{const d=box('sliding door',s*.55,1.1,-7.3,1.08,2.16,.04,M.glass);d.material=material('door glass','#CBEFF0',{alpha:.32});box('door handle',-s*.42,0,-.03,.04,.5,.04,M.metal,d);return {mesh:d,side:s,open:0};});
// Register and belt, with a readable, live monitor and staged groceries.
// Counters were sized for the old big-headed characters; the new people are life-sized, so every
// checkout is drawn at 78% height (DROP is how far the counter top comes down) and cashiers show above it.
const COUNTER_K=.78,DROP=.24;
const checkout={x:5.4,z:-3.9};shadow(checkout.x,checkout.z,2.7,1.65);obstacle(checkout.x,checkout.z,2.5,1.30);
function buildRegister(){
  const pos=node('checkout model',checkout.x,0,checkout.z);
  if(fixtureModel('register',pos)){
    pos.scaling.y=COUNTER_K;
    const basket=node('checkout basket',6.44,1.10-DROP,-3.5);
    basket.scaling.setAll(.6);
    if(!fixtureModel('basket',basket))basket.dispose();
    return;
  }
  pos.dispose();
  box('register body',5.4,.52,-3.9,2.5,1.04,1.30,M.deep);
  box('wood counter lip',5.4,1.06,-3.9,2.60,.12,1.4,M.wood);
  box('conveyor',5.05,1.14,-3.9,1.70,.07,1.02,M.dark);
  for(let i=0;i<9;i++)box('belt seam',4.31+i*.18,1.18,-3.9,.017,.012,1.0,M.metal);
  box('scanner',5.94,1.13,-3.9,.35,.10,.53,M.metal);
  box('scanner glass',5.94,1.19,-3.9,.24,.015,.37,M.dark);
  box('cash register base',6.22,1.20,-4.27,.56,.20,.40,M.white);
}
// The monitor sits on a taller pole so it clears the lowered till's own little screen (playtest: it poked through).
box('monitor stand',6.22,1.25,-4.27,.14,.62,.14,M.dark);
box('monitor bezel',6.22,1.82,-4.27,.76,.52,.13,M.dark);
const screen=texMaterial('checkout monitor',512,320,()=>{},true);
panel('monitor face',6.22,1.82,-4.195,.67,.42,screen.material,Math.PI);
sign('checkout marker','CHECKOUT','PAY HERE',5.4,2.57-DROP,-3.9,2.6,.72,Math.PI);
sign('checkout reverse','CHECKOUT','PAY HERE',5.4,2.57-DROP,-3.98,2.6,.72);
const marker=mesh('checkout mat','CreateGround',{width:2.8,height:.7},5.4,.021,-2.66,M.teal);
const beltRoot=node('groceries on belt');
function monitor(line1,line2){const c=screen.texture.getContext();c.fillStyle='#143d46';c.fillRect(0,0,512,320);c.fillStyle='#9ce0cc';c.font='bold 40px sans-serif';c.fillText('SEASIDE POS',24,65);c.fillStyle='#fff7d5';fitText(c,line1,24,155,464,60,45,26,{lines:1});fitText(c,line2,24,235,464,44,32,20,{lines:1,font:'{px}px sans-serif'});screen.texture.update();}
// Seaside touches: life rings, animated waves in every window and a whale mobile.
const lifeRing=material('life ring','#FFF6EC');
for(const z of [-1.6,2.9]){
  const ring=mesh('life ring','CreateTorus',{diameter:.62,thickness:.15,tessellation:18},-7.86,2.35,z,lifeRing);ring.rotation.z=Math.PI/2;
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;box('life ring band',-7.84,2.35+Math.sin(a)*.31,z+Math.cos(a)*.31,.17,.13,.13,M.red).rotation.x=-a;}
}
// The storeroom (issue #10): a Staff only door on the left wall. Boxes come from behind it.
box('staff door frame',STAFF_DOOR.x+.03,1.08,STAFF_DOOR.z,.1,2.2,1.28,M.wood);
box('staff door',STAFF_DOOR.x+.07,1.03,STAFF_DOOR.z,.06,2.06,1.08,M.deep);
box('staff door',STAFF_DOOR.x+.11,1.0,STAFF_DOOR.z-.38,.05,.1,.16,M.metal);
sign('staff only sign','STAFF ONLY','STOREROOM',STAFF_DOOR.x+.12,2.4,STAFF_DOOR.z,1.05,.27,-Math.PI/2,'#9b4b3e');
const waveTex=new B.DynamicTexture('rolling waves',{width:512,height:128},scene,false);
{const c=waveTex.getContext();c.clearRect(0,0,512,128);c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=4;c.lineCap='round';
 for(let r=0;r<4;r++){c.beginPath();for(let x=0;x<=512;x+=8){const y=18+r*30+Math.sin((x/512)*Math.PI*6+r*1.7)*6;x?c.lineTo(x,y):c.moveTo(x,y);}c.globalAlpha=.9-r*.18;c.stroke();}
 waveTex.update();waveTex.hasAlpha=true;waveTex.wrapU=B.Texture.WRAP_ADDRESSMODE;}
const waveMat=new B.StandardMaterial('waves mat',scene);waveMat.diffuseTexture=waveTex;waveMat.useAlphaFromDiffuseTexture=true;waveMat.emissiveColor=C.White();waveMat.disableLighting=true;waveMat.backFaceCulling=false;
for(const x of [-5.7,5.7])panel('window waves',x,1.62,7.262,2.88,.6,waveMat);
for(const z of [-3.8,1.1,5.9])panel('side window waves',7.742,1.66,z,2.15,.5,waveMat,Math.PI/2);
const whale=node('whale mobile',0,3.05,1.8);
{const w=node('whale body',0,0,0,whale),blue=material('whale blue','#4F7FA0'),belly=material('whale belly','#E8F1F2');
 cylinder('mobile string',0,.33,0,.012,.012,.62,M.dark,whale,6);
 sphere('whale',0,0,0,1.5,.52,.6,blue,w);sphere('whale belly',.08,-.1,0,1.25,.36,.5,belly,w);
 for(const s of [-1,1]){const f=sphere('whale flipper',.25,-.16,s*.34,.55,.06,.2,blue,w);f.rotation.y=s*.6;f.rotation.x=s*.35;
   sphere('whale eye',.55,.02,s*.24,.06,.06,.04,M.dark,w);
   const flu=sphere('whale fluke',-.98,.12,s*.2,.34,.05,.3,blue,w);flu.rotation.y=-s*.5;}
 const tail=cylinder('whale tail',-.72,.04,0,.16,.3,.5,blue,w,10);tail.rotation.z=Math.PI/2;
 const spout=material('spout','#DDF5FF',{alpha:.7});for(let i=0;i<3;i++)sphere('whale spout',.38+(i-1)*.08,.36+i*.04,0,.09,.16,.09,spout,w);}
// Batch static furniture by material to reduce draw calls on phones and tablets.
// Walls are batched per side, so the manager view can hide the side facing the camera.
const CEILING_PARTS=new Set(['ceiling','ceiling beam','diffuse ceiling light']);
const WALL_PARTS=new Set(['back wall','front wall','left wall','right wall','wall skirting','wood dado','window frame','window sea view','window mullion','window sill','side window frame','side sea view','side window sill','window waves','side window waves','main brand','entry sign','door opening','door frame top','door frame side','sliding door','life ring','life ring band','staff door','staff door frame','staff only sign']);
const wallGroups={front:[],back:[],left:[],right:[]};
const BASE_WALL={front:-7.5,back:7.5,left:-8,right:8};
function wallSide(m){const p=m.position;return p.z>7?'back':p.z< -7?'front':p.x>7.5?'right':p.x< -7.5?'left':null;}
function groupOf(m){if(CEILING_PARTS.has(m.name))return 'ceiling';if(WALL_PARTS.has(m.name)){const side=wallSide(m);if(side)return 'wall-'+side;}return '';}
function tagGroup(m,g){m.metadata={...(m.metadata||{}),group:g};if(g==='ceiling')m.layerMask=WALK_ONLY;if(g.startsWith('wall-'))wallGroups[g.slice(5)].push(m);}
for(const m of whale.getChildMeshes())m.layerMask=WALK_ONLY;
const batches=new Map();
for(const m of [...scene.meshes]){
  const g=groupOf(m);
  if(m.parent||!m.material||m.material.alpha<1||m===floor||m===marker){if(g)tagGroup(m,g);continue;}
  const key=m.material.uniqueId+'|'+g;
  const entry=batches.get(key)||{g,list:[]};entry.list.push(m);batches.set(key,entry);
}
for(const {g,list} of batches.values()){
  if(list.length<3){for(const m of list){m.freezeWorldMatrix();if(g)tagGroup(m,g);}continue;}
  const combined=B.Mesh.MergeMeshes(list,true,true,undefined,false,false);
  if(combined){combined.isPickable=false;combined.freezeWorldMatrix();if(g)tagGroup(combined,g);}
}
// ---- Expanding the shop (issue #13) ----
// The original walls are kept per side so a side can be removed when a plot next to it is bought.
const baseWalls={};for(const side in wallGroups)baseWalls[side]=[...wallGroups[side]];
let plotParts=[];
function plotSign(plot,id){
  const tm=texMaterial('for sale '+id,512,512,(ctx,W,H)=>{
    ctx.clearRect(0,0,W,H);ctx.strokeStyle='#f9d05d';ctx.lineWidth=12;ctx.setLineDash([36,24]);ctx.strokeRect(10,10,W-20,H-20);
    ctx.fillStyle='rgba(20,108,120,.62)';ctx.fillRect(16,16,W-32,H-32);ctx.textAlign='center';ctx.fillStyle='#fff9e9';
    ctx.font='bold 96px sans-serif';ctx.fillText(plot.emoji,W/2,150);ctx.font='bold 50px sans-serif';ctx.fillText('FOR SALE',W/2,250);
    fitText(ctx,plot.name,W/2,320,W-60,50,40,24,{lines:1});ctx.fillStyle='#f9d05d';ctx.font='bold 40px sans-serif';ctx.fillText(money(plot.cost),W/2,385);
  },true);
  tm.texture.hasAlpha=true;tm.material.useAlphaFromDiffuseTexture=true;return tm;
}
function syncPlots(){
  for(const m of plotParts)m.dispose(false,!m.metadata?.shared);plotParts=[];
  for(const side in wallGroups)wallGroups[side]=wallGroups[side].filter(m=>!m.isDisposed());
  const owned=S.layout.plots;
  // Open up the original walls that now lead into a bought plot.
  const segs=wallSegments(S.layout);
  for(const side of ['right','back','left','front'])if(!segs.some(w=>w.plot==='base'&&w.side===side)){for(const m of baseWalls[side])if(!m.isDisposed())m.dispose();baseWalls[side]=[];wallGroups[side]=wallGroups[side].filter(m=>!m.isDisposed());}
  for(const id of PLOT_IDS){
    const plot=PLOTS[id],r=plot.rect,w=r.maxX-r.minX,d=r.maxZ-r.minZ,cx=(r.minX+r.maxX)/2,cz=(r.minZ+r.maxZ)/2;
    if(owned.includes(id)){
      const tm=texMaterial('floor '+id,512,512,drawTiles);tm.texture.uScale=w/4;tm.texture.vScale=d/4;tm.texture.uOffset=(((r.minX%1)+1)%1)/4;tm.texture.vOffset=(((r.minZ%1)+1)%1)/4;tm.texture.wrapU=tm.texture.wrapV=B.Texture.WRAP_ADDRESSMODE;
      const g=mesh('plot floor','CreateGround',{width:w,height:d},cx,0,cz,kit.groundLight.add(tm.material));g.isPickable=false;plotParts.push(g);
      const c=box('plot ceiling',cx,3.75,cz,w,.16,d,materials['ceiling']);c.layerMask=WALK_ONLY;c.metadata={shared:true};plotParts.push(c);
    }else{
      const tm=plotSign(plot,id),g=mesh('plot for sale','CreateGround',{width:w-.4,height:d-.4},cx,.02,cz,kit.groundLight.add(tm.material));g.isPickable=false;plotParts.push(g);
      const proxy=pickProxy('plot pick',cx,.3,cz,w,.6,d,{kind:'plot',plot:id});plotParts.push(proxy);
    }
  }
  // Outer walls of bought plots (with a window), grouped by side so the dollhouse cutaway still works.
  for(const sg of segs){
    if(sg.plot==='base')continue;
    const len=sg.to-sg.from,mid=(sg.from+sg.to)/2,alongX=sg.side==='front'||sg.side==='back';
    const at=sg.at,inset=sg.side==='right'||sg.side==='back'?-.13:.13;
    const parts=alongX?[wallBox('plot wall',mid,1.82,at,len,3.65,.18,paperFor('sea',len)),box('plot skirting',mid,.12,at+inset,len,.24,.12,M.deep),box('plot dado',mid,.93,at+inset,len,.12,.1,M.wood)]
      :[wallBox('plot wall',at,1.82,mid,.18,3.65,len,paperFor('cream',len)),box('plot skirting',at+inset,.12,mid,.12,.24,len,M.deep),box('plot dado',at+inset,.93,mid,.1,.12,len,M.wood)];
    const win=panel('plot sea view',alongX?mid:at+inset*.9,2.04,alongX?at+inset*.9:mid,2.15,1.3,view.material,alongX?(sg.side==='back'?0:Math.PI):(sg.side==='right'?Math.PI/2:-Math.PI/2));
    win.metadata={shared:true};parts.push(win);
    for(const m of parts){m.isPickable=false;m.metadata={...(m.metadata||{}),at,group:'wall-'+sg.side,shared:true};wallGroups[sg.side].push(m);plotParts.push(m);}
  }
  if(decorKit.ready)dressRooms(segs);
  updateCutaway();
}
// ---- Fixtures from the shop layout (issue #12) ----
// Shelves and decorations are drawn per fixture, so Build mode only rebuilds what changed.
// Each fixture's pieces are merged into one mesh to keep draw calls low on phones.
const built=new Map();
// Checkout 1 is the permanent register. Renumber the signs too if a lane is sold.
const laneNo=id=>checkoutsOf(S.layout).findIndex(f=>f.id===id)+2;
const sigOf=f=>[f.kind,f.x,f.z,f.rot,f.product,f.kind==='checkout'?laneNo(f.id):''].join('|');
function fixtureLabel(f){
  const name=f.product!=null?products[f.product].name:FIXTURE_KINDS[f.kind].name;
  const sameKind=x=>f.product!=null?x.product===f.product:x.kind===f.kind;
  const number=f.kind==='checkout'?laneNo(f.id):S.layout.fixtures.filter(sameKind).findIndex(x=>x.id===f.id)+1;
  return number>1?name+' '+number:name;
}
function drawShelf(f,root){
  const p=products[f.product];
  const curated=fixtureModel('shelf',root);
  if(!curated){
    box('shelf plinth',0,.12,0,1.8,.24,2.8,M.deep,root);
    box('shelf back',0,1.0,0,.15,1.84,2.75,M.wall,root);
    for(const end of [-1,1])box('shelf upright',0,1.0,end*1.35,1.78,1.88,.09,M.teal,root);
    for(const y of [.46,.94,1.42]){box('wood shelf',0,y,0,1.8,.10,2.8,M.wood,root);for(const side of [-1,1])box('shelf lip',side*.87,y+.03,0,.07,.10,2.75,M.edge,root);}
    box('shelf top',0,1.93,0,1.86,.12,2.86,M.teal,root);
  }
  const price=money(priceOf(S,f.product));
  const front=sign('label '+p.name+' A',p.name.toUpperCase(),price+' EACH',.12,2.24,0,2.68,.5,-Math.PI/2,p.theme,root).setSubtitle;
  const back=sign('label '+p.name+' B',p.name.toUpperCase(),price+' EACH',-.12,2.24,0,2.68,.5,Math.PI/2,p.theme,root).setSubtitle;
  const signBase=curated?1.68:1.99;
  box('sign post',0,(signBase+2.49)/2,0,.2,2.49-signBase,2.6,M.deep,root);
  const end=sign('end label '+p.name,p.name.toUpperCase(),price,0,1.2,-1.411,1.62,.53,0,p.theme,root).setSubtitle;
  return value=>{front(value+' EACH');back(value+' EACH');end(value);};
}
// An extra checkout: a counter with a till, the cashier's side at local +z (see laneSpots).
function drawCheckout(f,root){
  {const model=fixtureModel('register',root);if(model)model.root.scaling.y*=COUNTER_K;else{box('checkout counter',0,.37,0,2,.75,.8,M.teal,root);box('checkout top',0,.77,0,2.06,.06,.86,M.wood,root);box('till',.5,.94,.15,.45,.3,.35,M.deep,root);}}
  box('checkout belt',-.35,1.02-DROP,0,.9,.03,.5,M.deep,root);
  const n=laneNo(f.id);
  sign('checkout sign '+f.id,'CHECKOUT '+n,null,0,2.1-DROP,0,1.2,.32,0,'#216361',root);
}
function drawDecor(f,root){
  if(f.kind==='plant'){const p=plant(0,0);p.parent=root;}
  else if(f.kind==='bench'){box('bench seat',0,.45,0,1.4,.09,.5,M.wood,root);box('bench back',0,.75,.22,1.4,.4,.07,M.wood,root);for(const x of [-.6,.6])box('bench leg',x,.22,0,.08,.44,.44,M.deep,root);}
  else if(f.kind==='shells'){
    if(!fixtureModel('shells',root)){box('shell table',0,.4,0,.8,.8,.8,M.teal,root);box('shell top',0,.82,0,.86,.05,.86,M.wood,root);
    const cols=[M.cream,M.pink,M.coral,M.white];for(let i=0;i<5;i++){const a=i*1.26;const sh=sphere('seashell',Math.cos(a)*.22,.9,Math.sin(a)*.22,.18,.09,.14,cols[i%cols.length],root);sh.rotation.y=a;}
    sphere('conch',0,.95,0,.16,.14,.26,M.pink,root);}}
}
function buildFixture(f){
  const before=new Set(scene.materials);
  const root=node('fixture '+f.id,f.x,0,f.z);root.rotation.y=f.rot===90?-Math.PI/2:0;
  let updatePrice;
  if(f.kind==='shelf')updatePrice=drawShelf(f,root);else if(f.kind==='checkout')drawCheckout(f,root);else drawDecor(f,root);
  const {w,d}=sizeOf(f);
  const parts=[shadow(f.x,f.z,w+.15,d+.05)];
  root.computeWorldMatrix(true);
  const meshes=root.getChildMeshes(false).filter(m=>m.getTotalVertices()>0&&!m.metadata?.asset&&!m.metadata?.pick);
  for(const m of meshes)m.computeWorldMatrix(true);
  const merged=B.Mesh.MergeMeshes(meshes,true,true,undefined,false,true);
  if(merged){merged.isPickable=false;merged.name='fixture '+f.id;parts.push(merged);}
  parts.push(root);
  const pick=f.kind==='shelf'?{kind:'shelf',product:f.product,fixture:f.id}:{kind:f.kind==='checkout'?'checkout':'decor',fixture:f.id};
  const proxy=pickProxy(f.kind+' pick',f.x,f.kind==='shelf'?1:.5,f.z,w+.15,f.kind==='shelf'?2.1:1.1,d+.1,pick);
  parts.push(proxy);
  for(const slot of slotsOfFixture(f))addSlotModel(slot);
  const mats=scene.materials.filter(m=>!before.has(m));
  built.set(f.id,{sig:sigOf(f),parts,mats,updatePrice});
}
function disposeFixture(id){
  const b=built.get(id);if(!b)return;
  for(const m of b.parts)m.dispose();
  for(const m of b.mats)m.dispose(true,true);
  for(let i=items.length-1;i>=0;i--)if(items[i].slot.fixture===id){items[i].mesh.dispose();items.splice(i,1);stockDirty=true;}
  const t=stockTags.get(id);if(t){t.plane.dispose();t.mat.dispose();t.tex.dispose();stockTags.delete(id);}
  built.delete(id);
}
const decorKit=createDecor({B,scene,...kit,wallGroups,baseWalls,get plotParts(){return plotParts;},BASE_WALL,DECOR,decorShown,palms,fixtureRect,dayGoal,updateCutaway,syncPlots,seaPaper,creamPaper,PAPERS,wallpaper,lifeRing,get S(){return S;},get assets(){return assets;}});
const {syncDecor,loadDecor,dressRooms,paperFor,updateClock,dayHour}=decorKit;
function syncFixtures(){
  const want=new Map(S.layout.fixtures.filter(f=>!FIXTURE_KINDS[f.kind].fixed).map(f=>[f.id,f]));
  for(const id of [...built.keys()])if(!want.has(id)||built.get(id).sig!==sigOf(want.get(id)))disposeFixture(id);
  for(const f of want.values())if(!built.has(f.id))buildFixture(f);
  syncDecor();
}
const peopleKit=createPeople({B,scene,...kit,DOOR,BUBBLE_LAYER,pickProxy,isBlocked,get assets(){return assets;},get reduceMotion(){return reduceMotion;}});
const {SKINS,HAIRS,PANTS,makeCustomer,say,disposeCustomer,updateKid}=peopleKit;
const lookFor=o=>peopleKit.lookFor(o,assets.manifest.characters?.shoppers||[]);
// ---- Staff in the shop (issue #8) ----
function staffLook(worker){
  if(worker.starter)return {skin:M.skin,hair:M.hair,shirt:M.teal,pants:M.pants,hat:'captain',eyes:5};
  const n=worker.look>>>0,at=(list,shift)=>list[(n>>>shift)%list.length];
  return {skin:at(SKINS,0),hair:at(HAIRS,4),shirt:M.teal,pants:at(PANTS,12),hat:worker.role==='cashier'?'captain':'bucket',eyes:n%7};
}
function staffTag(worker){
  const sv=S.register.serving;
  if(worker.status==='leaving')return '👋 '+worker.name;
  if(sv?.worker===worker.id)return '🧾 '+worker.name+': serving';
  if(worker.status==='arriving')return '🚶 '+worker.name;
  if(onBreak(worker))return '☕ '+worker.name+': break';
  if(worker.carrying)return '📦 '+worker.name;
  return (worker.cheerUntil>S.time?'✨ ':worker.energy<35?'🪫 ':ROLES[worker.role].emoji+' ')+worker.name;
}
// Staff appear without an event (they are already at work when the day starts), so the view checks for them.
function syncStaffMeshes(){
  for(const worker of S.staff){
    let m=people.get(worker.walker);
    if(!m){
      m=makeCustomer(staffLook(worker),assets.manifest.characters?.[worker.role],worker.role);m.walkerId=worker.walker;m.staffId=worker.id;people.set(worker.walker,m);
      const w=S.walkers.find(x=>x.id===worker.walker);if(w){m.x=w.x;m.z=w.z;m.root.position.set(w.x,0,w.z);m.root.rotation.y=w.heading||0;}
    }
    m.workPose=worker.carrying?'carry':S.register.serving?.worker===worker.id?'serve':'idle';
    const tag=staffTag(worker);if(m.tag!==tag){m.tag=tag;say(m,tag);}
    if(!!worker.carrying!==!!m.box){if(m.box){m.box.dispose();m.box=null;}else m.box=cardboardBox(m.body,0,m.model?1.0:1.12,.36);}
    // Your own body is hidden while you are this worker (you see your hands and sneakers instead).
    const hide=mode==='walk'&&S.possessed===worker.id;if(m.root.isEnabled()===hide)m.root.setEnabled(!hide);
    // Tapping a cashier who stands at the register opens the register card (they are in front of it).
    const kind=worker.station==='register'?'register':'staff';
    if(m.pickKind!==kind){m.pickKind=kind;for(const pm of m.root.getChildMeshes())if(pm.metadata?.pick)pm.metadata={pick:{kind,staff:worker.id,id:worker.id}};}
  }
}
// Upgrades are built when bought, so a new shop starts simple and grows.
const decor={};
function buildBunting(){
  if(decor.bunting)return;const flags=[],bulbs=[],cols=[M.coral,M.gold,M.mint,M.blue,M.pink,material('lilac','#B79BDA')];
  const bulbMat=material('fairy light','#FFF3B0',{emissive:'#FFE27A'});
  for(const [i,z] of [-5.6,-2.2,1.8,5.6].entries()){
    for(let k=0;k<30;k++){const x=-7.4+k*.51,y=3.36-Math.sin((k/29)*Math.PI)*.38;
      const f=mesh('bunting flag','CreateDisc',{radius:.15,tessellation:3,sideOrientation:B.Mesh.DOUBLESIDE},x,y-.1,z,cols[(k+i)%cols.length]);f.rotation.z=-Math.PI/2;flags.push(f);
      const b=sphere('fairy bulb',x+.25,y+.02,z,.06,.08,.06,bulbMat);bulbs.push(b);}
  }
  // Bunting hangs from the ceiling, so like the ceiling it is only seen from inside the shop.
  for(const c of cols){const group=flags.filter(f=>f.material===c);const m=B.Mesh.MergeMeshes(group,true,true);if(m){m.isPickable=false;m.freezeWorldMatrix();m.layerMask=WALK_ONLY;}}
  const lights=B.Mesh.MergeMeshes(bulbs,true,true);if(lights){lights.freezeWorldMatrix();lights.layerMask=WALK_ONLY;}
  decor.bunting={bulbMat};
}
function buildAquarium(){
  if(decor.aquarium)return;const x=-7.35,z=-4.3;
  shadow(x,z,1.0,2.1);obstacle(x,z,.9,2.0);
  box('tank stand',x,.36,z,.86,.72,1.96,M.wood);box('tank base',x,.75,z,.92,.06,2.02,M.dark);
  box('tank sand',x,.82,z,.8,.08,1.9,material('sand','#E9D3A4'));
  box('tank water',x,1.17,z,.78,.66,1.88,material('water','#5FC3D8',{alpha:.32}));
  box('tank glass',x,1.19,z,.84,.76,1.96,material('tank glass','#E3FBFF',{alpha:.14}));
  box('tank lid',x,1.6,z,.9,.06,2.02,M.dark);
  for(let i=0;i<5;i++){const s=sphere('seaweed',x+(i%2?-.2:.18),1.0,z-.75+i*.38,.06,.4,.06,M.plant);s.rotation.z=(i%2?.2:-.2);}
  sphere('shell',x+.1,.88,z+.5,.16,.08,.12,M.pink);
  const fishCols=[material('clownfish','#FF8C42'),M.gold,material('fish blue','#3D8BFF'),M.coral];const fish=[];
  for(let i=0;i<5;i++){const f=node('fish',x,1.15,z);const m=fishCols[i%fishCols.length];sphere('fish body',0,0,0,.2,.12,.07,m,f);const t=sphere('fish tail',-.12,0,0,.08,.1,.02,m,f);t.rotation.z=.3;sphere('fish eye',.07,.025,.03,.025,.025,.02,M.dark,f);fish.push({node:f,phase:i*1.3,speed:.6+i*.12,h:.95+i*.09});}
  decor.aquarium={fish,x,z};
}
function buildFreezer(){
  if(decor.freezer)return;const x=0,z=6.55;
  shadow(x,z,2.55,1.0);obstacle(x,z,2.4,.9);
  const model=node('freezer model',x,0,z);
  if(!fixtureModel('freezer',model)){
    model.dispose();
    box('freezer body',x,.42,z,2.4,.84,.9,M.white);box('freezer trim',x,.84,z,2.46,.06,.96,M.pink);
    box('freezer inside',x,.81,z,2.2,.04,.72,material('frost','#D9F3F6'));
  }
  decor.freezerPrice=sign('freezer sign','ICE CREAM',money(priceOf(S,6))+' EACH',x,1.35,z+.38,2.2,.5,0,'#b0577d').setSubtitle;
  freezerSlots().forEach(addSlotModel);pickProxy('freezer pick',x,.6,z,2.5,1.2,1.1,{kind:'shelf',product:6,fixture:'freezer'});decor.freezer=true;
}
function buildBell(){if(decor.bell)return;const b=node('shop bell',0,2.12,-7.25);cylinder('bell',0,0,0,.05,.2,.18,M.gold,b,14);sphere('bell clapper',0,-.1,0,.05,.05,.05,M.edge,b);decor.bell=b;}
const avatarShoes=node('first person feet');
const feet=[-1,1].map(side=>{const root=node('foot',side*.14,0,0,avatarShoes);box('player trouser',0,.34,0,.18,.53,.20,M.pants,root);sphere('player sneaker',0,.105,.08,.23,.18,.36,M.shoe,root);return root;});
const arms=node('first person arms',0,0,0,cam);
const hand=node('right hand',.37,-.30,.54,arms);
box('player sleeve',.08,-.11,-.08,.19,.22,.29,M.teal,hand).rotation.x=-.35;
sphere('player hand',0,0,.09,.14,.12,.22,M.skin,hand);
const carried=node('held product',-.075,.07,.24,hand);
const reticle=mesh('item highlight','CreateTorus',{diameter:.43,thickness:.025,tessellation:18},0,0,0,material('target gold','#F9D05D',{emissive:'#B98C28'}));reticle.setEnabled(false);
const keys=new Set(),pressedPointers=new Map();
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion=motionPreference.matches, audioUnlocked=false;
let vx=0,vz=0,look=null,audio=null,successTimer=null;
const touchMode=matchMedia('(pointer: coarse)');
const stick=$('mobile-move'),stickBase=$('stick-base'),knob=$('stick-knob');
let joystick=null,joyX=0,joyY=0,lookSpeed=1,lastTouchAction=-Infinity;
const lookScales=[.65,1,1.45],lookNames=['slow','normal','fast'];
$('look-speed').onclick=()=>{lookSpeed=(lookSpeed+1)%lookScales.length;$('look-speed').textContent='Look: '+lookNames[lookSpeed];};
// ---- Game state lives in the simulation (public/sim). This file only shows it. ----
const params=new URLSearchParams(location.search);
const memoryStore=(()=>{const d={};return {getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);},removeItem:k=>{delete d[k];}};})();
const storage=(()=>{try{const s=window.localStorage;s.getItem('probe');return s;}catch(_){return memoryStore;}})();
const loaded=loadProgress(storage);
// An unreadable save is never overwritten without asking (see the save notice below).
let saveAllowed=loaded.source!=='corrupt';
const noStorage=storage===memoryStore;
// A new shop starts with three random products. ?starter=apples,bread,milk (or the same list saved
// under seaside-groceries-starter) picks them instead: the browser tests use it to start the same way.
const startSeed=params.get('seed')??Date.now();
const starterIds=(params.get('starter')||storage.getItem('seaside-groceries-starter')||'').split(',').map(id=>PRODUCTS.findIndex(p=>p.id===id.trim()));
const S=createState({seed:startSeed,progress:loaded.progress,starter:starterIds.length===3&&starterIds.every(i=>i>=0)?starterIds:pickStarter(typeof startSeed==='number'?startSeed:[...String(startSeed)].reduce((h,c)=>h*31+c.charCodeAt(0)>>>0,7))});
// A slow frame catches the game up by at most half a second, so nothing jumps on a phone.
// Automated tests run on slow software rendering, where that cap made game time fall behind
// real time (deliveries missed their test timeouts), so they catch up fully.
const CATCH_UP=navigator.webdriver?3:.5;
const simClock=createClock({step:.1,maxCatchUp:CATCH_UP});
let target=null,soundOn=true,grabTime=0,clock=0,feedbackUntil=0,forcedPayment=null;
// One 3D person per walking shopper, keyed by their walker id in the simulation.
const people=new Map();
const F=()=>focusShopper(S);
const head=()=>S.queue.length?shopperById(S,S.queue[0]):null;
const meshOf=sh=>sh?people.get(sh.walker):null;
// Undo only makes sense for items handed to someone who has not started paying.
const canUndo=()=>S.assisted.some(a=>{const sh=shopperById(S,a.shopper);return sh&&['waiting-help','entering','shopping','queued'].includes(sh.state)&&sh.basket.includes(a.slotId);});
const shopperOfMesh=m=>S.shoppers.find(x=>x.walker===m.walkerId);
const owned={has:id=>S.owned.includes(id)};
// Ask the browser to keep our saves (no prompt in Chrome or Safari; Firefox would ask, so skip it there).
let askedToKeep=false;
function keepSaves(){if(askedToKeep)return;askedToKeep=true;try{if(navigator.storage?.persist&&!/Firefox\//.test(navigator.userAgent))navigator.storage.persist().catch(()=>{});}catch(_){}}
function persist(){if(!saveAllowed)return;const r=saveProgress(storage,progressOf(S));if(r.ok)keepSaves();if(!r.ok&&r.reason==='storage')toast('Your browser would not let us save the shop on this device.',2600);}
// Runs a simulation command, then lets the view react to what happened.
function run(name,...args){const r=Cmd[name](S,...args);if(r.ok)for(const e of r.events)onEvent(e);return r;}
function applyUpgrades(){if(owned.has('bunting'))buildBunting();if(owned.has('aquarium'))buildAquarium();if(owned.has('freezer'))buildFreezer();if(owned.has('bell'))buildBell();}
function tone(ok=true){if(!soundOn||!audioUnlocked)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio ||=new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(ok?620:190,audio.currentTime);o.frequency.exponentialRampToValueAtTime(ok?900:130,audio.currentTime+.1);g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.14);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.16);}catch(_){}}
function chime(notes,type='triangle',len=.13){if(!soundOn||!audioUnlocked)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio ||=new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});
  notes.forEach((f,i)=>{const t=audio.currentTime+i*len*.85,o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.06,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+len*1.6);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+len*1.7);});}catch(_){}}
const validOrder=()=>!!head();
function updateOrder(){
  const list=$('order-list');list.replaceChildren();const order=F();
  if(!order){$('customer-name').textContent=S.dayDone?'Shop closed':'Next customer…';return;}
  $('customer-name').textContent=order.name+"'s order";
  const got=basketProducts(S,order);
  products.forEach((p,i)=>{const wanted=countOf(order.items,i);if(!wanted)return;const have=countOf(got,i);const el=document.createElement('span');el.className='order-chip'+(have>=wanted?' done':'');el.textContent=p.emoji+' '+p.name+' '+Math.min(have,wanted)+'/'+wanted;list.append(el);});
}
function moodFace(f){return f>.6?'😀':f>.3?'🙂':f>0?'😐':'😴';}
function updateMood(){
  const o=F(),f=o?Math.max(0,o.patience/o.maxPatience):1;
  $('mood').textContent=o?moodFace(f):'';
  $('patience-label').textContent=!o?'':f>.6?'Happy':f>.3?'Waiting':f>0?'Please hurry':'Tired';
  const bar=$('patience-bar');bar.style.transform='scaleX('+f.toFixed(3)+')';bar.className=f>.6?'':f>.3?'mid':'low';
  $('streak').hidden=S.today.streak<2;$('streak').textContent='🔥 '+S.today.streak+' in a row';
}
// Shelves show whatever is not in the basket. Called after anything that changes the basket.
function syncShelves(){
  const inBasket=new Set(S.shoppers.flatMap(x=>x.basket)),empty=new Set(S.stock.empty);
  for(const item of items){const on=!inBasket.has(item.slot.id)&&!empty.has(item.slot.id);if(item.mesh.isEnabled()!==on){item.mesh.setEnabled(on);stockDirty=true;}}
  syncStockMeshes();syncStockTags();syncHandBox();
}
// ---- Stock signs (issue #10): ⚠️ when a shelf is down to 3, "Out of stock" at 0, 📦 when a box is coming ----
const stockTags=new Map();
function fixturePos(f){const g=S.layout.fixtures.find(x=>x.id===f.id)??FREEZER;return {x:g.x,z:g.z,y:f.id==='freezer'?1.75:2.78};}
function stockTag(f){
  let t=stockTags.get(f.id);if(t)return t;
  const tex=new B.DynamicTexture('stock tag',{width:512,height:128},scene,false);tex.hasAlpha=true;tex.update();
  const mat=new B.StandardMaterial('stock tag mat',scene);mat.diffuseTexture=tex;mat.useAlphaFromDiffuseTexture=true;mat.emissiveColor=C.White();mat.disableLighting=true;
  const p=fixturePos(f),plane=mesh('stock tag','CreatePlane',{width:1.5,height:.375},p.x,p.y,p.z,mat);plane.billboardMode=B.Mesh.BILLBOARDMODE_ALL;plane.layerMask=BUBBLE_LAYER;plane.isPickable=false;plane.setEnabled(false);
  t={tex,mat,plane,text:null};stockTags.set(f.id,t);return t;
}
function syncStockTags(){
  for(const f of fixtures(S)){
    const st=stockOf(S,f.id),t=stockTag(f);
    const text=st.onShelf===0?(st.incoming?'📦 More coming!':'Out of stock'):st.onShelf<=ALERT_AT?(st.incoming?'📦 More coming!':'⚠️ Running low'):'';
    t.low=!!text&&!st.incoming;
    if(t.text===text)continue;t.text=text;
    if(!text){t.plane.setEnabled(false);continue;}
    const ctx=t.tex.getContext();ctx.clearRect(0,0,512,128);ctx.fillStyle=st.onShelf===0&&!st.incoming?'#e96b5d':st.incoming?'#fff9e9':'#f9d05d';ctx.strokeStyle='#163d46';ctx.lineWidth=7;
    ctx.beginPath();ctx.roundRect(6,6,500,116,30);ctx.fill();ctx.stroke();ctx.fillStyle=st.onShelf===0&&!st.incoming?'#fff9e9':'#163d46';ctx.textAlign='center';ctx.textBaseline='middle';fitText(ctx,text,256,66,460,100,56,28,{lines:1});t.tex.update();
    t.plane.setEnabled(true);
  }
}
// A cardboard box: carried by a clerk, or held by you when walking in.
const M_BOX=material('cardboard','#C99A5B');
function cardboardBox(parent,x,y,z,sc=1){const b=box('box',x,y,z,.46*sc,.32*sc,.36*sc,M_BOX,parent);box('box tape',0,.165*sc,0,.47*sc,.012,.08*sc,M.cream,b);b.isPickable=false;return b;}
let handBox=null;
function syncHandBox(){
  const want=mode==='walk'&&!!S.hands;
  if(want&&!handBox){handBox=cardboardBox(arms,0,-.36,.62,.9);}
  if(!want&&handBox){handBox.dispose();handBox=null;}
}
function dockCount(id,count,label){
  const button=$(id),badge=button.querySelector('.dock-count');
  if(badge.textContent===String(count))return;
  badge.textContent=String(count);badge.hidden=!count;
  button.setAttribute('aria-label',label);
}
function shellsHtml(n){const f=document.createDocumentFragment();for(let i=0;i<5;i++){const e=document.createElement('span');e.textContent='🐚';if(i>=n)e.className='dim';f.append(e);}return f;}
function refreshRating(){const n=shellsFor(S.reputation),b=$('rating-btn');if(b.dataset.n!==String(n)){b.dataset.n=String(n);b.replaceChildren(shellsHtml(n));b.setAttribute('aria-label','Shop rating: '+n+' of 5 shells. Tap to see why.');}}
$('rating-btn').onclick=()=>{if(mode==='manager'&&!buildMode.building)select({kind:'rating'});};
$('stamp-btn').onclick=()=>{if(mode==='manager'&&!buildMode.building)select({kind:'stamps'});};
// ---- The guide (issue #16) ----
// Buttons inside cards are found by their words, so the guide can point at them.
const CARD_TARGET={help:/^Pick 1/,serve:/^Serve customer/,auto:/^Auto serve: Off/,possess:/Take control/,restock:/Restock now/};
let guideGlow=null,guideLooked=false;
function refreshGuide(){
  const o=currentObjective(S),box=$('guide');
  for(const [id,tool] of [['staff-btn','staff'],['order-btn','order'],['build-btn','build']])$(id).hidden=!toolShown(S,tool);
  box.hidden=!o||modalOpen();
  if(o){
    const line=objectiveText(o,S);
    if($('guide-text').textContent!==line)$('guide-text').textContent=line;
    if($('guide-name').textContent!==S.guide.name)$('guide-name').textContent=S.guide.name;
    drawPelly($('guide-face'),S.guide);
  }
  // Point at the button the step needs (a bar button, or a button on the open card).
  let target=null;
  if(o){if(o.highlight&&o.highlight!=='canvas')target=document.querySelector(o.highlight);
    const re=CARD_TARGET[o.id];if(re)target=[...document.querySelectorAll('#sel-actions button')].find(b=>re.test(b.textContent))||target;
    if(o.id==='possess'&&!target&&selected?.kind==='register')target=[...document.querySelectorAll('#sel-actions button')].find(b=>/🧾/.test(b.textContent));}
  // Skip hidden targets (offsetParent is null for fixed-position buttons too, so check the box instead).
  if(target&&!target.getClientRects().length)target=null;
  if(guideGlow!==target){guideGlow?.classList.remove('guide-glow');target?.classList.add('guide-glow');guideGlow=target;}
  // While Pelly is talking in manager view the hint bar stays quiet (it repeated or contradicted her).
  $('hint').classList.toggle('quiet',!box.hidden&&mode==='manager');
  pointGuideArrow(o);
}
// A bouncing arrow over the thing Pelly means in the shop (the register, Pip, a shelf, a plot for sale),
// and a gentle camera glide if it is off screen (playtest: "Tap the register" with the register out of view).
const guideArrow=(()=>{const r=new B.TransformNode('guide arrow',scene);const m=new B.StandardMaterial('guide arrow',scene);m.diffuseColor=new C(.98,.78,.25);m.emissiveColor=new C(.55,.4,.08);
  const tip=B.MeshBuilder.CreateCylinder('guide arrow tip',{diameterTop:.62,diameterBottom:0,height:.55,tessellation:20},scene);tip.material=m;tip.parent=r;tip.position.y=.28;tip.isPickable=false;
  const stem=B.MeshBuilder.CreateCylinder('guide arrow stem',{diameter:.22,height:.5,tessellation:16},scene);stem.material=m;stem.parent=r;stem.position.y=.8;stem.isPickable=false;
  r.scaling.setAll(1.5);
  // A pulsing ring on the floor reads well from high up, where the arrow is seen end-on.
  const ring=B.MeshBuilder.CreateTorus('guide ring',{diameter:2.2,thickness:.09,tessellation:40},scene);ring.material=m;ring.isPickable=false;ring.setEnabled(false);r.metadata={ring};
  r.setEnabled(false);return r;})();
let guideArrowAt=null,guideFramed=new Set();
function guideWorldTarget(o){
  if(!o||mode!=='manager'||buildMode.building||modalOpen())return null;
  const helpable=S.shoppers.find(x=>isHelpable(x)&&x.todo.length);
  const shelfFor=p=>{const f=fixtureForProduct(S,p);return f?{x:f.x,z:f.z,h:2.2,r:3.4}:null;};
  switch(o.id){
    case 'shelf':case 'help':if(selected?.kind==='shelf')return null;return helpable?shelfFor(helpable.todo[0]):shelfFor(S.layout.fixtures.find(f=>f.kind==='shelf')?.product);
    case 'serve':return selected?.kind==='register'||!S.queue.length?null:{x:checkout.x,z:checkout.z,h:2.3,r:3.8};
    case 'possess':{if(selected?.kind==='register'||selected?.kind==='staff')return null;const w=S.staff.find(x=>x.role==='cashier'),m=w&&people.get(w.walker);return m?{x:m.x,z:m.z,h:2.6,r:1.6}:{x:checkout.x,z:checkout.z,h:2.3,r:3.8};}
    case 'restock':{if(selected?.kind==='shelf')return null;const f=S.layout.fixtures.find(f=>f.kind==='shelf'&&(()=>{const st=stockOf(S,f.id);return st&&st.onShelf<st.capacity&&st.storeroom>0;})());return f?{x:f.x,z:f.z,h:2.2,r:3.4}:null;}
    case 'expand':{if(selected?.kind==='plot')return null;const id=Object.keys(PLOTS).find(k=>!S.layout.plots.includes(k));if(!id)return null;const r=PLOTS[id].rect;return {x:(r.minX+r.maxX)/2,z:(r.minZ+r.maxZ)/2,h:1.2,r:3};}
  }
  return null;
}
function pointGuideArrow(o){
  const t=guideWorldTarget(o);guideArrow.setEnabled(!!t);guideArrow.metadata.ring.setEnabled(!!t);guideArrowAt=t;
  if(!t||guideFramed.has(o.id))return;
  // Off screen (or nearly)? Glide the camera so it is in view, once per step.
  const p=B.Vector3.Project(new B.Vector3(t.x,1,t.z),B.Matrix.Identity(),scene.getTransformMatrix(),mgr.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight()));
  const w=engine.getRenderWidth(),h=engine.getRenderHeight();
  guideFramed.add(o.id);
  if(p.x<w*.1||p.x>w*.9||p.y<h*.15||p.y>h*.75){const from=mgr.target.clone(),to=new B.Vector3((from.x+t.x)/2+(t.x-from.x)*.3,from.y,(from.z+t.z)/2+(t.z-from.z)*.3);let k=0;const step=()=>{k=Math.min(1,k+.06);const e=k*k*(3-2*k);mgr.target.copyFrom(B.Vector3.Lerp(from,to,e));if(k<1)requestAnimationFrame(step);};step();}
}
scene.onBeforeRenderObservable.add(()=>{if(!guideArrowAt)return;const b=reduceMotion?0:Math.sin(performance.now()/260)*.18;guideArrow.position.set(guideArrowAt.x,guideArrowAt.h+b,guideArrowAt.z);const ring=guideArrow.metadata.ring,k=reduceMotion?1:1+.12*Math.sin(performance.now()/260);ring.position.set(guideArrowAt.x,.06,guideArrowAt.z);const rs=k*(guideArrowAt.r??2.2)/2.2;ring.scaling.set(rs,1,rs);});
function guideSignal(name){const o=currentObjective(S);if(o&&((name==='looked'&&o.id==='look')||(name==='shelf'&&o.id==='shelf')))run('noteGuide',name);}
function cardGuide(){
  const o=currentObjective(S);if(!o)return null;
  const d=document.createElement('div'),face=document.createElement('span'),line=document.createElement('span');
  d.className='card-guide';face.className='guide-face';drawPelly(face,S.guide);
  line.textContent=S.guide.name+': '+objectiveText(o,S);d.append(face,line);
  return d;
}
// Pelly's line inside a full-screen panel (staff room, order, checkout): the floating guide hides
// behind panels, which is exactly when a child needs the next step (playtest).
function pellySays(text){const d=cardGuide();if(!d)return null;d.lastChild.textContent=S.guide.name+': '+text;d.classList.add('panel-guide');return d;}
const openGuideEditor=createGuideEditor({
  guide:S.guide,
  apply:look=>{const r=run('setGuideLook',look);if(r.ok)persist();return r;},
  changeLessons:action=>{
    if(action==='replay')guideLooked=false;
    run(action==='skip'?'skipGuide':'replayGuide');persist();
  }
});
function editGuide(){clearInput();select(null);openGuideEditor();}
$('guide-face').onclick=editGuide;
$('guide-editor').onclose=()=>{refresh();if($('guide').hidden&&mode==='manager')$('manager-list').focus();};
function refresh(){
  $('money').textContent=money(S.cash);$('sales').textContent=String(S.today.sales);$('day').textContent=String(S.day);$('goal').textContent=String(dayGoal(S));$('tips').textContent=money(S.tipJar);
  const fb=F()?.basket??[],waiting=S.queue.length;
  $('basket').textContent=fb.length?'Basket: '+fb.length+(fb.length===1?' item':' items'):'Basket: empty';
  $('queue-count').textContent=waiting?waiting+' in line':'';
  const staff=S.staff.filter(w=>w.status!=='leaving').length,orders=openOrders(S).length;
  dockCount('staff-btn',staff,'Staff ('+staff+')');
  dockCount('order-btn',orders,orders?'Order stock, '+orders+' on the way':'Order stock');
  $('undo').disabled=!canUndo()||!!S.checkout?.open;
  refreshStamp(S,$('stamp-btn'));
  updateAutoButton();refreshRating();refreshGuide();updateOrder();updateMood();syncShelves();if(selected)renderSelection();monitor('IN LINE: '+waiting,validOrder()?'READY TO PAY':S.shoppers.length?'SHOPPING…':'NEXT CUSTOMER');
}
function clearBelt(){for(const child of beltRoot.getChildren())child.dispose();}
function clearHeld(){for(const child of carried.getChildren())child.dispose();}
function showHeld(p){clearHeld();if(p)productModel(p,carried,.58);grabTime=.28;}
const dynamicBlockers=()=>[...people.values()].filter(c=>c.state!=='gone'&&!(c.staffId&&c.staffId===S.possessed)).map(c=>({x:c.x,z:c.z,r:.55}));
function isBlocked(x,z,r=.31){if(!onFloor(x,z,.45,S.layout))return true;for(const o of gridFor(S.layout).rects){const cx=Math.max(o.minX,Math.min(x,o.maxX)),cz=Math.max(o.minZ,Math.min(z,o.maxZ));if((x-cx)**2+(z-cz)**2<r*r)return true;}for(const d of dynamicBlockers())if((x-d.x)**2+(z-d.z)**2<d.r*d.r)return true;return false;}
function move(dx,dz){const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.10));for(let i=0;i<steps;i++){const nx=cam.position.x+dx/steps,nz=cam.position.z+dz/steps;if(!isBlocked(nx,cam.position.z))cam.position.x=nx;if(!isBlocked(cam.position.x,nz))cam.position.z=nz;}}
function nearest(){
  let best=null,bestScore=Infinity;const yaw=cam.rotation.y,fx=Math.sin(yaw),fz=Math.cos(yaw),taken=takenSlots(S);
  for(const item of items){
    if(!item.mesh.isEnabled()||taken.has(item.slot.id))continue;
    const x=item.mesh.position.x,z=item.mesh.position.z,dx=x-cam.position.x,dz=z-cam.position.z,d=Math.hypot(dx,dz);
    const s=item.slot,front=s.axis==='z'?s.side*(cam.position.z-s.shelf):s.side*(cam.position.x-s.shelf);
    if(d>1.75||front<.15)continue;
    const facing=d>.01?(dx*fx+dz*fz)/d:1;
    if(facing<-.3)continue; // Never offer something that is behind you.
    const score=d+(1-facing)*.75+Math.abs(item.mesh.position.y-(cam.position.y-Math.tan(cam.rotation.x)*d))*.08;
    if(score<bestScore){bestScore=score;best=item;}
  }
  return best;
}
// A possessed stock clerk can't run the register; the manager or a cashier can.
function me(){return S.possessed?workerById(S,S.possessed):null;}
function canRegister(){const w=me();return !w||w.role==='cashier';}
function atStoreroom(){return Math.hypot(cam.position.x-STORE_SPOT.x,cam.position.z-STORE_SPOT.z)<=STORE_REACH;}
// The shelf you are standing at (within reach of one of its sides).
function nearShelf(){let best=null,bd=1.4;for(const pt of shelfPorts(S.layout)){const d=Math.hypot(cam.position.x-pt.x,cam.position.z-pt.z);if(d<bd){bd=d;best=fixtureById(S,pt.fixture);}}return best;}
function atCheckout(){return Math.hypot(cam.position.x-checkout.x,cam.position.z-checkout.z)<2.6;}
function hint(message,ready=false){if($('hint').textContent!==message)$('hint').textContent=message;$('cross').classList.toggle('ready',ready);$('action').classList.toggle('ready',ready);}
function toast(message,ms=1300){feedbackUntil=performance.now()+ms;hint(message);}
// Little celebrations drawn with the page, not the 3D scene, so they stay cheap on phones.
function confetti(n=46){
  if(reduceMotion)return;const fx=$('fx'),cols=['#f9d05d','#e96b5d','#68d2bc','#70b8d8','#f4a6c0','#fff9e9'];
  for(let i=0;i<n;i++){const s=document.createElement('i');s.className='confetti';s.style.left=(35+Math.random()*30)+'%';s.style.background=cols[i%cols.length];
    s.style.setProperty('--dx',((Math.random()-.5)*70)+'vw');s.style.setProperty('--dy',(40+Math.random()*55)+'vh');s.style.setProperty('--r',(Math.random()*900-450)+'deg');s.style.animationDelay=(Math.random()*.15)+'s';
    fx.append(s);s.addEventListener('animationend',()=>s.remove());}
}
function floatText(text,el){
  const fx=$('fx');let r=$(el).getBoundingClientRect();if(!r.width)r=$('money').getBoundingClientRect();const s=document.createElement('b');s.className='float';s.textContent=text;
  s.style.left=(r.left+r.width/2)+'px';s.style.top=(r.bottom+4)+'px';fx.append(s);s.addEventListener('animationend',()=>s.remove());setTimeout(()=>s.remove(),2500);
}
function undo(){if(modalOpen())return;run('undo');}
$('undo').onclick=undo;
function interact(){
  if(modalOpen())return;
  if(mode==='manager'){
    if(validOrder()){const r=run('openCheckout',{payment:forcedPayment??undefined});if(!r.ok)toast(r.reason);}
    else toast(managerHint());
    return;
  }
  if(!S.shoppers.length){toast(S.dayDone?'The shop is closed for today.':'Your next customer is on the way!');return;}
  if(atCheckout()&&S.register.serving){toast((workerById(S,S.register.serving.worker)?.name??'Pip')+' is serving '+(shopperById(S,S.register.serving.shopper)?.name??'someone')+'. One at a time!');return;}
  if(atCheckout()&&validOrder()&&canRegister()){
    const r=run('openCheckout',{payment:forcedPayment??undefined});
    if(!r.ok){toast(r.reason);tone(false);}
    return;
  }
  // Stock by hand: fetch a box at the storeroom door, fill its shelf.
  if(S.hands){const f=nearShelf();if(f){const r=run('stockShelf',f.id);if(!r.ok){toast(r.reason);tone(false);}return;}}
  else if(atStoreroom()){const r=run('grabBox',{x:cam.position.x,z:cam.position.z});if(!r.ok){toast(r.reason);tone(false);}return;}
  const item=nearest();
  if(item){const r=run('collect',item.slot.id);if(!r.ok){toast(r.reason);if(!/full/.test(r.reason))tone(false);}return;}
  if(atCheckout()){toast('Collect the customer order from the shelves first.');return;}
  toast('Move closer to a grocery shelf or the checkout.');
}
function showCheckout(c){
  $('receipt').replaceChildren();const csh=shopperById(S,c.shopper);for(const [p,price] of csh.basket.map(id=>[products[slotById(S,id).product],itemPrice(S,csh,id)])){const row=document.createElement('div');row.className='receipt-line';const label=document.createElement('span');label.textContent=p.emoji+' '+p.name;const pr=document.createElement('strong');pr.textContent=money(price);row.append(label,pr);$('receipt').append(row);}
  $('details').textContent=c.card?'Customer pays by card.':'Customer gives you '+money(c.paid)+'.';
  $('question').textContent=c.card?'Enter the correct total ($):':'How much change should you give ($)?';
  $('answer').inputMode=touchMode.matches?'none':'decimal';$('answer').value='';$('feedback').textContent='';$('feedback').classList.remove('good');$('submit').disabled=false;$('close').disabled=false;
  clearBelt();basketProducts(S,shopperById(S,c.shopper)).slice(0,6).forEach((p,i)=>{const slot=node('belt item',4.43+(i%3)*.48,1.19-DROP,-4.12+Math.floor(i/3)*.42,beltRoot);productModel(products[p],slot,.80);});
  monitor(c.card?'CARD PAYMENT':'CASH PAYMENT',c.card?'ENTER TOTAL':'PAID '+money(c.paid));
  say(meshOf(shopperById(S,c.shopper)),c.card?'💳 Card, please!':'💵 Here you go!');
  overlayOrigins.set($('panel'),document.activeElement);
  {$('panel').querySelector('.panel-guide')?.remove();if(currentObjective(S)?.id==='serve'){const g=pellySays(c.card?'Add up the prices. Tap the numbers, like 3 . 5 0, then Confirm.':'Take the price away from the money they give you. Tap the numbers, then Confirm.');if(g)$('question').before(g);}}
  $('panel').hidden=false;clearInput();$('undo').disabled=true;
  $('panel').querySelector('.menu-close').disabled=false;
  for(const area of $('panel').querySelectorAll('article,.ticket,.checkout-body'))area.scrollTop=0;
  if(!matchMedia('(pointer: coarse)').matches)$('answer').focus({preventScroll:true});
}
function close(){
  if(successTimer){clearTimeout(successTimer);successTimer=null;}
  if(S.checkout?.open){run('closeCheckout');const sh=head();if(sh)say(meshOf(sh),'⏳ Ready to pay!');}
  $('panel').hidden=true;clearBelt();clearInput();refresh();if(!touchMode.matches)canvas.focus({preventScroll:true});
}
$('close').onclick=close;
function submit(){if(S.checkout?.open)run('submitAnswer',$('answer').value);}
$('submit').onclick=submit;
$('answer').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
document.querySelectorAll('[data-digit]').forEach(b=>b.addEventListener('click',()=>{
  if(!S.checkout?.open)return;const digit=b.dataset.digit,a=$('answer');if(digit==='back')a.value=a.value.slice(0,-1);else if(a.value.length<7&&(digit!=='.'||!/[.,]/.test(a.value)))a.value+=digit;
}));
function orderBubble(o){return o.items.length>3?'🛒 '+o.items.length+' things, please!':o.items.map(i=>products[i].emoji).join(' ')+' please!';}
function missingItems(sh){return sh.todo.map(i=>products[i].emoji+' '+products[i].name).join(' and ');}
function helpBubble(sh){
  if(sh.basket.length)return missingItems(sh)+', please!';
  return 'Can you help me find '+sh.todo.map(i=>products[i].emoji).join(' ')+'?';
}
let sleepy=false,closingAt=Infinity;
// Everything the view does in response to the simulation.
function onEvent(e){
  trackSim(e);
  switch(e.type){
    case 'customer':{
      const choices=assets.manifest.characters?.shoppers||[];
      const m=makeCustomer(lookFor(e.shopper),choices[(e.shopper.look>>>0)%choices.length]);m.walkerId=e.walker.id;people.set(e.walker.id,m);
      for(const pm of m.root.getChildMeshes())if(pm.metadata?.pick)pm.metadata={pick:{kind:'customer',walker:e.walker.id}};
      say(m,e.shopper.tutorial?helpBubble(e.shopper):orderBubble(e.shopper));
      if(owned.has('bell'))chime([1319,1568],'sine',.18);
      break;}
    case 'shopperState':
      if(e.note==='selfService')say(meshOf(e.shopper),"I'll find it myself!");
      else if(e.product!==undefined)say(meshOf(e.shopper),products[e.product].emoji+' ?');
      break;
    case 'picked':say(meshOf(e.shopper),products[e.product].type==='book'&&Math.random()<.35?'📘 Ooh, the octopus one!':products[e.product].emoji+' ✓');break;
    case 'skipped':say(meshOf(e.shopper),(e.reason==='outOfStock'?'😞 Sold out of ':'🤔 No ')+products[e.product].emoji);break;
    case 'outOfStock':say(meshOf(e.shopper),'😟 No '+products[e.product].emoji+' left?');break;
    case 'restockStarted':break;
    case 'boxPicked':break;
    case 'restocked':{const w=e.worker&&people.get(e.worker.walker);if(w&&!e.byHand)say(w,'✅ '+products[e.product].emoji+' +'+e.qty);
      if(e.byHand){toast('Shelf stocked! +'+e.qty+' '+products[e.product].name+(e.extra?' ('+e.extra+' went back to the storeroom)':''),2000);tone();}
      syncShelves();if(selected)renderSelection();break;}
    case 'boxGrabbed':toast('You grabbed '+e.qty+' '+products[e.product].name+'. Take them to the '+products[e.product].name+' shelf!',2400);tone();break;
    case 'boxReturned':if(!e.worker)toast('The box went back to the storeroom.');break;
    case 'restockRequested':toast(e.clerk?'A stock clerk will fetch a box of '+products[e.product].name+'.':'No stock clerk yet! Hire one in Staff, or walk in and fetch a box from the storeroom.',2600);break;
    case 'restockFailed':toast(e.worker.name+" couldn't get to the "+(fixtureById(S,e.fixture)?products[fixtureById(S,e.fixture).product].name:'')+' shelf. The box went back.',2400);tone(false);break;
    case 'storeroomEmpty':toast('The storeroom is out of '+products[e.product].name+'! Tap 📦 Order to buy more.',2600);break;
    case 'orderPlaced':persist();if(e.auto)toast('🔁 Auto-order: '+orderLabel(e.order)+' for '+money(e.cost)+'. Arrives in '+DELIVERY_TIME+'s.',2600);else{toast('🧾 Ordered from '+SUPPLIER+'! Arrives in '+DELIVERY_TIME+'s.',2400);tone();}floatText('-'+money(e.cost),'money');break;
    case 'orderCancelled':persist();toast('Order '+e.order.id+' cancelled: '+money(e.refund)+' back.',2200);break;
    case 'delivered':persist();if(e.first){const boxes=e.order.lines.reduce((n,l)=>n+l.cases,0);showDelivery(boxes);toast('🚚 '+SUPPLIER+' delivered '+orderLabel(e.order)+' to the storeroom!',2600);tone();}if(selected)renderSelection();if(!$('order-panel').hidden)renderOrders();break;
    case 'deliveryWaiting':toast('The storeroom is full! The rest of '+e.order.id+' waits until there is room.',2600);break;
    case 'autoOrderSkipped':toast('Auto-order skipped '+products[e.product].name+': it would go below the money you keep.',2600);break;
    case 'autoOrderSet':break;
    case 'buildStarted':case 'buildEnded':break;
    case 'signal':case 'guideChanged':break;
    case 'guideSkipped':toast('The guide is off. All your tools are showing.',2400);break;
    case 'guideReplayed':toast(S.guide.name+' will show you around again!',2200);break;
    case 'objectiveDone':smile($('guide-face'));persist();chime([784,988]);if(e.reward)floatText('+'+money(e.reward),'money');
      toast('🎉 '+S.guide.name+': Great job!'+(e.reward?' Here is '+money(e.reward)+' for the shop.':''),2200);break;
    case 'priceReaction':
      // A handoff also emits a price reaction. Keep the request for the missing item visible.
      if(e.shopper.state!=='waiting-help')say(meshOf(e.shopper),REACTION[e.feel]+' '+products[e.product].emoji+(e.feel==='tooPricey'?' too pricey!':''));
      break;
    case 'priceSet':
      for(const f of S.layout.fixtures)if(f.product===e.product)built.get(f.id)?.updatePrice?.(money(e.price));
      if(e.product===6)decor.freezerPrice?.(money(e.price)+' EACH');
      persist();toast(products[e.product].name+' now '+money(e.price)+' '+REACTION[e.feel]+' '+{bargain:'Shoppers will love it!',fair:'A fair price.',pricey:'A bit pricey: shoppers grumble.',tooPricey:"Too pricey: shoppers won't buy it."}[e.feel],2200);if(selected)renderSelection();break;
    case 'helpingHand':toast('🎁 Harbor Wholesale sent a free box of '+products[e.product].name+(e.stacked?' and put it on the shelf':'')+' to help you get going!',3200);break;
    case 'plotBought':syncPlots();persist();confetti();chime([523,659,784,1047]);
      toast('The '+e.plot.name.toLowerCase()+' is open!'+(e.plot.unlocks.length?' Build a shelf there for '+e.plot.unlocks.map(i=>products[i].emoji+' '+products[i].name).join(' and ')+'.':' Build something there!'),3200);refresh();break;
    case 'fixturePlaced':case 'fixtureMoved':case 'fixtureSold':case 'buildUndone':
      syncFixtures();syncShelves();persist();
      if(e.type==='fixturePlaced'){chime([523,659,784]);confetti(18);}
      else if(e.type==='fixtureSold')toast('Sold: '+money(e.refund)+' back'+(e.units?' · '+e.units+' '+products[e.fixture.product].name+' went to the storeroom':'')+'.',2200);
      else tone();
      renderBuild();break;
    case 'leftEmpty':say(meshOf(e.shopper),'😕 Maybe next time');break;
    case 'arrived':say(meshOf(e.shopper),'⏳ Ready to pay!');break;
    case 'collected':{const p=products[e.product];showHeld(p);tone();toast('Gave '+e.shopper.name+' '+p.name+' • '+money(itemPrice(S,e.shopper,e.slotId)));
      say(meshOf(e.shopper),e.shopper.state==='waiting-help'?helpBubble(e.shopper):p.emoji+' Thank you!');break;}
    case 'orderReady':chime([660,880],'sine',.1);say(meshOf(e.shopper),'🛒 Done! To the register');if(S.queue.length===1)toast(e.shopper.name+' is ready to pay! Head to the checkout.',1800);else if(mode==='walk'&&!S.register.auto)toast('🧾 '+S.queue.length+' waiting at the register',1800);break;
    case 'returned':{const p=products[e.product];const last=S.assisted.at(-1);showHeld(last?products[last.product]:null);tone();toast('Returned '+p.name+' to its shelf.');
      if(e.shopper.state==='waiting-help')say(meshOf(e.shopper),helpBubble(e.shopper));break;}
    case 'checkoutOpened':showCheckout(e.checkout);break;
    case 'wrongAnswer':$('feedback').textContent=e.hint||'Not quite! Check the prices and try again.';$('feedback').classList.remove('good');tone(false);break;
    case 'patienceOut':say(meshOf(e.shopper),'😴 I can wait…');break;
    case 'dayComplete':
      // Let a manual receipt show its success message before the report.
      closingAt=performance.now()+(successTimer?3100:1600);
      if(!successTimer)toast(e.closingTime?'Closing time! Let’s see how the shop did.':'That was the last customer today!',2200);
      break;
    case 'sale':
      if(e.auto){
        // Pip finished a sale: no checkout panel, a smaller celebration.
        monitor('SALE COMPLETE',money(e.total));chime([659,880],'triangle',.1);floatText('+'+money(e.total),'money');if(e.tip)setTimeout(()=>floatText('+'+money(e.tip)+' tip','tips'),350);
        {const m=meshOf(e.shopper);if(m){m.wave=1.2;say(m,'Thanks, '+(e.worker||'friend')+'! 💛');}}
        break;
      }
      clearHeld();clearBelt();
      $('feedback').textContent='Correct! Sale complete. Your store earned '+money(e.total)+'.'+(e.tip?' Tip: '+money(e.tip)+' 🪙':'');$('feedback').classList.add('good');
      $('submit').disabled=true;$('close').disabled=true;$('panel').querySelector('.menu-close').disabled=true;
      monitor('SALE COMPLETE',money(e.total));chime([523,659,784,1047]);confetti();floatText('+'+money(e.total),'money');if(e.tip)setTimeout(()=>floatText('+'+money(e.tip)+' tip','tips'),350);
      {const m=meshOf(e.shopper);if(m){m.wave=1.2;say(m,(e.streak>=3?'🔥 ':'')+'Thanks! 💛');}}
      successTimer=setTimeout(()=>{successTimer=null;close();
        if(S.dayDone)toast('That was the last customer today!',2200);
        else{refresh();toast(S.today.streak>=3?'🔥 '+S.today.streak+' in a row! Next customer coming.':'Next customer! Find their order.');}
      },1500);
      break;
    case 'upgradeBought':applyUpgrades();chime([784,988,1175]);break;
    case 'autoServe':{persist();const c=registerWorker(S);toast(e.on?(c?'Auto serve is on: '+c.name+' will serve the line (smaller tips).':'Auto serve is on, but nobody is on the register. Hire a cashier or put one there.'):'Auto serve is off: you serve the line.',2600);break;}
    case 'autoServeStarted':say(meshOf(e.shopper),'💳 '+e.worker.name+' is helping me');if(!e.lane)monitor(e.worker.name.toUpperCase()+' SERVING',e.shopper.name.toUpperCase());break;
    case 'laneCalled':say(meshOf(e.shopper),'🛒 Over to checkout '+laneNo(e.lane)+'!');break;
    // Interview answers are saved straight away, so the same people say the same things after a reload.
    case 'interviewAnswer':persist();break;
    case 'staffHired':chime([784,988,1319]);toast(e.worker.name+' is walking in to start work!',2200);persist();break;
    case 'staffArrived':toast(e.worker.name+(e.worker.station==='register'?' is at the register.':e.worker.station?' is at checkout '+laneNo(e.worker.station)+'.':' is ready to help.'));break;
    case 'staffAssigned':case 'workerDropped':toast(e.worker.name+(e.station==='register'?' is on the register now.':e.station?' is on checkout '+laneNo(e.station)+' now.':' is free now.'));persist();break;
    case 'staffLeaving':toast(e.afterTask?e.worker.name+' will finish this customer, then wave goodbye.':e.worker.name+' waves goodbye. 👋',2200);{const m=people.get(e.worker.walker);if(m)m.wave=2;}persist();break;
    case 'staffRenamed':persist();break;
    // Breaks and days off (issue #31).
    case 'breakStarted':{toast((e.auto?'☕ '+e.worker.name+' is getting tired and takes a short break. ':'☕ '+e.worker.name+' is taking a break. ')+'Back in '+e.back+' seconds. '+(e.station||e.worker.role==='clerk'?e.advice:''),3200);const m=people.get(e.worker.walker);if(m)m.wave=.8;break;}
    case 'breakOver':toast('💪 '+e.worker.name+' is back from their break'+(e.station==='register'?' and on the register.':e.station?' and on their checkout.':'.'),2200);break;
    case 'restWarning':{const m=people.get(e.worker.walker);if(m)say(m,WARNINGS[e.kind].icon+' '+WARNINGS[e.kind].say);toast(e.worker.name+': “'+WARNINGS[e.kind].say+'” '+WARNINGS[e.kind].fix,3200);break;}
    case 'dayOffPlanned':toast('🏖️ '+e.worker.name+' has Day '+e.day+' off. '+e.advice,3200);persist();break;
    case 'dayOffCancelled':toast(e.worker.name+' will work on Day '+e.day+' after all.');persist();break;
    case 'stampChosen':
    case 'restSettings':persist();break;
    case 'cheered':{const m=people.get(e.worker.walker);if(m)m.wave=.8;chime([988,1319,1568],'sine',.08);toast('Go, '+e.worker.name+'! ✨ Super speed for 10 seconds.');break;}
    case 'staffAlert':toast(e.reason,2600);tone(false);break;
    case 'possessed':break;
    case 'possessionEnded':if(e.reason==='dismissed'&&mode==='walk'){setMode('manager',true);toast(e.worker.name+' is heading home.');}break;
    case 'serviceInterrupted':if(e.shopper)say(meshOf(e.shopper),'⏳ Ready to pay!');break;
  }
  refresh();
}
// ---- Game screens (public/ui/): the end of day, the staff room, ordering stock and build mode ----
// Values made later or that change (the manager camera, the view mode) are passed as getters.
const dayEnd=createDayEnd({$,canvas,cam,EYE,say,disposeCustomer,touchMode,S,simClock,people,owned,persist,run,chime,refresh,toast,confetti,clearInput});
const {endDay}=dayEnd;
const staffRoom=createStaffRoom({$,S,laneNo,simClock,people,run,tone,pellySays,refresh,toast,clearInput,clampTarget,updateCutaway,select,get mgr(){return mgr;}});
const {closeStaff}=staffRoom;
const orders=createOrders({$,node,products,S,simClock,persist,run,tone,cardboardBox,pellySays,refresh,toast,clearInput});
const {isUnlocked,orderLabel,renderOrders,openOrders_,closeOrders,showDelivery}=orders;
const buildMode=createBuildMode({$,canvas,scene,material,mesh,box,cylinder,node,texMaterial,products,fixtureModel,fixtureLabel,S,simClock,persist,run,tone,refresh,toast,isUnlocked,modalOpen,clearInput,select,cardButton,floorPoint,get mode(){return mode;},get mgr(){return mgr;}});
const {snapTool,showGhost,renderBuild,turnTool,setBuildStatus,placeTool,buildTapAt,buildHover,exitBuild}=buildMode;
const overlayIds=['save-notice','order-panel','staff-panel','day-panel','panel'];
function activeOverlay(){return overlayIds.map($).find(el=>!el.hidden);}
function modalOpen(){return !!activeOverlay()||!!document.querySelector('dialog[open]');}

// If the saved shop could not be read, ask before replacing it.
if(!saveAllowed){
  $('save-notice').hidden=false;
  $('save-new').onclick=()=>{
    if(!$('save-new').dataset.confirm){
      $('save-new').dataset.confirm='yes';
      $('save-new').textContent='Replace the damaged save';
      $('save-keep').focus();return;
    }
    resetProgress(storage);saveAllowed=true;$('save-notice').hidden=true;
  };
  $('save-keep').onclick=()=>{$('save-notice').hidden=true;toast('Playing without saving. Your old save is safe.',4500);};
}
// Opt-in navigation overlay: add ?debug=nav to the game URL. Grey = blocked, dots = people, lines = routes.
const navDebug=params.get('debug')==='nav'?(()=>{const c=document.createElement('canvas');c.id='nav-debug';c.width=COLS*8;c.height=ROWS*8;c.setAttribute('aria-hidden','true');document.body.append(c);return c;})():null;
let navDebugAt=0;
function drawNavDebug(){
  if(clock-navDebugAt<.2)return;navDebugAt=clock;
  const g=gridFor(S.layout),ctx=navDebug.getContext('2d'),k=8,px=(x,z)=>[(x-WORLD.minX)/.5*k,(WORLD.maxZ-z)/.5*k];
  ctx.fillStyle='#fff9eb';ctx.fillRect(0,0,navDebug.width,navDebug.height);ctx.fillStyle='#6b8a8a';
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(g.blocked[r*COLS+c])ctx.fillRect(c*k,(ROWS-1-r)*k,k-1,k-1);
  for(const w of S.walkers){ctx.strokeStyle=w.state==='leave'?'#e96b5d':'#226d70';ctx.beginPath();ctx.moveTo(...px(w.x,w.z));for(const p of w.route||[])ctx.lineTo(...px(p.x,p.z));ctx.stroke();ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(...px(w.x,w.z),4,0,7);ctx.fill();}
  if(mode==='walk'){ctx.fillStyle='#f2b632';ctx.beginPath();ctx.arc(...px(cam.position.x,cam.position.z),4,0,7);ctx.fill();}
}
// Test fixture: only present when automated tests drive the browser, or with ?fixture=1.
if(navigator.webdriver||params.has('fixture')){
  window.seaside={build:(kind,o)=>{const r=run('placeFixture',kind,o);if(r.ok){syncFixtures();renderBuild();}return {ok:r.ok,reason:r.reason||''};},daylight:h=>{if(h!==undefined)daylight.force(h);return {hour:+daylight.hour.toFixed(2),sun:sun.diffuse.asArray().map(v=>+v.toFixed(2)),clear:scene.clearColor.asArray().slice(0,3).map(v=>+v.toFixed(2))};},clock:()=>({hour:+dayHour().toFixed(2),shown:+decorKit.clockShown.toFixed(2),clocks:decorKit.clockHands.filter(c=>!c.hour.isDisposed()).length}),decor:()=>({ready:decorKit.ready,floor:[...decorKit.decorFloor].filter(([,g])=>!g.isDisposed()&&g.isEnabled()).map(([id])=>id).sort(),rooms:scene.meshes.filter(m=>/^decor (annex|dock|garden)/.test(m.name)&&!m.isDisposed()).length}),assets:()=>assets.stats(),look:()=>({drawn:drawnLook.isOn(),outlines:drawnLook.hasOutlines()}),fitBubble:text=>{const c=document.createElement('canvas').getContext('2d');return fitText(c,text,256,78,440,120,58,28);},walkClip:id=>{const m=people.get(id);return m?.clip?{name:m.clip.name,playing:m.clip.isPlaying,speed:m.clip.speedRatio,walkFor:m.walkFor,x:m.x,z:m.z}:null;},
    state:()=>JSON.parse(JSON.stringify(S)),guideArrow:()=>guideArrowAt&&{...guideArrowAt},waitedForHelp:sec=>{for(const sh of S.shoppers)if(sh.state==='waiting-help')sh.helpWait=Math.max(sh.helpWait,sec);},
    staffMesh:id=>{const w=workerById(S,id);const m=w&&people.get(w.walker);return m?{x:m.x,z:m.z}:null;},
    customerMesh:()=>{const m=meshOf(S.shoppers[0]);return m?{x:m.x,z:m.z}:null;},
    forcePayment:type=>{forcedPayment=type;},
    place:(x,z,yaw)=>{cam.position.x=x;cam.position.z=z;if(yaw!==undefined)cam.rotation.y=yaw;},
    mode:()=>mode,
    setMode:m=>setMode(m),
    possess:id=>takeControl(id),
    stock:fx=>stockOf(S,fx),
    building:()=>buildMode.building,
    finishDay:()=>{S.dayDone=true;endDay();},
    addVisit:v=>{S.today.visits.push(v);},
    tool:()=>buildMode.tool&&{...buildMode.tool},
    fixtureFor:p=>fixtureForProduct(S,p)?.id,
    unpossess:()=>returnToManager(),
    busy:()=>!!tween,
    leaks:()=>({characterGroups:scene.animationGroups.filter(g=>g.name.startsWith('person ')).length,characterSkeletons:scene.skeletons.length,observers:scene.onBeforeRenderObservable.observers.length,staffBodies:[...people.values()].filter(m=>m.staffId).length,hidden:[...people.values()].filter(m=>m.staffId&&!m.root.isEnabled()).length}),
    drawing:()=>({...shaders,outlines:drawnLook.hasOutlines(),scale:quality?.scale??1,width:engine.getRenderWidth()}),
    camera:()=>({x:cam.position.x,z:cam.position.z,yaw:cam.rotation.y}),
    managerCamera:()=>({x:mgr.target.x,z:mgr.target.z,radius:mgr.radius,alpha:mgr.alpha,beta:mgr.beta}),
    // Screen position (CSS px) of a shelf, the register or the customer, for real taps in tests.
    screenOf:(kind,product)=>{const pos=kind==='register'?{x:checkout.x,z:checkout.z,y:1}:kind==='customer'?(m=>({x:m.x,z:m.z,y:1}))(meshOf(S.shoppers.find(x=>x.walker===product)??S.shoppers[0])):kind==='staff'?(m=>({x:m.x,z:m.z,y:1}))(people.get(workerById(S,product).walker)):kind==='floor'?{x:product.x,z:product.z,y:0}:kind==='storeroom'?{x:STAFF_DOOR.x+.3,z:STAFF_DOOR.z,y:1.1}:kind==='fixture'?(f=>({x:f.x,z:f.z,y:f.kind==='shelf'?1.2:.5}))(S.layout.fixtures.find(f=>f.id===product)):product===6?{x:FREEZER.x,z:FREEZER.z,y:.8}:(f=>({x:f.x,z:f.z,y:1.2}))(S.layout.fixtures.find(f=>f.kind==='shelf'&&f.product===product));
      const r=canvas.getBoundingClientRect(),w=engine.getRenderWidth(),h=engine.getRenderHeight();
      const v=V.Project(new V(pos.x,pos.y,pos.z),B.Matrix.Identity(),scene.getTransformMatrix(),mgr.viewport.toGlobal(w,h));
      return {x:r.left+v.x*r.width/w,y:r.top+v.y*r.height/h};},
    seen:name=>{const m=scene.meshes.filter(x=>x.name===name||x.metadata?.group===name);return m.some(x=>x.isEnabled()&&(x.layerMask&scene.activeCamera.layerMask)!==0);},
  };
}
function resetStick(){
  const old=joystick;joystick=null;joyX=0;joyY=0;
  stickBase.classList.remove('active');stickBase.style.transform='';knob.style.transform='translate(-50%,-50%)';
  if(old&&stick.hasPointerCapture(old.id))stick.releasePointerCapture(old.id);
}
function clearInput(){cancelManagerGesture();keys.clear();pressedPointers.clear();const old=look;look=null;if(old&&canvas.hasPointerCapture(old.id))canvas.releasePointerCapture(old.id);resetStick();vx=0;vz=0;document.querySelectorAll('[data-key]').forEach(b=>b.classList.remove('active'));}
function updateStick(x,y){
  if(!joystick)return;
  const dx=x-joystick.x,dy=y-joystick.y,d=Math.hypot(dx,dy),radius=joystick.radius;
  const raw=Math.min(1,d/radius),dead=.10;
  const strength=raw<=dead?0:(raw-dead)/(1-dead);
  joyX=d?dx/d*strength:0;joyY=d?-dy/d*strength:0;
  const scale=d>radius?radius/d:1;
  knob.style.transform='translate(calc(-50% + '+(dx*scale)+'px),calc(-50% + '+(dy*scale)+'px))';
}
stick.addEventListener('pointerdown',e=>{
  if(joystick||modalOpen()||e.button!==0)return;
  e.preventDefault();const r=stickBase.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  // Start the stick under the thumb, anywhere inside its comfortable reach zone.
  const ox=Math.max(-22,Math.min(22,e.clientX-cx)),oy=Math.max(-22,Math.min(22,e.clientY-cy));
  stickBase.style.transform='translate('+ox+'px,'+oy+'px)';
  joystick={id:e.pointerId,x:cx+ox,y:cy+oy,radius:Math.max(30,r.width*.36)};
  stick.setPointerCapture(e.pointerId);stickBase.classList.add('active');updateStick(e.clientX,e.clientY);
});
stick.addEventListener('pointermove',e=>{if(joystick?.id===e.pointerId){e.preventDefault();updateStick(e.clientX,e.clientY);}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{
  if(joystick?.id!==e.pointerId)return;
  resetStick();
  // No drift after lifting your thumb.
  if(!keys.size&&!pressedPointers.size){vx=0;vz=0;}
});

window.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase();
  if(document.querySelector('dialog[open]'))return;
  const overlay=activeOverlay();
  if(overlay){
    if(k==='escape')closeOverlay(overlay);
    if(k==='tab'){
      const stops=[...overlay.querySelectorAll('button,input,select,textarea,a[href],summary,[tabindex]')]
        .filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
      const first=stops[0],last=stops.at(-1);
      if(e.shiftKey&&document.activeElement===first&&last){e.preventDefault();last.focus();}
      if(!e.shiftKey&&document.activeElement===last&&first){e.preventDefault();first.focus();}
    }
    return;
  }
  if(k==='escape'&&selected&&!buildMode.building&&mode==='manager'){closeSelection();return;}
  if(k!=='escape'&&e.target.closest?.('input,textarea,select,[contenteditable]'))return;
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','shift'].includes(k))e.preventDefault();
  if(buildMode.building&&buildMode.tool&&['arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
    // The player is positioning the fixture now. Enter should place it, even after browsing groceries.
    if($('build-bar').contains(e.target))canvas.focus({preventScroll:true});
    snapTool((buildMode.tool.x??mgr.target.x)+(Number(k==='arrowright')-Number(k==='arrowleft'))*BUILD_GRID,(buildMode.tool.z??mgr.target.z)+(Number(k==='arrowup')-Number(k==='arrowdown'))*BUILD_GRID);
    buildMode.tool.locked=true;renderBuild();
    return;
  }
  // Build hotkeys: Enter or Space places, R turns.
  if(buildMode.building&&buildMode.tool&&(k==='enter'||k===' ')&&!e.repeat&&!e.target.closest?.('button')){e.preventDefault();if(showGhost()?.ok)placeTool();else if(buildMode.tool.x==null)setBuildStatus('Tap the floor first, or use the arrow keys.');else{tone(false);renderBuild();}return;}
  if(buildMode.building&&buildMode.tool&&k==='r'&&!e.repeat){turnTool();return;}
  if(k==='escape'&&buildMode.building&&!e.repeat){if(buildMode.tool){buildMode.tool=null;showGhost();renderBuild();}else exitBuild();return;}
  if(k==='escape'&&mode==='walk'&&!e.repeat){returnToManager();return;}
  if(k==='e'&&!e.repeat){interact();return;}keys.add(k);
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
for(const b of document.querySelectorAll('[data-key]')){
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pressedPointers.set(e.pointerId,b.dataset.key);b.classList.add('active');});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{pressedPointers.delete(e.pointerId);b.classList.remove('active');});
}
canvas.addEventListener('pointerdown',e=>{if(mode!=='walk'||modalOpen()||look||e.button!==0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);look={id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType==='mouse')canvas.focus({preventScroll:true});});
canvas.addEventListener('pointermove',e=>{
  if(!look||look.id!==e.pointerId)return;
  const sensitivity=e.pointerType==='touch'?(.0048*lookScales[lookSpeed]):.0038;
  cam.rotation.y+=(e.clientX-look.x)*sensitivity;cam.rotation.x=Math.max(-1.18,Math.min(1.38,cam.rotation.x+(e.clientY-look.y)*sensitivity));look.x=e.clientX;look.y=e.clientY;
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(look?.id===e.pointerId)look=null;});
$('action').addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!modalOpen())e.preventDefault();});
// Handle touch release directly to avoid delayed or suppressed click events while walking.
$('action').addEventListener('pointerup',e=>{if(e.pointerType==='touch'){e.preventDefault();lastTouchAction=performance.now();interact();}});
$('action').onclick=e=>{if(e.pointerType!=='touch'&&(e.detail===0||performance.now()-lastTouchAction>500))interact();};
// ---- Manager view (issue #4): an angled overhead camera over the same shop ----
let plotConfirm=null;
let mode='manager',userPaused=false,selected=null,renaming=null,byeConfirm=null;
const mgr=new B.ArcRotateCamera('manager',-Math.PI/2,.95,17,new V(.4,0,-.6),scene);
mgr.inputs.clear();mgr.minZ=.1;mgr.maxZ=120;mgr.fov=.9;
mgr.lowerBetaLimit=.55;mgr.upperBetaLimit=1.15;mgr.lowerRadiusLimit=8;mgr.upperRadiusLimit=32;
mgr.layerMask=0x0FFFFFFF;
// Speech bubbles and stock tags are drawn by overlay cameras after the line pass, so they keep
// only their own drawn border (the ink pass used to add a second thick outline around them).
const overlayMgr=new B.ArcRotateCamera('bubble overlay',0,1,10,V.Zero(),scene);overlayMgr.inputs.clear();overlayMgr.layerMask=BUBBLE_LAYER;
const overlayCam=new B.UniversalCamera('bubble overlay walk',V.Zero(),scene);overlayCam.inputs.clear();overlayCam.layerMask=BUBBLE_LAYER;
const mainCamera=()=>mode==='walk'?cam:mgr;
function useCamera(c){scene.activeCameras=[c,c===cam?overlayCam:overlayMgr];scene.activeCamera=c;}
scene.onBeforeRenderObservable.add(()=>{
  const c=mainCamera();
  if(c===mgr){overlayMgr.target.copyFrom(mgr.target);overlayMgr.alpha=mgr.alpha;overlayMgr.beta=mgr.beta;overlayMgr.radius=mgr.radius;overlayMgr.fov=mgr.fov;overlayMgr.fovMode=mgr.fovMode;overlayMgr.minZ=mgr.minZ;overlayMgr.maxZ=mgr.maxZ;}
  else{overlayCam.position.copyFrom(cam.position);overlayCam.rotation.copyFrom(cam.rotation);overlayCam.fov=cam.fov;overlayCam.minZ=cam.minZ;overlayCam.maxZ=cam.maxZ;}
  scene.activeCamera=c; // render targets (the ink pass's geometry buffer) use the main camera
});
scene.onAfterRenderObservable.add(()=>{scene.activeCamera=mainCamera();}); // picking and tests use the main camera
const MGR_HOME={alpha:-Math.PI/2,beta:.95,radius:17,x:.4,z:-.6};
// The camera can look over everything the shop owns plus the plots for sale next to it.
function clampTarget(){const b=WORLD;mgr.target.x=Math.max(b.minX+1,Math.min(b.maxX-1,mgr.target.x));mgr.target.z=Math.max(b.minZ+.5,Math.min(b.maxZ-1,mgr.target.z));mgr.target.y=0;}
// Portrait phones look more steeply down so the whole shop fills the tall screen.
// Phones held upright look more from above and a little closer, so the shop fills the tall screen.
function centerCamera(){const portrait=canvas.clientWidth<canvas.clientHeight;mgr.lowerBetaLimit=portrait?.3:.55;mgr.alpha=MGR_HOME.alpha;mgr.beta=portrait?.34:MGR_HOME.beta;mgr.radius=portrait?15.5:MGR_HOME.radius;mgr.target.set(MGR_HOME.x,0,portrait?-.2:MGR_HOME.z);}
// Walls between the camera and the shop are hidden, like a dollhouse with one side open.
function updateCutaway(){
  const p=mgr.position,manager=mode==='manager';
  // Each wall knows where it stands (metadata.at); it hides when the camera is outside it.
  const out={front:(m)=>p.z<m-.3,back:(m)=>p.z>m+.3,left:(m)=>p.x<m+.3,right:(m)=>p.x>m-.3};
  for(const side in wallGroups)for(const m of wallGroups[side]){const hide=manager&&out[side](m.metadata?.at??BASE_WALL[side]);if(m.isEnabled()!==!hide)m.setEnabled(!hide);}
}
// Screen drag in pixels -> move the camera target across the floor.
function panBy(dx,dy){
  if(!guideLooked&&Math.hypot(dx,dy)>4){guideLooked=true;guideSignal('looked');}
  const fx=-Math.cos(mgr.alpha),fz=-Math.sin(mgr.alpha),rx=fz,rz=-fx,k=mgr.radius*.0019;
  mgr.target.x+=(-rx*dx+fx*dy)*k;mgr.target.z+=(-rz*dx+fz*dy)*k;clampTarget();
}
function zoomBy(f){mgr.radius=Math.max(mgr.lowerRadiusLimit,Math.min(mgr.upperRadiusLimit,mgr.radius*f));}
// Invisible pick boxes: tapping anywhere on a shelf selects the whole shelf, not a tiny apple.
function pickProxy(name,x,y,z,w,h,d,meta,parent=null){const o=B.MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene);if(parent)o.parent=parent;o.position.set(x,y,z);o.isVisible=false;o.isPickable=true;o.metadata={pick:meta};return o;}
pickProxy('storeroom pick',STAFF_DOOR.x+.3,1.1,STAFF_DOOR.z,.6,2.2,1.4,{kind:'storeroom'});
pickProxy('register pick',checkout.x,.7,checkout.z,2.7,1.5,1.5,{kind:'register'});
const selRing=mesh('selection ring','CreateTorus',{diameter:1,thickness:.06,tessellation:40},0,.04,0,material('selection gold','#F9D05D',{emissive:'#C9952E'}));selRing.setEnabled(false);
function pickAt(clientX,clientY){
  const r=canvas.getBoundingClientRect();
  const hit=scene.pick(clientX-r.left,clientY-r.top,m=>!!m.metadata?.pick&&m.isEnabled(),false,mgr);
  select(hit?.hit?hit.pickedMesh.metadata.pick:null);
}
function selectedPosition(sel){
  if(!sel)return null;
  if(sel.kind==='register')return {x:checkout.x,z:checkout.z,w:3.2,d:1.9};
  if(sel.kind==='customer'){const m=people.get(sel.walker);return m?{x:m.x,z:m.z,w:.9,d:.9}:null;}
  if(sel.kind==='staff'){const w=workerById(S,sel.id);const m=w&&people.get(w.walker);return m?{x:m.x,z:m.z,w:.9,d:.9}:null;}
  if(sel.kind==='storeroom')return {x:STAFF_DOOR.x+.5,z:STAFF_DOOR.z,w:1.1,d:1.6};
  if(sel.kind==='rating'||sel.kind==='stamps')return {x:checkout.x,z:checkout.z,w:0,d:0};
  if(sel.kind==='plot'){const r=PLOTS[sel.plot].rect;return {x:(r.minX+r.maxX)/2,z:(r.minZ+r.maxZ)/2,w:r.maxX-r.minX,d:r.maxZ-r.minZ};}
  const f=sel.fixture?S.layout.fixtures.find(x=>x.id===sel.fixture):S.layout.fixtures.find(x=>x.product===sel.product);
  if(!f)return null;const {w,d}=sizeOf(f);return {x:f.x,z:f.z,w:w+.5,d:d+.5};
}
function select(sel){
  if(sel?.kind==='shelf')setTimeout(()=>guideSignal('shelf'),0);
  plotConfirm=null;selected=sel;renaming=null;byeConfirm=null;renderSelection();
  if(sel){$('select-card').querySelector('.menu-body').scrollTop=0;tone();}
}
function closeSelection(){
  const origin=selected?.kind==='stamps'?$('stamp-btn'):selected?.kind==='rating'?$('rating-btn'):null;
  select(null);
  (origin?.getClientRects().length?origin:$('manager-list')).focus({preventScroll:true});
}
$('sel-close').onclick=closeSelection;
function freeSlotFor(product,fixture=null){const used=takenSlots(S),empty=new Set(S.stock.empty),ok=i=>i.slot.product===product&&!used.has(i.slot.id)&&!empty.has(i.slot.id);return (fixture&&items.find(i=>ok(i)&&i.slot.fixture===fixture)||items.find(ok))?.slot;}
function clerkDoing(worker){
  const t=S.tasks.find(x=>x.id===worker.task),f=t&&fixtureById(S,t.target),name=f&&products[f.product].name;
  if(worker.carrying)return 'Carrying '+worker.carrying.qty+' '+products[worker.carrying.product].name+' to the shelf';
  if(t)return 'Fetching a box of '+name+' from the storeroom';
  return 'Watching the shelves';
}
function cardButton(label,onClick,enabled=true,primary=false){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!enabled;if(primary)b.className='primary';b.onclick=onClick;return b;}
// Open the usual shelf card so Pick 1 still checks stock and offers Undo.
function showNeededShelf(actions,sh){
  const product=sh.todo[0],f=fixtureForProduct(S,product);
  if(!f)return;
  actions.append(cardButton('Show '+products[product].name+' shelf',()=>{
    select({kind:'shelf',fixture:f.id});
    actions.querySelector('button.primary')?.focus({preventScroll:true});
  },true,true));
}
// The contextual card for whatever is selected. Re-rendered after every change.
// The card rebuilds whenever the shop changes (every second or two when it is busy). A rebuild
// swaps in new buttons, and on an iPad a tap whose button is replaced between finger down and
// finger up is lost (playtest: Auto serve was hard to turn on). So while a finger or mouse button
// is down on the card, rebuilds wait until just after it lifts.
let cardHeld=false,cardPending=false,cardRelease=0;
{const card=document.getElementById('select-card');
  card.addEventListener('pointerdown',()=>{cardHeld=true;clearTimeout(cardRelease);});
  const lift=()=>{clearTimeout(cardRelease);cardRelease=setTimeout(()=>{cardHeld=false;if(cardPending){cardPending=false;renderSelection();}},350);};
  for(const ev of ['pointerup','pointercancel','pointerleave'])card.addEventListener(ev,lift);
  // Once the click lands the button has done its job: let the card update right away.
  card.addEventListener('click',()=>{clearTimeout(cardRelease);cardHeld=false;if(cardPending){cardPending=false;setTimeout(renderSelection,0);}},true);}
// Keep the same input while the simulation refreshes, including its cursor and
// the on-screen keyboard. Cancel goes back to the team's original card.
function editWorkerName(worker){
  const form=el('form','rename'),input=el('input'),error=el('span');
  const done=()=>{
    renaming=null;renderSelection();
    $('sel-actions').querySelector('.rename-button')?.focus({preventScroll:true});
  };
  renaming=worker.id;byeConfirm=null;
  $('sel-title').textContent='Rename '+worker.name;
  $('sel-text').textContent='Choose a name up to 14 characters long.';
  $('sel-note').hidden=true;
  input.value=worker.name;input.maxLength=14;input.autocomplete='off';
  input.setAttribute('aria-label','New name for '+worker.name);
  error.setAttribute('role','alert');
  const save=el('button','primary','Save');save.type='submit';
  form.append(input,error,cardButton('Cancel',done),save);
  form.onsubmit=event=>{
    event.preventDefault();
    const result=run('renameWorker',worker.id,input.value);
    if(!result.ok){error.textContent=result.reason;input.focus();return;}
    done();
  };
  $('sel-actions').replaceChildren(form);
  $('select-card').querySelector('.menu-body').scrollTop=0;
  input.focus();input.select();
}
function renderSelection(){
  if(cardHeld&&selected){cardPending=true;return;}
  const card=$('select-card'),pos=selectedPosition(selected);
  if(!selected||!pos||mode!=='manager'||buildMode.building){card.hidden=true;selRing.setEnabled(false);return;}
  selRing.setEnabled(true);selRing.position.set(pos.x,.04,pos.z);selRing.scaling.set(pos.w,1,pos.d);
  if(renaming){
    const worker=workerById(S,renaming);
    if(!worker||worker.status==='leaving')select(null);
    return;
  }
  const actions=$('sel-actions'),focused=actions.contains(document.activeElement)?document.activeElement:null;
  const focusName=focused?.getAttribute('aria-label')||focused?.textContent;
  actions.replaceChildren();let title='',text='',note='';
  if(selected.kind==='shelf'){
    const f=selected.fixture?fixtureById(S,selected.fixture):fixtureForProduct(S,selected.product),st=f&&stockOf(S,f.id);
    if(!st){select(null);return;}
    const p=products[f.product];
    const who=S.shoppers.find(x=>isHelpable(x)&&x.todo.includes(f.product));
    const need=who?countOf(who.todo,f.product):0;
    title=p.emoji+' '+fixtureLabel(f);text=money(priceOf(S,f.product))+' each · '+st.onShelf+' of '+st.capacity+' on the shelf'+(S.day>1?' · '+st.storeroom+' in the storeroom':'')+(st.incoming?' · 📦 '+st.incoming+' on the way':'')+(who?' · '+who.name+' needs '+need+' more':'');
    // A row of little squares: one per slot, filled when there is something in it.
    const bar=document.createElement('div');bar.className='stock-bar';bar.setAttribute('role','img');bar.setAttribute('aria-label',st.onShelf+' of '+st.capacity+' on the shelf');
    for(let i=0;i<st.capacity;i++){const c=document.createElement('i');c.className=i<st.onShelf?'full':i<st.onShelf+st.incoming?'coming':'';bar.append(c);}
    actions.append(bar);
    // Price tag: − and + in 25¢ steps, with how shoppers will feel and what the shop keeps.
    // Day 1 keeps the card simple: prices and the clerk tip come from Day 2 on.
    if(S.day>1){const price=priceOf(S,f.product),r=priceRange(f.product),feel=reactionTo(S,f.product),row=document.createElement('div');row.className='price-row';
      const dn=cardButton('−',()=>{const q=run('setPrice',f.product,price-PRICE_STEP);if(!q.ok)toast(q.reason);},price>r.min);dn.setAttribute('aria-label','Lower the price of '+p.name);
      const up=cardButton('+',()=>{const q=run('setPrice',f.product,price+PRICE_STEP);if(!q.ok)toast(q.reason);},price<r.max);up.setAttribute('aria-label','Raise the price of '+p.name);
      const tag=document.createElement('span');tag.className='price-tag';tag.textContent=REACTION[feel]+' '+money(price);tag.setAttribute('aria-label','Price '+money(price)+', shoppers think it is '+{bargain:'a bargain',fair:'fair',pricey:'pricey',tooPricey:'too pricey'}[feel]);
      const info=document.createElement('small');info.textContent=(price-p.cost>=0?'You keep '+money(price-p.cost)+' each':'You lose '+money(p.cost-price)+' each')+' · suggested '+money(r.suggested);
      row.append(dn,tag,up,info);actions.append(row);}
    actions.append(cardButton(who?'Pick 1 for '+who.name:'Pick 1',()=>{const slot=freeSlotFor(f.product,f.id);const r=slot?run('collect',slot.id):{ok:false,reason:'That shelf is empty.'};if(!r.ok){toast(r.reason);tone(false);}else select(null);},!!who&&st.available>0,!!who));
    const open=S.tasks.find(t=>t.type==='restock'&&t.target===f.id&&['queued','claimed','in-progress'].includes(t.state));
    actions.append(cardButton(open?.state==='queued'&&open.priority>=3?'📦 Restock asked':open&&open.state!=='queued'?'📦 Restocking…':'📦 Restock now',()=>{const r=run('requestRestock',f.id);if(!r.ok){toast(r.reason);tone(false);}},st.empty>st.incoming&&st.storeroom>0&&!(open&&(open.state!=='queued'||open.priority>=3)),!who&&st.onShelf<=st.capacity/2));
    const clerk=S.staff.some(w=>w.role==='clerk'&&w.status!=='leaving');
    // Little Mia Kingtide nods, only for people who look closely.
    const nod=p.type==='book'?"📘 The Octopus' Gift: Mia finds a friend in a tide pool. ":p.type==='shirt'?'👕 Mia Kingtide tees, a local favourite. ':'';
    note=nod+(S.day===1?'':!clerk?'No stock clerk yet: hire one from Staff, or walk in and fetch a box from the storeroom.':st.storeroom===0?'The storeroom is out of '+p.name+'. Tap 📦 Order to buy more from '+SUPPLIER+'.':'Your clerk refills shelves when they are half empty.');
  }else if(selected.kind==='stamps'){
    const {grid,active}=stampChoices(S,id=>{const result=run('chooseStamp',id);if(!result.ok)toast(result.reason);});
    if(!active){select(null);return;}
    title='Seaside stamp book · Page '+(S.stamps.pages+1);
    text='Pick one stamp for today. You can change it until closing time.';
    note=active.icon+' '+active.name+' · '+(active.ready?'Ready to collect at closing!':active.hint);
    actions.append(grid);
  }else if(selected.kind==='rating'){
    const n=shellsFor(S.reputation),r=S.lastReport;title='🐚 '+n+(n===1?' shell':' shells')+' · '+S.reputation+' of 100';
    text=r?'Yesterday\'s shoppers gave the shop '+r.score+' out of 100. The rating moves a little towards that each day.':'Shoppers will rate the shop at closing time.';
    if(r){const parts=document.createElement('div');parts.className='rating-parts';
      for(const [k,label] of [['found','Found what they wanted'],['wait','Didn\'t wait too long'],['price','Happy with the prices'],['service','Checkout service']]){const row=document.createElement('div');row.className='rating-part';const a=document.createElement('span');a.textContent=label+' ('+REP_WEIGHTS[k]+')';const bar=document.createElement('i');const fill=document.createElement('b');fill.style.width=Math.round(r.part[k]*100)+'%';bar.append(fill);const pc=document.createElement('strong');pc.textContent=Math.round(r.part[k]*100)+'%';row.append(a,bar,pc);parts.append(row);}
      actions.append(parts);}
    const m=modifiers(S,decorCount(S.layout)),mods=[];
    if(m.patience>1)mods.push('Shoppers are '+Math.round((m.patience-1)*100)+'% more patient (bunting and decorations)');
    if(m.tips>1)mods.push('Tips are '+Math.round((m.tips-1)*100)+'% bigger (fish tank)');
    if(m.serve>1)mods.push('Serving is '+Math.round((m.serve-1)*100)+'% faster (fast scanner)');
    if(m.staffWalk>1)mods.push('Helpers walk '+Math.round((m.staffWalk-1)*100)+'% faster (sneakers)');
    if(m.storeroom>60)mods.push('The storeroom holds '+m.storeroom+' of each product');
    const ul=document.createElement('ul');ul.className='rating-mods';for(const t of mods.length?mods:['No upgrades yet: buy them at closing time.']){const li=document.createElement('li');li.textContent=t;ul.append(li);}actions.append(ul);
    note='More shells bring more shoppers each day (up to a limit), with a little more to buy. Today\'s goal: '+dayGoal(S)+' customers.';
  }else if(selected.kind==='plot'){
    const plot=PLOTS[selected.plot],why=Cmd.plotBlocker(S,selected.plot),r=plot.rect;
    title=plot.emoji+' '+plot.name;
    text=(r.maxX-r.minX)+' × '+(r.maxZ-r.minZ)+' m · '+money(plot.cost)+(plot.unlocks.length?' · Unlocks '+plot.unlocks.map(i=>products[i].emoji+' '+products[i].name).join(', '):'')+'. '+plot.desc;
    const b=cardButton(why?why:plotConfirm===selected.plot?'Tap again to buy for '+money(plot.cost):'Buy for '+money(plot.cost),()=>{if(plotConfirm!==selected.plot){plotConfirm=selected.plot;renderSelection();return;}plotConfirm=null;const r2=run('buyPlot',selected.plot);if(!r2.ok){toast(r2.reason);tone(false);}else select(null);},!why,!why);
    if(plotConfirm===selected.plot)b.classList.add('confirm');actions.append(b);
    note=why?'':'The wall opens up and the new floor is empty, ready to build on.';
  }else if(selected.kind==='checkout'){
    const id=selected.fixture,cashier=laneCashier(S,id),lane=S.lanes?.[id];
    title='🧾 Checkout '+laneNo(id);
    if(cashier){
      const guest=shopperById(S,lane?.serving?.shopper??lane?.calling);
      text=guest?cashier.name+(lane.serving?' is serving ':' called ')+guest.name+'.':cashier.name+' is assigned here.';
      note='When a line forms, this cashier serves the next shopper automatically.';
      actions.append(cardButton('Find '+cashier.name,()=>select({kind:'staff',id:cashier.id}),true,true));
    }else{
      text='This checkout needs a cashier.';
      for(const w of S.staff){
        if(w.role!=='cashier'||w.station||w.status==='leaving'||onBreak(w))continue;
        actions.append(cardButton('Assign '+w.name,()=>{
          const r=run('assignStation',w.id,id);if(!r.ok){toast(r.reason);tone(false);}
        },true,true));
      }
      actions.append(cardButton('Open Staff',()=>{select(null);staffRoom.openStaff();},true,!actions.childElementCount));
      note='Choose a cashier from your team or hire one in Staff.';
    }
  }else if(selected.kind==='decor'){
    const f=S.layout.fixtures.find(x=>x.id===selected.fixture);if(!f){select(null);return;}
    const k=FIXTURE_KINDS[f.kind];title=k.emoji+' '+fixtureLabel(f);text='Decorations make shoppers a little more patient.';note='Open 🔨 Build to move it or sell it.';
  }else if(selected.kind==='storeroom'){
    title='🚪 Storeroom';
    text=fixtures(S).map(f=>products[f.product].emoji+' '+(S.stock.storeroom[products[f.product].id]??0)).join(' · ');
    const coming=openOrders(S).length;text+=coming?' · 🚚 '+coming+(coming===1?' delivery':' deliveries')+' on the way':'';
    note='Buy more with 📦 Order. Boxes from '+SUPPLIER+' arrive here, and clerks fetch them for the shelves.';
    actions.append(cardButton('📦 Order stock',()=>{select(null);openOrders_();},true,true));
  }else if(selected.kind==='register'){
    const h=head(),sv=S.register.serving,svName=sv&&shopperById(S,sv.shopper)?.name;title='🧾 Register';
    const cashier=registerWorker(S);
    const help=!sv&&!h?S.shoppers.find(sh=>sh.state==='waiting-help'):null;
    if(sv)text=(workerById(S,sv.worker)?.name??'Pip')+' is serving '+svName+'…';
    else if(h)text=h.name+"'s order is ready to pay."+(S.queue.length>1?' '+(S.queue.length-1)+' more in line.':'');
    else if(help)text=help.name+' still needs '+missingItems(help)+'.';
    else text=S.dayDone?'The shop is closed for today.':S.shoppers.length?'Nobody is ready to pay yet.':'Waiting for the next customer.';
    if(sv){const bar=document.createElement('div');bar.className='serve-progress';const fill=document.createElement('i');fill.style.transform='scaleX('+(1-sv.remaining/sv.duration).toFixed(3)+')';bar.append(fill);actions.append(bar);}
    actions.append(cardButton('Serve customer',()=>{const r=run('openCheckout',{payment:forcedPayment??undefined});if(!r.ok){toast(r.reason);tone(false);}},!!h&&!sv,true));
    if(help)showNeededShelf(actions,help);
    // Day 1 teaches serving by hand first: Auto serve shows up from Pelly's Auto serve step.
    if(autoServeShown()){const auto=cardButton(S.register.auto?'Auto serve: On':'Auto serve: Off',()=>run('setAutoServe',!S.register.auto));auto.setAttribute('aria-pressed',String(S.register.auto));auto.classList.toggle('on',S.register.auto);actions.append(auto);}
    if(canUndo())actions.append(cardButton('Undo last item',undo));
    if(cashier)actions.append(cardButton(ROLES.cashier.emoji+' '+cashier.name,()=>select({kind:'staff',id:cashier.id})));
    note=!cashier?'No cashier on the register. Hire one from Staff, or drop a cashier here. You can always serve by hand.':!autoServeShown()?'Do the checkout math to earn tips!':S.register.auto?cashier.name+' serves the line for smaller tips. Serve yourself to practise the math and earn full tips.':'Do the checkout math yourself for full tips, or turn on Auto serve and let '+cashier.name+' do it.';
    if(help?.basket.length)note=help.name+' will find the rest in a moment.';
  }else if(selected.kind==='staff'){
    const worker=workerById(S,selected.id);
    if(!worker||worker.status==='leaving'){select(null);return;}
    const role=ROLES[worker.role],trait=TRAITS[worker.trait],sv=S.register.serving;
    title=role.emoji+' '+worker.name;
    const lane=worker.station&&worker.station!=='register'?S.lanes?.[worker.station]:null;
    const doing=onBreak(worker)?'☕ On a break, back in '+Math.ceil(worker.breakLeft)+' seconds':sv?.worker===worker.id?'Serving '+(shopperById(S,sv.shopper)?.name??'a customer'):lane?.serving?'Serving '+(shopperById(S,lane.serving.shopper)?.name??'a customer')+' at checkout '+laneNo(worker.station):worker.status==='arriving'?'Walking in':worker.station==='register'?'At the register':worker.station?'At checkout '+laneNo(worker.station):worker.role==='clerk'?clerkDoing(worker):'Free to help';
    text=role.name+' · '+trait.name+': '+trait.desc+' · '+doing+' · '+moodOf(worker).face+' '+moodOf(worker).word+' · '+energyOf(worker).icon+' '+energyOf(worker).word;
    actions.append(cardButton('🎮 Take control',()=>takeControl(worker.id),worker.status!=='leaving'&&!S.checkout?.open&&!onBreak(worker),true));
    actions.append(cardButton(onBreak(worker)?'☕ On a break':'☕ Break now',()=>{const r=run('startBreak',worker.id);if(!r.ok){toast(r.reason);tone(false);}},!onBreak(worker)&&!S.closed));
    actions.append(cardButton('✨ Cheer',()=>{const r=run('cheer',worker.id);if(!r.ok)toast(r.reason);},S.time>=worker.cheerReadyAt));
    if(worker.role==='cashier'){
      const put=(st,label)=>actions.append(cardButton(label,()=>{const r=run('assignStation',worker.id,st);if(!r.ok){toast(r.reason);tone(false);}}));
      // The main register, then any extra checkout that has nobody on it.
      if(worker.station)put(null,worker.station==='register'?'Take off register':'Take off checkout '+laneNo(worker.station));
      if(worker.station!=='register'&&!registerWorker(S))put('register','Put on register');
      for(const f of checkoutsOf(S.layout))if(worker.station!==f.id&&!laneCashier(S,f.id))put(f.id,'Put on checkout '+laneNo(f.id));
    }
    const rename=cardButton('Rename',()=>editWorkerName(worker));rename.className='rename-button';actions.append(rename);
    const bye=cardButton(byeConfirm===worker.id?'Tap again to say goodbye':'Say goodbye',()=>{if(byeConfirm!==worker.id){byeConfirm=worker.id;renderSelection();return;}byeConfirm=null;run('dismiss',worker.id);select(null);});bye.classList.add('bye');actions.append(bye);
    const payday=worker.pay?'paid '+PAY[worker.pay].name.toLowerCase()+' · payday on Day '+nextPayday(worker,S.day):'payday at closing time';
    note=worker.starter?worker.name+' is your free starter helper.':wageRate(worker)+'¢ a minute in the shop · earned today '+money(wageOf(worker))+' · '+payday+'.';
  }else if(selected.kind==='customer'){
    const sh=S.shoppers.find(x=>x.walker===selected.walker);
    if(!sh||sh.state==='leaving'){select(null);return;}
    const f=sh.patience/sh.maxPatience,place=S.queue.indexOf(sh.id);title=moodFace(f)+' '+sh.name;
    const counter=sh.lane?'checkout '+laneNo(sh.lane):'the register';
    const doing={'waiting-help':'Needs help finding '+missingItems(sh),entering:'Just walked in',shopping:sh.target?'Looking for '+products[sh.target.product].emoji:'Deciding what to get next',queued:sh.lane?'Walking to '+counter:place===0?(sh.atCounter?'At the counter, ready to pay':'Walking to the counter'):'In line, number '+(place+1),paying:'Paying at '+counter}[sh.state]||'';
    text=doing+' · basket '+sh.basket.length+' of '+sh.items.length+(sh.skipped.length?' · could not find '+sh.skipped.map(i=>products[i].emoji).join(' '):'');
    if(sh.state==='waiting-help'){
      showNeededShelf(actions,sh);
      if(sh.basket.length)note=sh.name+' will find the rest in a moment.';
    }
  }
  const gl=cardGuide();if(gl)actions.prepend(gl);
  card.hidden=false;
  if(focused?.tagName==='BUTTON'){
    const buttons=[...actions.querySelectorAll('button:not(:disabled)')];
    (buttons.find(b=>(b.getAttribute('aria-label')||b.textContent)===focusName)||buttons[0])?.focus({preventScroll:true});
  }
  $('sel-title').textContent=title;$('sel-text').textContent=text;$('sel-note').textContent=note;$('sel-note').hidden=!note;card.hidden=false;refreshGuide();
}
function updateToggle(){
  const w=mode==='walk'?me():null;
  $('view-toggle').textContent=mode==='walk'?(w?'🗺️ Return to manager':'🗺️ Manager view'):'🚶 Walk in';
  $('view-toggle').setAttribute('aria-label',mode==='walk'?(w?'Return to manager view':'Switch to manager view'):'Walk in');
  $('possess-chip').hidden=!w;if(w)$('possess-chip').textContent=ROLES[w.role].emoji+' You are '+w.name+', '+ROLES[w.role].name.toLowerCase();
}
function setMode(next,quiet=false){
  if(next===mode)return;
  if(next==='manager'&&S.hands)run('dropBox');
  clearInput();mode=next;document.body.dataset.mode=mode;
  if(!quiet)track('view_mode',{mode});
  useCamera(mode==='walk'?cam:mgr);
  arms.setEnabled(mode==='walk');avatarShoes.setEnabled(mode==='walk');reticle.setEnabled(false);
  updateToggle();updateCutaway();renderSelection();
  const w=me();
  if(!quiet)toast(mode==='walk'?(w?'You are '+w.name+'! Tap Return to manager when you are done.':'You walked into the shop. Tap Manager view to look from above.'):'Manager view: tap a shelf, the register or a customer.',2200);
  if(!touchMode.matches)canvas.focus({preventScroll:true});
}
$('view-toggle').onclick=()=>{if(tween)return;if(mode==='walk')returnToManager();else setMode('walk');};
// ---- Possession (issue #9): become one of your workers, then hand them back ----
let tween=null,savedPose=null;
const easeIO=t=>t<.5?2*t*t:1-(-2*t+2)**2/2;
const poseOf=()=>({alpha:mgr.alpha,beta:mgr.beta,radius:mgr.radius,x:mgr.target.x,z:mgr.target.z});
function setPose(p){mgr.alpha=p.alpha;mgr.beta=p.beta;mgr.radius=p.radius;mgr.target.set(p.x,0,p.z);}
// Glide the overhead camera between two poses (cut instantly with reduced motion).
function glide(from,to,done){
  if(reduceMotion){setPose(to);done();return;}
  setPose(from);tween={from,to,t:0,done};
}
function stepTween(dt){
  if(!tween)return;tween.t=Math.min(1,tween.t+dt/.6);const k=easeIO(tween.t),a=tween.from,b=tween.to;
  setPose({alpha:a.alpha+(b.alpha-a.alpha)*k,beta:a.beta+(b.beta-a.beta)*k,radius:a.radius+(b.radius-a.radius)*k,x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k});updateCutaway();
  if(tween.t>=1){const done=tween.done;tween=null;done();}
}
const closeTo=(x,z)=>({alpha:mgr.alpha,beta:Math.max(.55,mgr.lowerBetaLimit),radius:mgr.lowerRadiusLimit,x,z});
function takeControl(id){
  const worker=workerById(S,id),w=worker&&S.walkers.find(x=>x.id===worker.walker);
  if(!w||tween||modalOpen())return;
  const r=run('possess',id);if(!r.ok){toast(r.reason);tone(false);return;}
  select(null);clearInput();
  if(mode==='walk'){enterBody(w);return;}
  savedPose=poseOf();
  glide(savedPose,closeTo(w.x,w.z),()=>enterBody(w));
}
function enterBody(w){
  cam.position.set(w.x,EYE,w.z);cam.rotation.set(.12,w.heading||0,0);vx=0;vz=0;
  if(mode==='walk'){updateToggle();toast('You are '+me().name+'!',1600);}else setMode('walk');
  tone();
}
function returnToManager(){
  if(tween)return;
  if(S.checkout?.open)return;
  const was=me();
  if(was){const r=run('release',{x:cam.position.x,z:cam.position.z,heading:cam.rotation.y});if(!r.ok){toast(r.reason);return;}}
  setMode('manager',!!was);
  if(was){const back=savedPose||poseOf();savedPose=null;const w=S.walkers.find(x=>x.id===was.walker);glide(closeTo(w?w.x:back.x,w?w.z:back.z),back,()=>toast(was.name+' is back to work.',1600));}
}
$('center-view').onclick=()=>{centerCamera();updateCutaway();};
// One tap to turn Auto serve on or off. On Day 1 it appears when the guide reaches its Auto serve step
// (Day 1 first teaches serving by hand); from Day 2 it is always there when there is a cashier.
$('auto-serve').onclick=()=>run('setAutoServe',!S.register.auto);
function autoServeShown(){return S.day>1||!S.guide||S.guide.skipped||S.guide.done.includes('auto')||currentObjective(S)?.id==='auto'||S.register.auto;}
function updateAutoButton(){const b=$('auto-serve');b.hidden=!S.staff?.some(w=>w.role==='cashier')||!autoServeShown();b.textContent='🧾 Auto serve: '+(S.register.auto?'On':'Off');b.setAttribute('aria-pressed',String(S.register.auto));b.classList.toggle('on',S.register.auto);}
$('speed').onclick=()=>{simClock.speed=simClock.speed===1?2:1;const speed=simClock.speed+'×';$('speed').textContent=speed;$('speed').setAttribute('aria-label','Speed: '+speed);};
$('pause').onclick=()=>{
  userPaused=!userPaused;
  $('pause').querySelector('span').textContent=userPaused?'Play':'Pause';
  $('pause').setAttribute('aria-pressed',String(userPaused));$('paused-chip').hidden=!userPaused;
  if(userPaused)clearInput();
};
$('paused-chip').onclick=()=>{if(userPaused)$('pause').click();};
// Touch and mouse gestures for the manager camera. A small movement threshold separates taps from drags.
const touches=new Map();let gesture=null;
// Fingers wiggle more than a mouse: a touch can move 16 px and still count as a tap.
const TAP_SLOP=matchMedia('(pointer: coarse)').matches?16:9;
// The Helping Hand: press and hold a worker for half a second to pick them up, then drag and drop.
const HOLD_MS=450;let holdTimer=null,carrying=null;
function cancelManagerGesture(){
  clearTimeout(holdTimer);holdTimer=null;gesture=null;
  if(carrying){
    const {mesh,worker}=carrying,w=S.walkers.find(x=>x.id===worker.walker);
    mesh.carried=false;mesh.tag=null;
    if(w){mesh.x=w.x;mesh.z=w.z;mesh.root.position.set(w.x,0,w.z);}
    carrying=null;
  }
  const ids=[...touches.keys()];touches.clear();
  for(const id of ids)if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
}
function floorPoint(clientX,clientY){const r=canvas.getBoundingClientRect();const ray=scene.createPickingRay(clientX-r.left,clientY-r.top,B.Matrix.Identity(),mgr);if(Math.abs(ray.direction.y)<1e-4)return null;const t=-ray.origin.y/ray.direction.y;return t>0?{x:ray.origin.x+ray.direction.x*t,z:ray.origin.z+ray.direction.z*t}:null;}
function staffAt(clientX,clientY){const r=canvas.getBoundingClientRect();const hit=scene.pick(clientX-r.left,clientY-r.top,m=>!!m.metadata?.pick?.staff&&m.isEnabled(),false,mgr);return hit?.hit?workerById(S,hit.pickedMesh.metadata.pick.staff):null;}
function startCarry(worker){
  const m=people.get(worker.walker);if(!m||worker.status==='leaving')return;
  carrying={worker,mesh:m};m.carried=true;gesture={kind:'carry'};clearTimeout(holdTimer);holdTimer=null;
  say(m,'Wheee! 🙌');chime([660,990],'sine',.08);select({kind:'staff',id:worker.id});
}
function endCarry(clientX,clientY){
  const {worker,mesh}=carrying;carrying=null;mesh.carried=false;
  const p=floorPoint(clientX,clientY)||{x:mesh.x,z:mesh.z};
  const r=run('dropWorker',worker.id,p.x,p.z);if(!r.ok){toast(r.reason);tone(false);}
  const w=S.walkers.find(x=>x.id===worker.walker);if(w){mesh.x=w.x;mesh.z=w.z;}mesh.tag=null;
}
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='manager'||modalOpen())return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now(),button:e.button,shift:e.shiftKey});
  if(carrying){cancelManagerGesture();return;}
  if(touches.size===1&&e.button===0&&!buildMode.building){const worker=staffAt(e.clientX,e.clientY);if(worker)holdTimer=setTimeout(()=>{if(gesture?.kind==='one'&&!gesture.moved)startCarry(worker);},HOLD_MS);}
  else{clearTimeout(holdTimer);holdTimer=null;}
  if(touches.size===1)gesture={kind:'one',moved:false};
  else if(touches.size===2){const [a,b]=[...touches.values()];gesture={kind:'two',d:Math.hypot(a.x-b.x,a.y-b.y)||1,ang:Math.atan2(b.y-a.y,b.x-a.x),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};}
  else gesture=null;
});
canvas.addEventListener('pointermove',e=>{
  if(buildMode.building&&e.pointerType==='mouse'&&!touches.size)buildHover(e.clientX,e.clientY);
  if(mode!=='manager'||!touches.has(e.pointerId))return;
  const t=touches.get(e.pointerId),dx=e.clientX-t.x,dy=e.clientY-t.y;t.x=e.clientX;t.y=e.clientY;
  if(gesture?.kind==='carry'&&carrying){const p=floorPoint(e.clientX,e.clientY);if(p){carrying.mesh.x=Math.max(-7.5,Math.min(7.5,p.x));carrying.mesh.z=Math.max(-7,Math.min(7,p.z));}return;}
  if(gesture?.kind==='one'){
    if(!gesture.moved&&Math.hypot(t.x-t.sx,t.y-t.sy)>TAP_SLOP){gesture.moved=true;clearTimeout(holdTimer);holdTimer=null;}
    if(!gesture.moved)return;
    // Right or middle mouse button (or shift-drag) orbits; everything else pans.
    if(t.button===2||t.button===1||t.shift){mgr.alpha-=dx*.006;mgr.beta=Math.max(mgr.lowerBetaLimit,Math.min(mgr.upperBetaLimit,mgr.beta-dy*.004));}
    else panBy(dx,dy);
  }else if(gesture?.kind==='two'&&touches.size===2){
    const [a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,ang=Math.atan2(b.y-a.y,b.x-a.x),cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
    zoomBy(gesture.d/d);let da=ang-gesture.ang;da=Math.atan2(Math.sin(da),Math.cos(da));mgr.alpha-=da;panBy(cx-gesture.cx,cy-gesture.cy);
    gesture.d=d;gesture.ang=ang;gesture.cx=cx;gesture.cy=cy;
  }
  updateCutaway();
});
function endTouch(e){
  if(!touches.has(e.pointerId))return;
  if(e.type!=='pointerup'){cancelManagerGesture();return;}
  const t=touches.get(e.pointerId);touches.delete(e.pointerId);clearTimeout(holdTimer);holdTimer=null;
  if(gesture?.kind==='carry'&&carrying){endCarry(e.clientX,e.clientY);if(touches.size===0)gesture=null;return;}
  if(e.type==='pointerup'&&gesture?.kind==='one'&&!gesture.moved&&performance.now()-t.t<600&&t.button===0){if(buildMode.building)buildTapAt(e.clientX,e.clientY);else pickAt(e.clientX,e.clientY);}
  // Lifting one finger of a pinch must not turn the other finger into a tap.
  if(touches.size===0)gesture=null;else if(gesture)gesture={kind:'one',moved:true};
}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,endTouch);
canvas.addEventListener('wheel',e=>{if(mode!=='manager')return;e.preventDefault();zoomBy(1+Math.max(-.3,Math.min(.3,e.deltaY*.0012)));updateCutaway();},{passive:false});
canvas.addEventListener('contextmenu',e=>{if(mode==='manager')e.preventDefault();});
function managerHint(){
  if(userPaused)return 'Paused. Tap Play to keep going.';
  const h=head(),help=S.shoppers.find(x=>x.state==='waiting-help');
  const sv=S.register.serving;
  if(sv)return 'Pip is serving '+(shopperById(S,sv.shopper)?.name??'a customer')+'…'+(S.queue.length>1?' ('+(S.queue.length-1)+' more in line)':'');
  if(h&&S.register.auto)return h.name+' is walking up to Pip at the register.';
  if(h)return h.name+' is ready to pay! Tap the register to serve.'+(S.queue.length>1?' ('+S.queue.length+' in line)':'');
  if(help)return help.name+' needs help: tap the '+products[help.todo[0]].name.toLowerCase()+' shelf.';
  if(S.shoppers.length)return 'Shoppers are filling their baskets. Tap one to see what they want.';
  return S.dayDone?'Shop closed! Great work today.':'Your next customer is on the way…';
}

function held(k){return keys.has(k)||[...pressedPointers.values()].includes(k);}
function playCharacter(c,pose,speed=1){
  // People always walk with their legs, even with Reduce motion on: a person gliding in a
  // frozen pose looked broken (Luke's Mac has Reduce motion on). Reduce motion still calms
  // the extras: waves and work gestures become a still idle, and the camera never bobs.
  const calm=reduceMotion&&pose!=='walk'&&pose!=='carryWalk';
  const next=c.clips[calm?'idle':pose]||c.clips.idle;
  if(!next)return;
  if(next!==c.clip){
    c.clip?.stop();
    c.clip=next;
    next.start(true,speed);
  }else if(Math.abs(next.speedRatio-speed)>.01)next.speedRatio=speed; // keep the stride going, just faster or slower
}
// How long someone keeps their walk cycle after their last step in the simulation. People move
// in 0.1 s game steps, so without this they flickered between walking and standing every few
// frames, and the walk clip restarted before a single stride finished.
const WALK_GRACE=.3;
const BUBBLE_BIG=2;
// Walk clip playback rate at normal walking pace, so feet do not slide on the floor.
const STRIDE=1.8;
// Each customer mesh follows its walker in the simulation (which moves in 0.1 s steps),
// gliding to smooth the motion. After the walker leaves through the door, the mesh
// takes a few more steps outside and disappears.
function animCustomer(c,dt,realDt=dt){
  // Speech bubbles read from above: twice the size in manager view (playtest: too small to read).
  {const big=mode==='manager'?BUBBLE_BIG:1;if(c.bubble.scaling.x!==big){c.bubble.scaling.setAll(big);c.bubble.position.y=2.32+(big-1)*.3;}}
  // Picked up by the Helping Hand: dangle above the floor and wiggle.
  if(c.carried){c.root.position.set(c.x,.75,c.z);if(c.model){playCharacter(c,'wave');return;}c.phase=(c.phase||0)+dt*14;c.legs[0].rotation.x=Math.sin(c.phase)*.6;c.legs[1].rotation.x=-Math.sin(c.phase)*.6;return;}
  const w=S.walkers.find(x=>x.id===c.walkerId);
  let tx,tz,state;
  if(w){tx=w.x;tz=w.z;state=w.state;c.simState=state;}
  else{tx=DOOR.x;tz=c.kid?-9:-7.9;state='leave';c.simState='gone';if(Math.hypot(c.x-tx,c.z-tz)<.05){c.state='gone';return;}}
  // Walking comes from the simulation: did this person's walker move since the last frame?
  if(c.simX===undefined||Math.abs(tx-c.simX)>1e-4||Math.abs(tz-c.simZ)>1e-4){
    if(c.simX!==undefined)c.walkFor=WALK_GRACE;
    c.prevX=c.simX??tx;c.prevZ=c.simZ??tz;c.simX=tx;c.simZ=tz;c.simT=S.time;
  }else{
    c.walkFor=Math.max(0,(c.walkFor||0)-realDt);
    if(S.time-(c.simT??0)>=simClock.step-1e-6){c.prevX=tx;c.prevZ=tz;}
  }
  // Draw people between their last two simulation positions, by how far the clock is into the
  // next 0.1 s step, so they move smoothly at any frame rate.
  if(w&&c.prevX!==undefined&&Math.hypot(tx-c.prevX,tz-c.prevZ)<1){const a=Math.min(1,Math.max(0,simClock.carry/simClock.step));tx=c.prevX+(tx-c.prevX)*a;tz=c.prevZ+(tz-c.prevZ)*a;}
  const pace=WALK_SPEED*simClock.speed*(w?.speed||1);
  const moved=movePerson(c,tx,tz,pace,realDt,c.walkFor>0?undefined:w?.heading);
  const walking=c.walkFor>0||moved;
  c.root.position.set(c.x,0,c.z);
  if(c.model){
    // Legs first: anyone moving walks; a clerk with a box uses the carrying walk.
    const pose=walking?(c.workPose==='carry'&&c.clips.carryWalk?'carryWalk':'walk'):c.workPose==='carry'?'carry':c.wave>0?'wave':c.workPose||'idle';
    // The walk clip's stride matches walking pace (faster at 2×).
    playCharacter(c,pose,walking?STRIDE*pace/WALK_SPEED:1);
    c.wave=Math.max(0,c.wave-dt);
    updateKid(c,realDt,pace,playCharacter,STRIDE*pace/WALK_SPEED);
    return;
  }
  c.phase=(c.phase||0)+dt*(walking?9*pace/WALK_SPEED:1.8);
  const swing=walking?Math.sin(c.phase)*.55:0;
  c.legs[0].rotation.x=swing;c.legs[1].rotation.x=-swing;
  c.arms[0].rotation.x=-swing*.8;c.arms[1].rotation.x=swing*.8;
  c.body.position.y=reduceMotion?0:walking?Math.abs(Math.sin(c.phase))*.04:Math.sin(c.phase)*.012;
  if(c.wave>0){c.wave-=dt;c.arms[1].rotation.z=2.5+Math.sin(clock*14)*.35;}else c.arms[1].rotation.z=.15;
}
let moodTimer=0;
function tick(){
  // dt drives animation (capped so nothing jumps); realDt lets the simulation and the
  // people following it keep real-time pace on slow devices (the clock caps catch-up).
  const realDt=Math.min(engine.getDeltaTime()/1000,CATCH_UP),dt=Math.min(realDt,.10);clock+=dt;
  // Customers, doors and decorations keep moving even while a panel is open.
  stepTween(realDt);
  if(document.hidden)return;
  if(S.dayDone&&!S.closed&&performance.now()>=closingAt&&!modalOpen()&&!buildMode.building){
    closingAt=Infinity;endDay();return;
  }

  for(const [id,m] of people){animCustomer(m,dt,realDt);if(m.state==='gone'){disposeCustomer(m);people.delete(id);}}
  if(selected?.kind==='customer'){const m=people.get(selected.walker);if(m)selRing.position.set(m.x,.04,m.z);}
  if(selected?.kind==='register'&&S.register.serving&&mode==='manager'){const f=document.querySelector('.serve-progress i');if(f)f.style.transform='scaleX('+(1-S.register.serving.remaining/S.register.serving.duration).toFixed(3)+')';}
  syncStaffMeshes();
  if(selected?.kind==='staff'){const w=workerById(S,selected.id);const m=w&&people.get(w.walker);if(m)selRing.position.set(m.x,.04,m.z);}
  const near=[...people.values()].some(c=>Math.hypot(c.x-DOOR.x,c.z-DOOR.z)<1.5)||(cam.position.z<-5.9&&Math.abs(cam.position.x)<1.6);
  for(const d of doors){d.open+=((near?1:0)-d.open)*Math.min(1,dt*6);d.mesh.position.x=d.side*(.55+.98*d.open);}
  if(!reduceMotion){
    whale.rotation.y+=dt*.16;whale.position.y=3.05+Math.sin(clock*.8)*.05;whale.rotation.z=Math.sin(clock*.6)*.05;
    waveTex.uOffset=(waveTex.uOffset+dt*.03)%1;
    if(decor.aquarium)for(const f of decor.aquarium.fish){const a=clock*f.speed+f.phase;f.node.position.set(decor.aquarium.x+Math.sin(a*1.3)*.22,f.h+Math.sin(a*2)*.05,decor.aquarium.z+Math.cos(a)*.72);f.node.rotation.y=Math.atan2(Math.sin(a)*.72,Math.cos(a*1.3)*.286);}
    if(decor.bunting){const k=.75+Math.sin(clock*3)*.25;decor.bunting.bulbMat.emissiveColor.set(k,k*.88,k*.45);}
  }
  if(decor.bell){decor.bell.rotation.z=near&&!reduceMotion?Math.sin(clock*18)*.3:decor.bell.rotation.z*.9;}
  if(orders.deliveryPile&&performance.now()>orders.deliveryUntil){orders.deliveryPile.dispose();orders.deliveryPile=null;}
  if(!reduceMotion)for(const t of stockTags.values())if(t.plane.isEnabled()){const k=t.low?1+Math.sin(performance.now()/260)*.07:1;t.plane.scaling.set(k,k,1);}
  if(!$('possess-chip').hidden!==(mode==='walk'&&!!S.possessed))updateToggle();
  updateClock(realDt);daylight.update(decorKit.clockShown);
  if(simClock.paused||document.querySelector('dialog[open]'))return;
  // The simulation advances in fixed steps, whatever the frame rate.
  // In first person the player is a body in the shop too: customers walk around them.
  const possessed=mode==='walk'&&S.possessed?{x:cam.position.x,z:cam.position.z,heading:cam.rotation.y}:null;
  const bodies=mode==='walk'&&!possessed?[{id:'player',x:cam.position.x,z:cam.position.z}]:[];
  if(!userPaused)advanceClock(simClock,realDt,step=>{for(const e of Cmd.tick(S,step,{people:bodies,possessed}).events)onEvent(e);});
  if(navDebug)drawNavDebug();
  moodTimer-=dt;if(moodTimer<=0){moodTimer=.25;updateMood();}
  if(mode==='manager'){
    // Arrow keys and WASD pan the overhead camera.
    const f=Number(held('w')||held('arrowup'))-Number(held('s')||held('arrowdown')),r=Number(held('d')||held('arrowright'))-Number(held('a')||held('arrowleft'));
    if(f||r){panBy(-r*dt*420,-f*dt*420);updateCutaway();}
    if(performance.now()>feedbackUntil)hint(managerHint(),validOrder());
    $('action-text').textContent=validOrder()?'Serve':'Interact';
    return;
  }
  if(!S.checkout?.open){
    const f=Number(held('w')||held('arrowup'))-Number(held('s')||held('arrowdown'))+joyY;
    const r=Number(held('d')||held('arrowright'))-Number(held('a')||held('arrowleft'))+joyX;
    const w=me(),boost=(owned.has('sneakers')?1.3:1)*(w?walkSpeedOf(S,w)*POSSESS_BOOST:1);
    const norm=Math.max(1,Math.hypot(f,r)),speed=(held('shift')?4.2:(touchMode.matches?3.1:2.9))*boost,t=cam.rotation.y;
    const tx=(Math.sin(t)*f+Math.cos(t)*r)*speed/norm,tz=(Math.cos(t)*f-Math.sin(t)*r)*speed/norm;
    const ease=1-Math.exp(-dt*(touchMode.matches?30:18));vx+=(tx-vx)*ease;vz+=(tz-vz)*ease;
    if(!f&&!r&&Math.hypot(vx,vz)<.015){vx=0;vz=0;}
    move(vx*dt,vz*dt);
    const moving=Math.min(1,Math.hypot(vx,vz)/2.9);
    cam.position.y=EYE+(reduceMotion||touchMode.matches?0:Math.sin(clock*10)*.013*moving);
    avatarShoes.position.set(cam.position.x,0,cam.position.z);avatarShoes.rotation.y=t;
    for(let i=0;i<feet.length;i++)feet[i].position.z=reduceMotion?0:Math.sin(clock*10+i*Math.PI)*.09*moving;
    grabTime=Math.max(0,grabTime-dt);
    hand.position.y=-.30+(reduceMotion?0:Math.sin(clock*10+.7)*.012*moving)+grabTime*.38;
    hand.position.z=.54+grabTime*.40;hand.rotation.x=-grabTime*.35;
    target=nearest();
    const checking=atCheckout()&&validOrder()&&canRegister();
    reticle.setEnabled(!!target&&!checking);
    if(target&&!checking){reticle.position.set(target.mesh.position.x,target.mesh.position.y+.015,target.mesh.position.z);reticle.scaling.setAll(1+Math.sin(clock*6)*.08);}
    if(performance.now()>feedbackUntil||(checking&&validOrder())){
      const box=S.hands,shelf=box&&nearShelf();
      if(box){const n=products[box.product].name;if(shelf&&shelf.product===box.product){hint('Interact to put '+box.qty+' '+n+' on the shelf',true);$('action-text').textContent='Stock';}else hint('Carrying '+box.qty+' '+n+'. Take the box to the '+n+' shelf.');}
      else if(atStoreroom()){hint('Storeroom: interact to grab a box for the emptiest shelf',true);$('action-text').textContent='Grab box';}
      else if(!S.shoppers.length){hint(S.dayDone?'Shop closed! Great work today.':'Your next customer is on the way…');$('action-text').textContent='Interact';}
      else if(checking){hint('Checkout ready! Serve '+head().name+': interact to pay.',true);$('action-text').textContent='Checkout';}
      else if(target){hint(target.p.name+' · '+money(priceOf(S,target.slot.product))+' · Interact to collect',true);$('action-text').textContent='Pick up';}
      else if(validOrder()){hint(head().name+' is ready to pay! Head to the checkout near the front.');$('action-text').textContent='Interact';}
      else{const h=S.shoppers.find(isHelpable);hint(h?'Help '+h.name+': find '+h.todo.map(i=>products[i].emoji).join(' ')+' · drag to look':'Shoppers are busy shopping · drag to look');$('action-text').textContent='Interact';}
    }
  }
}
// Automated tests keep the full picture, so a slow frame cannot hide (?quality tries it there).
const quality=navigator.webdriver&&!params.has('quality')?null:createQuality();
function resize(){const dpr=(quality?.scale??1)*(touchMode.matches?1:Math.max(1,Math.min(1.4,window.devicePixelRatio||1)));engine.setHardwareScalingLevel(1/dpr);engine.resize();cam.fov=canvas.clientWidth<canvas.clientHeight?(touchMode.matches?1.48:1.24):1.12;const portrait=canvas.clientWidth<canvas.clientHeight;mgr.fovMode=portrait?B.Camera.FOVMODE_HORIZONTAL_FIXED:B.Camera.FOVMODE_VERTICAL_FIXED;mgr.fov=portrait?1.25:.9;}
window.addEventListener('resize',()=>{clearInput();resize();});resize();
// Automated tests run without the guide unless they ask for it (?guide=replay).
if(params.get('guide')==='skip'||(navigator.webdriver&&!params.has('guide')&&!loaded.progress?.guide))Cmd.skipGuide(S);if(params.get('guide')==='replay')Cmd.replayGuide(S);
// Use a guide link once: reloading the page must not start the lessons again.
if(noStorage)setTimeout(()=>toast('This browser is not saving your shop. Open Settings and save a shop postcard before you go.',5000),2500);
if(params.has('guide')){persist();try{const u=new URL(location.href);u.searchParams.delete('guide');history.replaceState(null,'',u);}catch(_){}}
// Load the curated models first (bounded), so shelves start with them. Any failure keeps the drawn shapes.
if(params.get('assets')!=='off'){try{
  const r=await Promise.race([fetch('/assets/manifest.json'),new Promise((_,no)=>setTimeout(()=>no(new Error('manifest timeout')),5000))]);
  if(!r.ok)throw new Error('manifest '+r.status);
  assets=createAssets(B,scene,await r.json());
  const {products,characters,fixtures}=assets.manifest;
  await assets.preload([...new Set([...Object.values(products||{}),...Object.values(characters||{}).flat(),...Object.values(fixtures||{})])],8000);
}catch(e){console.warn('Drawing the shop without curated models: '+(e?.message||e));}}
buildRegister();
const cornerDisplay=node('corner display',-7,0,6.5);
if(fixtureModel('fruit-display',cornerDisplay))backCornerPlant.setEnabled(false);else cornerDisplay.dispose();
syncPlots();syncFixtures();applyUpgrades();loadDecor();centerCamera();useCamera(mgr);document.body.dataset.mode='manager';arms.setEnabled(false);avatarShoes.setEnabled(false);updateCutaway();refresh();
if(S.day>1)toast('Welcome back! Day '+S.day+': serve '+dayGoal(S)+' customers.',2600);
else toast('Welcome, manager! Your first shoppers will ask for help. Tap Walk in any time to step inside.',3200);

function closeOverlay(overlay){
  if(overlay.id==='panel'&&!$('close').disabled)close();
  else if(overlay.id==='order-panel')closeOrders();
  else if(overlay.id==='staff-panel')closeStaff();
  else if(overlay.id==='day-panel')dayEnd.toggleReport();
  else if(overlay.id==='save-notice')$('save-keep').click();
}
for(const id of overlayIds){
  const overlay=$(id);
  overlay.querySelector('.menu-close').onclick=()=>closeOverlay(overlay);
}
let focusedOverlay=null;
const overlayOrigins=new Map();
function syncOverlay(){
  const overlay=activeOverlay();
  if(overlay===focusedOverlay)return;
  const last=focusedOverlay;
  focusedOverlay=overlay;
  if(overlay&&!overlayOrigins.has(overlay))overlayOrigins.set(overlay,document.activeElement);
  for(const el of document.body.children)el.inert=!!overlay&&el!==overlay;
  const origin=last?.hidden&&overlayOrigins.get(last);
  if(overlay)clearInput();
  if(origin?.isConnected&&origin.getClientRects().length&&(!overlay||overlay.contains(origin))){
    origin.focus({preventScroll:true});
  }else if(overlay){
    const focusTarget=overlay.id==='panel'&&!touchMode.matches?$('answer'):overlay.querySelector('h2');
    if(focusTarget){focusTarget.tabIndex=focusTarget.tagName==='INPUT'?0:-1;focusTarget.focus({preventScroll:true});}
  }
  if(last?.hidden)overlayOrigins.delete(last);
}
const modalObserver=new MutationObserver(syncOverlay);
for(const id of overlayIds)modalObserver.observe($(id),{attributes:true,attributeFilter:['hidden']});
syncOverlay();

$('build-fixture').onchange=event=>{buildMode.buildSel=event.target.value||null;buildMode.sellConfirm=null;renderBuild();};
const shopDialog=$('shop-dialog');
$('home-link').onclick=event=>{
  // Opening another tab leaves the shop running. Warn only when this visit would end.
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||S.closed)return;
  if(saveAllowed&&!S.today.sales&&!canUndo()&&!S.hands)return;
  event.preventDefault();
  clearInput();
  if(!saveAllowed)$('leave-note').textContent='You are playing without saving. Going home will end this visit.';
  $('leave-dialog').showModal();
};
$('manager-list').onclick=()=>{
  clearInput();
  const list=$('shop-list-items');
  list.replaceChildren();
  const add=(label,selection,icon)=>{
    const button=cardButton(label,()=>{
      shopDialog.close();
      select(selection);
      const action=$('sel-actions').querySelector('button:not(:disabled)');
      (action||$('sel-close')).focus({preventScroll:true});
    });
    if(icon){
      const image=el('span',null,icon);
      image.setAttribute('aria-hidden','true');
      button.prepend(image);
    }
    button.dataset.kind=selection.kind;
    list.append(button);
  };
  add('Register',{kind:'register'});
  add('Storeroom',{kind:'storeroom'});
  for(const f of checkoutsOf(S.layout))add(fixtureLabel(f),{kind:'checkout',fixture:f.id});
  add('Shop rating: '+shellsFor(S.reputation)+' of 5 shells',{kind:'rating'});
  if(!$('stamp-btn').hidden)add('Seaside stamp book',{kind:'stamps'});
  const shelves=S.layout.fixtures.filter(f=>f.product!=null);
  if(shelves.length)list.append(el('h3',null,'Shelves'));
  for(const f of shelves)add(fixtureLabel(f),{kind:'shelf',fixture:f.id},products[f.product].emoji);
  const team=S.staff.filter(w=>w.status!=='leaving');
  if(team.length)list.append(el('h3',null,'Your team'));
  for(const w of team)add(w.name+' · '+ROLES[w.role].name+(w.station==='register'?' · At register':w.station?' · Checkout '+laneNo(w.station):''),{kind:'staff',id:w.id});
  const shoppers=S.shoppers.filter(s=>s.state!=='leaving');
  if(shoppers.length)list.append(el('h3',null,'Shopping now'));
  for(const shopper of shoppers)add(shopper.name,{kind:'customer',walker:shopper.walker});
  const plots=PLOT_IDS.filter(p=>!S.layout.plots.includes(p));
  if(plots.length)list.append(el('h3',null,'Grow your shop'));
  for(const plot of plots)add(PLOTS[plot].name,{kind:'plot',plot});
  list.append(cardButton('Your guide · '+S.guide.name,()=>{shopDialog.close();editGuide();}));
  shopDialog.showModal();
  shopDialog.scrollTop=0;
};
const settings=setupSettings(prefs=>{
  soundOn=!prefs.mute;
  reduceMotion=prefs.motion||motionPreference.matches;
  $('sound').setAttribute('aria-pressed',String(soundOn));
  $('sound').title=soundOn?'Mute sounds':'Turn sounds on';
  if(!soundOn)audio?.suspend().catch(()=>{});
  if(document.querySelector('dialog[open]'))clearInput();
  // The drawn look (issue #53), unless the player chose the classic look (or ?look=classic).
  drawnLook.set(!prefs.classic&&params.get('look')!=='classic');
});
motionPreference.addEventListener('change',()=>{reduceMotion=motionPreference.matches||document.body.hasAttribute('data-setting-motion');});
function unlockAudio(event){
  if(!event.isTrusted)return;
  audioUnlocked=true;
  for(const type of ['pointerdown','keydown'])window.removeEventListener(type,unlockAudio,true);
}
for(const type of ['pointerdown','keydown'])window.addEventListener(type,unlockAudio,true);
$('sound').onclick=()=>{settings.toggleMute();if(soundOn)tone();};

scene.onBeforeRenderObservable.add(tick);
scene.executeWhenReady(()=>{$('loading').hidden=true;
  // Once after an update, a returning player sees what's new (automated tests only when they ask with ?news).
  try{if((!navigator.webdriver||params.has('news'))&&$('save-notice').hidden&&shouldShow(storage,{hasSave:!!loaded.progress}))showWhatsNew();}catch(_){}
});
let lastFrame=0;
engine.runRenderLoop(()=>{scene.render();const now=performance.now();if(lastFrame&&quality?.frame(now-lastFrame))resize();lastFrame=now;});
canvas.addEventListener('webglcontextlost',()=>fail('Graphics paused. Reload the page to reopen the shop.'));
})();
