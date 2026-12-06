import { objectiveText, checkoutsOf, laneSpots, laneCashier, staffLimit, MAX_EXTRA_CHECKOUTS, QUESTIONS, REQUIRED_QUESTIONS, STRENGTHS, PAY, answerOf, nextPayday, WALK_SPEED, snapToGrid, cellSizeOf, BUILD_GRID, PRODUCTS, UPGRADES, money, SHELVES, FREEZER, DOOR, gridFor, cellCenter, COLS, ROWS, shelfSlots, freezerSlots, createState, dayGoal, orderComplete, basketProducts, focusShopper, shopperById, takenSlots, isHelpable, ROLES, TRAITS, STAFF_LIMIT, workerById, registerWorker, countOf, slotById, progressOf, commands as Cmd, createClock, advanceClock, loadProgress, saveProgress, resetProgress,walkSpeedOf,POSSESS_BOOST,priceOf,priceRange,reactionTo,REACTION,PRICE_STEP,wagesSoFar,dailyWage,WAGE_PER_MINUTE,itemPrice,currentObjective,toolShown,GUIDE_COLORS,GUIDE_HATS,shellsFor,modifiers,REP_WEIGHTS,decorCount,STAFF_DOOR,STORE_SPOT,STORE_REACH,ALERT_AT,fixtures,fixtureById,fixtureForProduct,stockOf,shelfPorts,slotsOfFixture,fixtureRect,sizeOf,FIXTURE_KINDS,BUILDABLE,RESERVED,FLOOR,PLOTS,PLOT_IDS,WORLD,onFloor,DECOR,decorShown,floorBounds,wallSegments,SUPPLIER,DELIVERY_TIME,caseCost,marginOf,suggestions,incomingUnits,openOrders,spendable,AUTO_DEFAULT,MAX_CASES_PER_LINE} from './sim/index.js';
import { setupSettings } from './settings.js';
import { createAssets } from './render/assets.js';
import { setupLook } from './render/look.js';
import { shouldShow, showWhatsNew } from './whats-new.js';
(async () => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game');
function fail(message) { $('loading').hidden = true; $('error').hidden = false; $('error').textContent = message; }
if (!window.BABYLON) { fail('The 3D engine could not load. Check your internet connection and refresh.'); return; }
const B = BABYLON, V = B.Vector3, C = B.Color3;
let engine;
try { engine = new B.Engine(canvas, true, { preserveDrawingBuffer:false, stencil:true, adaptToDeviceRatio:false }); }
catch (e) { fail('This browser could not start 3D graphics. Try a newer browser or another device.'); return; }
const scene = new B.Scene(engine);
scene.clearColor = new B.Color4(.73,.87,.89,1);
scene.ambientColor = new C(.55,.58,.60);
// The drawn look (issue #53) must be set up before any material is made (see render/look.js).
const drawnLook=setupLook(B,scene,()=>[cam,mgr]);
const cam = new B.UniversalCamera('player',new V(1,1.65,-5.8),scene);
cam.rotation.set(0,0,0); cam.minZ=.04; cam.maxZ=70; cam.fov=1.12; cam.inertia=0; cam.inputs.clear();
scene.activeCamera=cam;
// Layer 0x10000000 is only seen from inside the shop (the ceiling, lights and mobile hide in manager view).
const WALK_ONLY=0x10000000;cam.layerMask=0x1FFFFFFF;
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
const materials = {};
function material(name,hex,opts={}) {
  if(materials[name])return materials[name];
  const m = new B.StandardMaterial(name,scene);
  m.diffuseColor=C.FromHexString(hex);m.specularColor=new C(.08,.08,.08);
  if(opts.emissive)m.emissiveColor=C.FromHexString(opts.emissive);
  if(opts.alpha!==undefined)m.alpha=opts.alpha;
  if(opts.unlit)m.disableLighting=true;
  materials[name]=m;return m;
}
const M = {
  cream:material('cream','#F5E9CF'),white:material('white','#FFF9EF'),wall:material('wall','#B9D9D0'),
  teal:material('teal','#318C87'),deep:material('deep teal','#216361'),wood:material('birch','#D7AD78'),
  edge:material('wood edge','#B98854'),dark:material('charcoal','#35464A'),metal:material('metal','#8DA9AB'),
  red:material('apple red','#E96B5D'),green:material('leaf','#639C52'),yellow:material('banana','#F9D05D'),
  bread:material('bread','#D88B47'),breadLight:material('bread crumb','#FFE0A1'),blue:material('milk blue','#70B8D8'),
  gold:material('warm gold','#F6C968'),skin:material('skin','#C88D64'),skin2:material('skin light','#E8B88F'),
  hair:material('hair','#604B3E'),pants:material('denim','#476878'),shoe:material('sneakers','#F3F4E9'),
  coral:material('coral','#E88976'),plant:material('plant','#558F70'),lamp:material('lamp','#FFF5D7',{emissive:'#BBAF89'}),
  pink:material('strawberry','#F4A6C0'),mint:material('mint','#A8E6CF'),navy:material('navy','#2E4A7A'),straw:material('straw hat','#E9C98B'),
  glass:material('glass','#A7D5DA',{alpha:.23}),shadow:material('contact shadow','#485C55',{alpha:.14,unlit:true})
};
function mesh(name,shape,options,x,y,z,m,parent=null){
  const o=B.MeshBuilder[shape](name,options,scene); if(parent)o.parent=parent;o.position.set(x,y,z);o.material=m;
  o.isPickable=false;return o;
}
function box(n,x,y,z,w,h,d,m,p=null){return mesh(n,'CreateBox',{width:w,height:h,depth:d},x,y,z,m,p);}
function sphere(n,x,y,z,sx,sy,sz,m,p=null){const o=mesh(n,'CreateSphere',{diameter:1,segments:10},x,y,z,m,p);o.scaling.set(sx,sy,sz);return o;}
function cylinder(n,x,y,z,top,bottom,h,m,p=null,tess=14){return mesh(n,'CreateCylinder',{diameterTop:top,diameterBottom:bottom,height:h,tessellation:tess},x,y,z,m,p);}
function node(n,x=0,y=0,z=0,parent=null){const o=new B.TransformNode(n,scene);if(parent)o.parent=parent;o.position.set(x,y,z);return o;}
// Blocking footprints come from the shared layout (public/sim/layout.js), so the player,
// the navigation grid and future build mode always agree. Scene code only draws.
function obstacle(){}
function shadow(x,z,w,d,y=.015){const o=cylinder('soft contact',x,y,z,1,1,.006,M.shadow,null,24);o.scaling.set(w,1,d);return o;}
function texMaterial(name,w,h,draw,emissive=false){
  const texture=new B.DynamicTexture(name,{width:w,height:h},scene,false);const ctx=texture.getContext();draw(ctx,w,h);texture.update();
  const m=new B.StandardMaterial(name+' mat',scene);m.diffuseTexture=texture;m.specularColor=C.Black();
  if(emissive){m.emissiveTexture=texture;m.emissiveColor=C.White();m.disableLighting=true;}
  return {texture,material:m};
}
function artMaterial(name,url){const m=new B.StandardMaterial(name,scene);m.diffuseTexture=new B.Texture(url,scene,false,true);m.specularColor=new C(.05,.05,.05);m.emissiveColor=new C(.12,.12,.12);return m;}
// Draw text that always fits its box (issue: speech bubble text ran past the edges).
// Tries one line, shrinking the font down to `min`; then two lines; then cuts it short with "…".
function fitText(ctx,text,cx,cy,maxW,maxH,max=58,min=26,{lines:maxLines=2,font='bold {px}px sans-serif'}={}){
  const set=px=>{ctx.font=font.replace('{px}',px);};
  const fits=(ls,px)=>{set(px);return ls.every(l=>ctx.measureText(l).width<=maxW)&&ls.length*px*1.12<=maxH;};
  const draw=(ls,px)=>{set(px);const lh=px*1.08;ls.forEach((l,i)=>ctx.fillText(l,cx,cy+(i-(ls.length-1)/2)*lh));return {px,lines:ls,widths:ls.map(l=>ctx.measureText(l).width)};};
  for(let px=max;px>=min;px-=2)if(fits([text],px))return draw([text],px);
  const words=String(text).split(' ');
  if(maxLines>1&&words.length>1){
    // Split where the two lines come out most even.
    let best=null;for(let i=1;i<words.length;i++){const ls=[words.slice(0,i).join(' '),words.slice(i).join(' ')];set(min);const w=Math.max(...ls.map(l=>ctx.measureText(l).width));if(!best||w<best.w)best={ls,w};}
    for(let px=Math.min(max,Math.floor(maxH/2.3));px>=min;px-=2)if(fits(best.ls,px))return draw(best.ls,px);
  }
  set(min);let s=String(text);while(s.length>1&&ctx.measureText(s+'…').width>maxW)s=s.slice(0,-1);
  return draw([s.trimEnd()+'…'],min);
}
function panel(n,x,y,z,w,h,m,rotation=0,parent=null){
  const o=mesh(n,'CreatePlane',{width:w,height:h},x,y,z,m,parent);o.rotation.y=rotation;return o;
}
function sign(n,label,sub,x,y,z,w,h,rotation=0,theme='#216361',parent=null){
  const tm=texMaterial(n,768,192,(ctx,W,H)=>{
    ctx.fillStyle=theme;ctx.fillRect(0,0,W,H);ctx.strokeStyle='#f9df94';ctx.lineWidth=5;ctx.strokeRect(9,9,W-18,H-18);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff9e9';
    fitText(ctx,label,W/2,sub?76:96,W-60,sub?100:150,58,30);
    if(sub){ctx.fillStyle='#f9df94';fitText(ctx,sub,W/2,136,W-60,40,30,20,{lines:1});}
  },true);
  return panel(n,x,y,z,w,h,tm.material,rotation,parent);
}
// Coastal market interior: a tiled floor, wainscoting, warm wood and a high, light ceiling.
const drawTiles=(ctx,W,H)=>{
  // New rooms: the same warm tiles with a little colour variation in each (art pass).
  const r=(seed=>()=>{seed=(seed*48271)%2147483647;return (seed-1)/2147483646;})(7);
  ctx.fillStyle='#d9c9a8';ctx.fillRect(0,0,W,H);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){const t=(r()-.5)*10,b=(i+j)%2===0?[246,235,212]:[232,220,196];ctx.fillStyle=`rgb(${b[0]+t},${b[1]+t*.9},${b[2]+t*.7})`;ctx.fillRect(i*128+3,j*128+3,122,122);
    const g=ctx.createLinearGradient(i*128,j*128,(i+1)*128,(j+1)*128);g.addColorStop(0,'rgba(255,255,255,.18)');g.addColorStop(.5,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(i*128+3,j*128+3,122,122);}
  ctx.strokeStyle='rgba(120,95,70,.10)';ctx.lineCap='round';for(let k=0;k<14;k++){const x=r()*W,y=r()*H,l=8+r()*24,a=r()*Math.PI;ctx.lineWidth=2+r()*2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);ctx.stroke();}
};
// The main floor is painted once for the whole shop (64 px a metre), so no two tiles match: each tile
// gets its own warm tint, grout lines and the odd scuff; sunlight from the windows and a soft shade
// along the walls are painted in (art pass: the floor was one flat repeating checkerboard).
const rnd=(seed=>()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;})(20261206);
const drawShopFloor=(ctx,W,H)=>{
  const px=W/16; // metres to pixels; the canvas top is the front of the shop (z=-7.5)
  const X=x=>(x+8)*px,Z=z=>(z+7.5)*px;
  ctx.fillStyle='#d9c9a8';ctx.fillRect(0,0,W,H);
  for(let i=0;i<16;i++)for(let j=0;j<15;j++){
    const light=(i+j)%2===0,t=(rnd()-.5)*10;
    const base=light?[246,235,212]:[232,220,196];
    ctx.fillStyle=`rgb(${base[0]+t},${base[1]+t*.9},${base[2]+t*.7})`;ctx.fillRect(i*px+1.5,j*px+1.5,px-3,px-3);
    // a soft highlight on each tile's top-left, like a glazed tile
    const g=ctx.createLinearGradient(i*px,j*px,(i+1)*px,(j+1)*px);g.addColorStop(0,'rgba(255,255,255,.18)');g.addColorStop(.5,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(i*px+1.5,j*px+1.5,px-3,px-3);
  }
  // A few small accent tiles (sea-glass blue) scattered like a pattern a real shop might have.
  for(let k=0;k<14;k++){const i=Math.floor(rnd()*16),j=Math.floor(rnd()*15);ctx.fillStyle='rgba(120,190,190,.22)';ctx.fillRect(i*px+1.5,j*px+1.5,px-3,px-3);}
  // Scuffs where feet go.
  ctx.strokeStyle='rgba(120,95,70,.10)';ctx.lineCap='round';
  for(let k=0;k<90;k++){const x=rnd()*W,y=rnd()*H,l=4+rnd()*14,a=rnd()*Math.PI;ctx.lineWidth=1+rnd()*2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);ctx.stroke();}
  // Sunlight through the back windows and the right-hand windows.
  const sunPatch=(x,z,w,d,rot=0)=>{ctx.save();ctx.translate(X(x),Z(z));ctx.rotate(rot);const g=ctx.createRadialGradient(0,0,0,0,0,Math.max(w,d)*px*.6);g.addColorStop(0,'rgba(255,236,180,.42)');g.addColorStop(1,'rgba(255,236,180,0)');ctx.fillStyle=g;ctx.scale(w/Math.max(w,d),d/Math.max(w,d));ctx.beginPath();ctx.arc(0,0,Math.max(w,d)*px*.6,0,Math.PI*2);ctx.fill();ctx.restore();};
  for(const x of [-5.7,5.7])sunPatch(x-.6,5.8,3.4,2.6,-.25);
  for(const z of [-3.8,1.1,5.9])sunPatch(6.4,z+.5,2.6,2.6,.3);
  // Soft shade along the walls and in the corners.
  const edge=(x0,y0,x1,y1,len)=>{const g=ctx.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,'rgba(70,60,45,.22)');g.addColorStop(1,'rgba(70,60,45,0)');ctx.fillStyle=g;return g;};
  edge(0,0,0,.9*px);ctx.fillRect(0,0,W,.9*px);
  edge(0,H,0,H-.9*px);ctx.fillRect(0,H-.9*px,W,.9*px);
  edge(0,0,.9*px,0);ctx.fillRect(0,0,.9*px,H);
  edge(W,0,W-.9*px,0);ctx.fillRect(W-.9*px,0,.9*px,H);
};
const floorTex=texMaterial('floor tiles',1024,960,drawShopFloor);
const floor=mesh('tiled floor','CreateGround',{width:16,height:15,subdivisions:1},0,0,0,floorTex.material);
box('ceiling',0,3.71,0,16,.16,15,material('ceiling','#FFFDF6',{emissive:'#9DB2AE'}));
// Walls: painted planks below the wooden rail, wallpaper above (art pass: the walls were one flat colour).
// The back and front walls have sea-green wallpaper with white stripes and little shells; the side walls
// a warm cream with soft sage stripes. Each texture is 2 m wide and repeats along the wall.
function wallpaper(name,{plank,plankLine,paper,stripe,motif}){
  const t=texMaterial(name,512,512,(ctx,W,H)=>{
    const dado=H*(1-.95/3.65); // the rail is 0.95 m up a 3.65 m wall
    ctx.fillStyle=paper;ctx.fillRect(0,0,W,dado);
    ctx.fillStyle=stripe;for(let x=0;x<W;x+=64)ctx.fillRect(x+22,0,20,dado);
    if(motif){ctx.fillStyle=motif;ctx.font='22px serif';ctx.textAlign='center';for(let r=0;r<6;r++)for(let c=0;c<4;c++)if((r+c)%2===0)ctx.fillText(r%4===0?'✦':'🐚',c*128+(r%2?96:32),40+r*62);}
    ctx.fillStyle=plank;ctx.fillRect(0,dado,W,H-dado);
    ctx.fillStyle=plankLine;for(let x=0;x<W;x+=42)ctx.fillRect(x,dado,3,H-dado);
    const g=ctx.createLinearGradient(0,dado,0,H);g.addColorStop(0,'rgba(255,255,255,.12)');g.addColorStop(1,'rgba(0,0,0,.10)');ctx.fillStyle=g;ctx.fillRect(0,dado,W,H-dado);
  });
  t.texture.wrapU=B.Texture.WRAP_ADDRESSMODE;return t;
}
const PAPERS={sea:{plank:'#7fb8b0',plankLine:'#679f98',paper:'#bfe0d6',stripe:'#d3ebe3',motif:'rgba(255,255,255,.55)'},cream:{plank:'#9cc7bf',plankLine:'#84b1a9',paper:'#f6ecd8',stripe:'#e7ead3',motif:null}};
const seaPaper=wallpaper('sea wallpaper',PAPERS.sea);seaPaper.texture.uScale=8;
const creamPaper=wallpaper('cream wallpaper',PAPERS.cream);creamPaper.texture.uScale=7.5;
box('back wall',0,1.82,7.5,16,3.65,.18,seaPaper.material);
box('front wall',0,1.82,-7.5,16,3.65,.18,seaPaper.material);
box('left wall',-8,1.82,0,.18,3.65,15,creamPaper.material);
box('right wall',8,1.82,0,.18,3.65,15,creamPaper.material);
for(const z of [-7.37,7.37]){box('wall skirting',0,.12,z,16,.24,.12,M.deep);box('wood dado',0,.93,z,16,.12,.1,M.wood);}
for(const x of [-7.87,7.87]){box('wall skirting',x,.12,0,.12,.24,15,M.deep);box('wood dado',x,.93,0,.1,.12,15,M.wood);}
for(const x of [-5.2,0,5.2])for(const z of [-4.4,.0,4.4]){
  box('ceiling beam',x,3.51,z,2.6,.14,.62,M.wood);box('diffuse ceiling light',x,3.42,z,2.36,.09,.43,M.lamp);
}
sign('main brand','SEASIDE GROCERIES','YOUR LITTLE SHOP BY THE SEA',0,2.85,7.38,7.8,1.1);
// Hand-drawn seaside view as a built-in texture, no external art downloads.
const view=texMaterial('ocean view',768,384,(ctx,W,H)=>{
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#94cfe1');g.addColorStop(.56,'#d8eee7');g.addColorStop(1,'#64a7ab');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#fff0bf';ctx.beginPath();ctx.arc(590,75,34,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#6fa6a4';ctx.fillRect(0,220,W,164);ctx.fillStyle='#b5d6c9';
  for(let i=0;i<7;i++){ctx.fillRect((i*139)%W,240+i*19,115,3);}
  ctx.fillStyle='#e5cda4';ctx.beginPath();ctx.moveTo(0,340);ctx.quadraticCurveTo(280,295,470,360);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.fill();
},true);
for(const x of [-5.7,5.7]){
  box('window frame',x,2.05,7.35,3.1,1.68,.12,M.wood);
  panel('window sea view',x,2.05,7.27,2.88,1.46,view.material);
  box('window mullion',x,2.05,7.23,.07,1.46,.07,M.white);box('window sill',x,1.25,7.16,3.3,.13,.42,M.wood);
}
for(const z of [-3.8,1.1,5.9]){
  box('side window frame',7.83,2.04,z,.12,1.52,2.38,M.wood);
  panel('side sea view',7.75,2.04,z,2.15,1.30,view.material,Math.PI/2);
  box('side window sill',7.68,1.25,z,.38,.11,2.5,M.wood);
}
function plant(x,z){const p=node('potted plant',x,0,z);cylinder('pot',0,.24,0,.48,.33,.48,M.coral,p);cylinder('soil',0,.49,0,.40,.40,.025,M.edge,p);for(let i=0;i<6;i++){const a=i*Math.PI/3;const o=sphere('leaf',Math.cos(a)*.19,.75+(i%2)*.14,Math.sin(a)*.19,.19,.64,.12,M.plant,p);o.rotation.z=Math.cos(a)*.5;o.rotation.x=Math.sin(a)*.5;}shadow(x,z,.65,.65);obstacle(x,z,.45,.45);return p;}
const backCornerPlant=plant(-7,6.5);plant(7,6.5);plant(-7,-6.6);
box('entry mat',0,.02,-6.7,3.3,.04,1.0,M.deep);sign('entry sign','WELCOME','FRESH FOOD & FRIENDLY FACES',0,2.58,-7.35,4.4,.75,Math.PI);
const products=PRODUCTS;
// Mia Kingtide art (Luke's own books): Book 1's cover on storybooks, the series logo on T-shirts.
const KINGTIDE={book:artMaterial('kingtide book','/art/kingtide/book1-cover.webp'),tee:artMaterial('kingtide tee','/art/kingtide/tee-print.webp')};
// Curated Kenney models replace the drawn shapes when they load (see docs/assets.md).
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
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#9fd6e6');g.addColorStop(.55,'#e4f3ee');g.addColorStop(.56,'#c9a979');g.addColorStop(1,'#a8845a');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#8f6c45';for(let y=300;y<H;y+=26)ctx.fillRect(0,y,W,3);
  ctx.fillStyle='#fff3c4';ctx.beginPath();ctx.arc(390,90,30,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e96b5d';ctx.fillRect(40,170,10,116);ctx.fillStyle='#f9df94';ctx.beginPath();ctx.moveTo(45,140);ctx.lineTo(120,185);ctx.lineTo(-30,185);ctx.fill();
},true);
panel('door opening',0,1.1,-7.39,2.2,2.2,outside.material,Math.PI);
// Outside (art pass: the shop floated in an empty teal void). Sand all round, the sea to the south and
// west with foam where the waves land, a boardwalk from the front door, dune grass and a few palms.
// One 120 m ground plane, painted at about 9 px a metre; it sits just under the floors and plots.
{
  const before=new Set(scene.meshes);
  const SIZE=120,CX=3,CZ=3;
  const ground=texMaterial('beach',1024,1024,(ctx,W,H)=>{
    const px=W/SIZE,X=x=>(x-CX+SIZE/2)*px,Z=z=>(z-CZ+SIZE/2)*px; // canvas top = south
    ctx.fillStyle='#ecd9ae';ctx.fillRect(0,0,W,H);
    for(let k=0;k<2600;k++){const v=rnd();ctx.fillStyle=v<.5?'rgba(200,170,120,.18)':'rgba(255,248,225,.25)';ctx.fillRect(rnd()*W,rnd()*H,2,2);}
    // The sea: everything south of the beach (the top of this canvas) and west of the dunes, with a wavy shoreline.
    const shore=x=>-15-Math.sin(x*.35)*.9;
    ctx.save();ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(W,0);
    for(let x=63;x>=-57;x-=3)ctx.lineTo(X(x),Z(shore(x)));ctx.closePath();
    const sea=ctx.createLinearGradient(0,Z(-15),0,0);sea.addColorStop(0,'#6fc6c4');sea.addColorStop(.25,'#3f9fae');sea.addColorStop(1,'#2a7c92');ctx.fillStyle=sea;ctx.fill();ctx.restore();
    // The west shore.
    ctx.fillStyle='#3f9fae';ctx.fillRect(0,0,X(-17),H);
    const wet=ctx.createLinearGradient(X(-17),0,X(-13),0);wet.addColorStop(0,'#3f9fae');wet.addColorStop(.4,'#8fd0c8');wet.addColorStop(1,'rgba(236,217,174,0)');ctx.fillStyle=wet;ctx.fillRect(X(-17),0,X(-13)-X(-17),H);
    // Foam lines on the waves.
    ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=3;
    for(const [off,a] of [[0,.85],[2.4,.5],[5.5,.3]]){ctx.globalAlpha=a;ctx.beginPath();for(let x=-57;x<=63;x+=3){const y=Z(shore(x)-off-Math.sin(x*.3+off)*.4);x===-57?ctx.moveTo(X(x),y):ctx.lineTo(X(x),y);}ctx.stroke();}
    ctx.globalAlpha=1;
    // Wet sand along the waterline.
    ctx.strokeStyle='rgba(180,160,120,.35)';ctx.lineWidth=10;ctx.beginPath();for(let x=-57;x<=63;x+=3){const y=Z(shore(x)+.6);x===-57?ctx.moveTo(X(x),y):ctx.lineTo(X(x),y);}ctx.stroke();
    // Soft shade where the shop sits, so it looks set into the sand.
    const g=ctx.createRadialGradient(X(3),Z(3),0,X(3),Z(3),18*px);g.addColorStop(.5,'rgba(120,100,70,.12)');g.addColorStop(1,'rgba(120,100,70,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  });
  const beach=mesh('beach','CreateGround',{width:SIZE,height:SIZE},CX,-.03,CZ,ground.material);beach.isPickable=false;beach.receiveShadows=false;
  // The boardwalk from the front door down to the beach.
  const planks=texMaterial('boardwalk planks',128,512,(ctx,W,H)=>{ctx.fillStyle='#b98b5a';ctx.fillRect(0,0,W,H);for(let y=0;y<H;y+=32){ctx.fillStyle=`rgb(${190+rnd()*20},${142+rnd()*16},${92+rnd()*12})`;ctx.fillRect(0,y+2,W,28);ctx.fillStyle='#8c6440';ctx.fillRect(10,y+14,3,3);ctx.fillRect(W-13,y+14,3,3);}});
  planks.texture.vScale=2.5;planks.texture.wrapV=B.Texture.WRAP_ADDRESSMODE;
  const walk=mesh('boardwalk','CreateGround',{width:3.2,height:8},0,.02,-11.6,planks.material);walk.isPickable=false;
  for(const sx of [-1.7,1.7])for(let z=-8;z>=-15;z-=1.75){cylinder('boardwalk post',sx,.35,z,.16,.18,.7,M.edge);}
  for(const sx of [-1.7,1.7])box('boardwalk rail',sx,.66,-11.5,.08,.08,7,M.wood);
  // Palms and dune grass outside the plots for sale.
  const trunk=material('palm trunk','#a77b52'),frond=material('palm frond','#4f9a5a'),frond2=material('palm frond light','#6db46a'),grass=material('dune grass','#8fae5e');
  const palm=(x,z,h,lean)=>{const r=node('palm',x,0,z);r.rotation.y=rnd()*Math.PI*2;let y=0,dx=0;
    for(let i=0;i<6;i++){const seg=cylinder('palm trunk',dx,y+h/12,0,.26-i*.02,.3-i*.02,h/6+.04,trunk,r,10);seg.rotation.z=-lean*.5;dx+=lean*h/12;y+=h/6;}
    for(let i=0;i<7;i++){const piv=node('frond pivot',dx,y,0,r);piv.rotation.y=i/7*Math.PI*2;piv.rotation.z=-.38-rnd()*.15;sphere('palm frond',.95,0,0,1.9,.07,.45,i%2?frond:frond2,piv);}
    sphere('coconuts',dx,y-.12,0,.32,.22,.32,material('coconut','#6b4b2e'),r);return r;};
  palm(-11,-9.5,4.6,.18);palm(-12.5,-3,5.2,-.12);palm(-11.5,6,4.4,.15);palm(17.5,-9,4.8,-.16);palm(18.5,4,5,.1);palm(5.5,-11.5,4.2,.2);palm(-5.5,-12,4.6,-.18);
  // Dune grass: little tufts of thin blades.
  for(let k=0;k<34;k++){const a=rnd()*Math.PI*2,rr=12+rnd()*7,x=3+Math.cos(a)*rr*1.1,z=3+Math.sin(a)*rr;if(z<-12.5||x<-12)continue;const t=node('dune grass',x,0,z);for(let b=0;b<5;b++){const c=cylinder('grass blade',0,.22,0,0,.07,.45+rnd()*.25,grass,t,4);c.rotation.z=(rnd()-.5)*.7;c.rotation.x=(rnd()-.5)*.7;c.position.x=(rnd()-.5)*.25;c.position.z=(rnd()-.5)*.25;}}
  // Merge the outdoor pieces by material (palms and grass are many small parts) so phones draw them in a few calls.
  const byMat=new Map();for(const m of scene.meshes)if(!before.has(m)&&m.material&&m.getTotalVertices()>0&&m.name!=='beach'){if(!byMat.has(m.material))byMat.set(m.material,[]);byMat.get(m.material).push(m);}
  for(const list of byMat.values())if(list.length>1){for(const m of list)m.computeWorldMatrix(true);const merged=B.Mesh.MergeMeshes(list,true,true);if(merged){merged.isPickable=false;merged.freezeWorldMatrix();merged.name='outside '+merged.material.name;}}
}
// A light sea haze in the distance, the colour of the sky.
scene.fogMode=B.Scene.FOGMODE_LINEAR;scene.fogStart=38;scene.fogEnd=85;scene.fogColor=new C(.73,.87,.89);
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
    const basket=node('checkout basket',6.44,1.19-DROP,-4.35);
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
  const ring=mesh('life ring','CreateTorus',{diameter:.62,thickness:.15,tessellation:24},-7.86,2.35,z,lifeRing);ring.rotation.z=Math.PI/2;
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
    ctx.fillStyle='rgba(22,61,70,.55)';ctx.fillRect(16,16,W-32,H-32);ctx.textAlign='center';ctx.fillStyle='#fff9e9';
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
      const g=mesh('plot floor','CreateGround',{width:w,height:d},cx,0,cz,tm.material);g.isPickable=false;plotParts.push(g);
      const c=box('plot ceiling',cx,3.75,cz,w,.16,d,materials['ceiling']);c.layerMask=WALK_ONLY;c.metadata={shared:true};plotParts.push(c);
    }else{
      const tm=plotSign(plot,id),g=mesh('plot for sale','CreateGround',{width:w-.4,height:d-.4},cx,.02,cz,tm.material);g.isPickable=false;plotParts.push(g);
      const proxy=pickProxy('plot pick',cx,.3,cz,w,.6,d,{kind:'plot',plot:id});plotParts.push(proxy);
    }
  }
  // Outer walls of bought plots (with a window), grouped by side so the dollhouse cutaway still works.
  for(const sg of segs){
    if(sg.plot==='base')continue;
    const len=sg.to-sg.from,mid=(sg.from+sg.to)/2,alongX=sg.side==='front'||sg.side==='back';
    const at=sg.at,inset=sg.side==='right'||sg.side==='back'?-.13:.13;
    const parts=alongX?[box('plot wall',mid,1.82,at,len,3.65,.18,paperFor('sea',len)),box('plot skirting',mid,.12,at+inset,len,.24,.12,M.deep),box('plot dado',mid,.93,at+inset,len,.12,.1,M.wood)]
      :[box('plot wall',at,1.82,mid,.18,3.65,len,paperFor('cream',len)),box('plot skirting',at+inset,.12,mid,.12,.24,len,M.deep),box('plot dado',at+inset,.93,mid,.1,.12,len,M.wood)];
    const win=panel('plot sea view',alongX?mid:at+inset*.9,2.04,alongX?at+inset*.9:mid,2.15,1.3,view.material,alongX?(sg.side==='back'?0:Math.PI):(sg.side==='right'?Math.PI/2:-Math.PI/2));
    win.metadata={shared:true};parts.push(win);
    for(const m of parts){m.isPickable=false;m.metadata={...(m.metadata||{}),at,group:'wall-'+sg.side,shared:true};wallGroups[sg.side].push(m);plotParts.push(m);}
  }
  if(decorReady)dressRooms(segs);
  updateCutaway();
}
// ---- Fixtures from the shop layout (issue #12) ----
// Shelves and decorations are drawn per fixture, so Build mode only rebuilds what changed.
// Each fixture's pieces are merged into one mesh to keep draw calls low on phones.
const built=new Map();
const sigOf=f=>[f.kind,f.x,f.z,f.rot,f.product].join('|');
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
  sign('label '+p.name+' A',p.name.toUpperCase(),money(p.price)+' EACH',.12,2.24,0,2.68,.5,-Math.PI/2,p.theme,root);
  sign('label '+p.name+' B',p.name.toUpperCase(),money(p.price)+' EACH',-.12,2.24,0,2.68,.5,Math.PI/2,p.theme,root);
  const signBase=curated?1.68:1.99;
  box('sign post',0,(signBase+2.49)/2,0,.2,2.49-signBase,2.6,M.deep,root);
  sign('end label '+p.name,p.name.toUpperCase(),money(p.price),0,1.2,-1.411,1.62,.53,0,p.theme,root);
}
// An extra checkout: a counter with a till, the cashier's side at local +z (see laneSpots).
function drawCheckout(f,root){
  {const model=fixtureModel('register',root);if(model)model.root.scaling.y*=COUNTER_K;else{box('checkout counter',0,.37,0,2,.75,.8,M.teal,root);box('checkout top',0,.77,0,2.06,.06,.86,M.wood,root);box('till',.5,.94,.15,.45,.3,.35,M.deep,root);}}
  box('checkout belt',-.35,1.02-DROP,0,.9,.03,.5,M.deep,root);
  const n=checkoutsOf(S.layout).findIndex(x=>x.id===f.id)+2;
  sign('checkout sign '+f.id,'CHECKOUT '+n,null,0,2.1-DROP,0,1.2,.32,0,'#216361',root);
}
function drawDecor(f,root){
  if(f.kind==='plant'){const p=plant(0,0);p.parent=root;}
  else if(f.kind==='bench'){box('bench seat',0,.45,0,1.4,.09,.5,M.wood,root);box('bench back',0,.75,.22,1.4,.4,.07,M.wood,root);for(const x of [-.6,.6])box('bench leg',x,.22,0,.08,.44,.44,M.deep,root);}
  else if(f.kind==='shells'){
    if(!fixtureModel('shells',root)){box('shell table',0,.4,0,.8,.8,.8,M.teal,root);box('shell top',0,.82,0,.86,.05,.86,M.wood,root);}
    const cols=[M.cream,M.pink,M.coral,M.white];for(let i=0;i<5;i++){const a=i*1.26;const sh=sphere('seashell',Math.cos(a)*.22,.9,Math.sin(a)*.22,.18,.09,.14,cols[i%cols.length],root);sh.rotation.y=a;}
    sphere('conch',0,.95,0,.16,.14,.26,M.pink,root);}
}
function buildFixture(f){
  const before=new Set(scene.materials);
  const root=node('fixture '+f.id,f.x,0,f.z);root.rotation.y=f.rot===90?-Math.PI/2:0;
  if(f.kind==='shelf')drawShelf(f,root);else if(f.kind==='checkout')drawCheckout(f,root);else drawDecor(f,root);
  const {w,d}=sizeOf(f);
  const parts=[shadow(f.x,f.z,w+.15,d+.05)];
  root.computeWorldMatrix(true);
  const meshes=root.getChildMeshes(false).filter(m=>m.getTotalVertices()>0&&!m.metadata?.asset&&!m.metadata?.pick);
  for(const m of meshes)m.computeWorldMatrix(true);
  const merged=B.Mesh.MergeMeshes(meshes,true,true,undefined,false,true);
  if(merged){merged.isPickable=false;merged.name='fixture '+f.id;parts.push(merged);}
  parts.push(root);
  const proxy=pickProxy(f.kind+' pick',f.x,f.kind==='shelf'?1:.5,f.z,w+.15,f.kind==='shelf'?2.1:1.1,d+.1,f.kind==='shelf'?{kind:'shelf',product:f.product,fixture:f.id}:{kind:'decor',fixture:f.id});
  parts.push(proxy);
  for(const slot of slotsOfFixture(f))addSlotModel(slot);
  const mats=scene.materials.filter(m=>!before.has(m));
  built.set(f.id,{sig:sigOf(f),parts,mats});
}
function disposeFixture(id){
  const b=built.get(id);if(!b)return;
  for(const m of b.parts)m.dispose();
  for(const m of b.mats)m.dispose(true,true);
  for(let i=items.length-1;i>=0;i--)if(items[i].slot.fixture===id){items[i].mesh.dispose();items.splice(i,1);stockDirty=true;}
  const t=stockTags.get(id);if(t){t.plane.dispose();t.mat.dispose();t.tex.dispose();stockTags.delete(id);}
  built.delete(id);
}
// ---- Shop dressing (art pass): KayKit props, painted pictures, a clock and a surfboard ----
// Loaded after the shop opens, so it never delays play. Floor pieces follow DECOR in
// sim/layout.js (they block walking and pack away when a fixture is built on them);
// wall pieces join their wall's group, so the cutaway hides them with the wall.
const decorFloor=new Map();let decorRug=null;
// The inside face of a wall: `at` is the wall's line (x for left/right, z for front/back).
function wallIn(side,at=BASE_WALL[side]){return {back:{x:0,z:at-.09,nx:0,nz:-1,model:Math.PI,face:0},front:{x:0,z:at+.09,nx:0,nz:1,model:0,face:Math.PI},left:{x:at+.09,z:0,nx:1,nz:0,model:Math.PI/2,face:-Math.PI/2},right:{x:at-.09,z:0,nx:-1,nz:0,model:-Math.PI/2,face:Math.PI/2}}[side];}
const WALL_IN={back:wallIn('back'),front:wallIn('front'),left:wallIn('left'),right:wallIn('right')};
// Textures made once and shared, so rebuilding a room never leaks them.
const decorTex=new Map();
function sharedTex(name,w,h,draw){if(!decorTex.has(name))decorTex.set(name,texMaterial(name,w,h,draw).material);return decorTex.get(name);}
function painting(name,draw){return sharedTex(name,256,320,(ctx,W,H)=>{draw(ctx,W,H);ctx.strokeStyle='rgba(60,40,20,.25)';ctx.lineWidth=6;ctx.strokeRect(3,3,W-6,H-6);});}
const PAINTINGS={
  sailboat:(ctx,W,H)=>{const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#ffd9a8');g.addColorStop(.55,'#f6a98a');g.addColorStop(.56,'#3f8fa6');g.addColorStop(1,'#245f78');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#fff1c9';ctx.beginPath();ctx.arc(170,150,34,0,Math.PI*2);ctx.fill();ctx.fillStyle='#7a4a2e';ctx.fillRect(70,214,110,16);ctx.fillStyle='#fffaf0';ctx.beginPath();ctx.moveTo(122,90);ctx.lineTo(122,208);ctx.lineTo(70,208);ctx.fill();ctx.fillStyle='#e9776a';ctx.beginPath();ctx.moveTo(130,110);ctx.lineTo(130,208);ctx.lineTo(176,208);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.6)';ctx.lineWidth=4;for(let y=250;y<H;y+=24){ctx.beginPath();ctx.moveTo(20+(y%40),y);ctx.lineTo(120+(y%40),y);ctx.stroke();}},
  lighthouse:(ctx,W,H)=>{ctx.fillStyle='#a9dcea';ctx.fillRect(0,0,W,H);ctx.fillStyle='#e9d3a4';ctx.beginPath();ctx.moveTo(0,250);ctx.quadraticCurveTo(140,220,W,236);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.fill();ctx.fillStyle='#4b9bb0';ctx.fillRect(0,270,W,H);
    ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(108,90);ctx.lineTo(148,90);ctx.lineTo(160,240);ctx.lineTo(96,240);ctx.fill();ctx.fillStyle='#d9534f';for(const y of [120,170,215]){ctx.fillRect(100+(y-90)*.06,y,56+(y-90)*.12-6,18);}
    ctx.fillStyle='#2f4b5a';ctx.fillRect(100,66,56,26);ctx.fillStyle='#ffe58a';ctx.fillRect(110,70,36,18);ctx.fillStyle='#2f4b5a';ctx.beginPath();ctx.moveTo(96,66);ctx.lineTo(128,40);ctx.lineTo(160,66);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.85)';for(const [x,y] of [[40,60],[200,40],[210,120]]){ctx.beginPath();ctx.ellipse(x,y,26,10,0,0,Math.PI*2);ctx.fill();}},
  whale:(ctx,W,H)=>{const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#5fb3c8');g.addColorStop(1,'#1d4f6b');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#24405a';ctx.beginPath();ctx.ellipse(128,180,92,40,-.15,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(40,190);ctx.lineTo(8,150);ctx.lineTo(20,200);ctx.lineTo(8,240);ctx.fill();
    ctx.fillStyle='#d9e8ee';ctx.beginPath();ctx.ellipse(150,200,58,16,-.15,0,Math.PI);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(190,168,5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.5)';for(const [x,y,r] of [[200,110,8],[214,84,6],[204,60,4]]){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}},
  palms:(ctx,W,H)=>{const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#ffcf8a');g.addColorStop(.5,'#f28f79');g.addColorStop(.62,'#5aa6b8');g.addColorStop(1,'#e8cf9e');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#fff0b8';ctx.beginPath();ctx.arc(150,180,40,Math.PI,0);ctx.fill();ctx.fillStyle='#e8cf9e';ctx.fillRect(0,250,W,H);
    const palm=(x,h,lean)=>{ctx.strokeStyle='#3c2a24';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(x,290);ctx.quadraticCurveTo(x+lean,290-h/2,x+lean*1.6,290-h);ctx.stroke();ctx.fillStyle='#2d4a3a';const tx=x+lean*1.6,ty=290-h;
      for(let i=0;i<6;i++){const a=-Math.PI/2+(i-2.5)*.55;ctx.beginPath();ctx.ellipse(tx+Math.cos(a)*30,ty+Math.sin(a)*14+10,34,8,a,0,Math.PI*2);ctx.fill();}};
    palm(60,170,18);palm(200,130,-14);},
  anchor:(ctx,W,H)=>{ctx.fillStyle='#e9e2cf';ctx.fillRect(0,0,W,H);ctx.strokeStyle='#244a63';ctx.lineWidth=16;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(128,70);ctx.lineTo(128,250);ctx.stroke();ctx.beginPath();ctx.moveTo(84,110);ctx.lineTo(172,110);ctx.stroke();ctx.beginPath();ctx.arc(128,190,70,.15*Math.PI,.85*Math.PI);ctx.stroke();
    ctx.lineWidth=10;ctx.beginPath();ctx.arc(128,56,16,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#c96b4f';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(128,40);ctx.bezierCurveTo(40,60,60,200,100,230);ctx.stroke();},
  flowers:(ctx,W,H)=>{ctx.fillStyle='#dff0e4';ctx.fillRect(0,0,W,H);ctx.fillStyle='#d9a07a';ctx.beginPath();ctx.moveTo(80,230);ctx.lineTo(176,230);ctx.lineTo(160,300);ctx.lineTo(96,300);ctx.fill();
    ctx.strokeStyle='#4f8a5b';ctx.lineWidth=5;for(const [x,y] of [[70,90],[128,60],[190,96],[100,140],[160,150]]){ctx.beginPath();ctx.moveTo(128,232);ctx.quadraticCurveTo((128+x)/2,180,x,y);ctx.stroke();}
    for(const [x,y,c] of [[70,90,'#f28fa2'],[128,60,'#f7c948'],[190,96,'#e9776a'],[100,140,'#b79bda'],[160,150,'#f28fa2']]){ctx.fillStyle=c;for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.beginPath();ctx.arc(x+Math.cos(a)*11,y+Math.sin(a)*11,9,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#fff4c2';ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();}},
  shells:(ctx,W,H)=>{ctx.fillStyle='#f3e3c3';ctx.fillRect(0,0,W,H);
    const shell=(x,y,s,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x,y+s*.9);for(let i=0;i<=8;i++){const a=Math.PI*(1.05+i*.1125);ctx.lineTo(x+Math.cos(a)*s,y+Math.sin(a)*s);}ctx.fill();ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=3;for(let i=1;i<8;i++){const a=Math.PI*(1.05+i*.1125);ctx.beginPath();ctx.moveTo(x,y+s*.9);ctx.lineTo(x+Math.cos(a)*s,y+Math.sin(a)*s);ctx.stroke();}};
    shell(80,110,50,'#f2a48f');shell(180,170,44,'#f7d27a');shell(96,250,40,'#9fd3c7');ctx.fillStyle='#e48a6e';for(let i=0;i<5;i++){const a=i*Math.PI*2/5-Math.PI/2;ctx.beginPath();ctx.ellipse(186+Math.cos(a)*18,262+Math.sin(a)*18,18,7,a,0,Math.PI*2);ctx.fill();}},
};
function chalkboard(){return sharedTex('fresh today board',512,300,(ctx,W,H)=>{
  ctx.fillStyle='#8a5a34';ctx.fillRect(0,0,W,H);ctx.fillStyle='#2f3b36';ctx.fillRect(16,16,W-32,H-32);
  ctx.textAlign='center';ctx.fillStyle='#fffbe8';ctx.font='bold 64px "Comic Sans MS", "Chalkboard SE", cursive';ctx.fillText('Fresh today!',W/2,96);
  ctx.font='36px "Comic Sans MS", "Chalkboard SE", cursive';ctx.fillStyle='#ffd27a';ctx.fillText('tomatoes · carrots',W/2,168);ctx.fillStyle='#a8e2c4';ctx.fillText('lettuce · onions',W/2,218);
  ctx.strokeStyle='#f39a86';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(140,248);ctx.quadraticCurveTo(256,272,372,248);ctx.stroke();});}
function clockFace(){return sharedTex('wall clock face',256,256,(ctx,W,H)=>{
  ctx.fillStyle='#fffaf0';ctx.fillRect(0,0,W,H);ctx.fillStyle='#1f5f6b';ctx.translate(W/2,H/2);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.save();ctx.rotate(a);ctx.fillRect(-4,-112,8,i%3?14:26);ctx.restore();}
  ctx.fillStyle='#9fb9bf';ctx.font='bold 22px sans-serif';ctx.textAlign='center';ctx.scale(-1,1);ctx.fillText('SEASIDE',0,52);ctx.scale(-1,1);});}
// One piece on a wall: `along` runs along the wall (x on back/front, z on left/right), out is the gap from it.
function wallSpot(side,along,y,out=0,at){const w=wallIn(side,at);return side==='back'||side==='front'?{x:along,y,z:w.z+w.nz*out}:{x:w.x+w.nx*out,y,z:along};}
function decorModel(id,parent,x,y,z,rot=0,scale=1){
  const o=node('decor '+id,x,y,z,parent);o.rotation.y=rot;o.scaling.setAll(scale);
  if(!assets.instantiate('decor.'+id,o,id)){o.dispose();return null;}return o;
}
// Bakes a group of props into one mesh per material, keeping draw calls low on phones.
function bakeDecor(root,g,{base=true,at}={}){
  const byMat=new Map();
  for(const m of root.getChildMeshes()){if(!m.material||!m.getTotalVertices())continue;m.computeWorldMatrix(true);const k=m.material.uniqueId;if(!byMat.has(k))byMat.set(k,[]);byMat.get(k).push(m);}
  const out=[];
  for(const list of byMat.values()){const one=list.length>1?B.Mesh.MergeMeshes(list,true,true,undefined,false,false):list[0];if(!one)continue;if(one.parent)one.setParent(null);one.name=root.name+' baked';one.isPickable=false;one.freezeWorldMatrix();out.push(one);}
  root.dispose();
  for(const m of out){if(base)m.metadata={...(m.metadata||{}),shared:true};if(g){m.metadata={...(m.metadata||{}),group:'wall-'+g,shared:true,...(at!=null?{at}:{})};wallGroups[g].push(m);if(base)baseWalls[g].push(m);}}
  return out;
}
function dressWall(side,build){
  if(!baseWalls[side]?.length)return; // that wall was opened up for a bought plot
  const root=node('decor '+side+' wall');build(root);bakeDecor(root,side);
}
function framed(root,side,size,along,y,art,at){
  const w=wallIn(side,at),p=wallSpot(side,along,y,0,at);
  const f=decorModel('pictureframe-'+size,root,p.x,p.y,p.z,w.model,.8);if(!f)return;
  // The painting fills the inside of the frame, just in front of its blank canvas.
  const {min,max}=f.getHierarchyBoundingVectors(true),wide=side==='back'||side==='front'?max.x-min.x:max.z-min.z,tall=max.y-min.y;
  const deep=side==='back'||side==='front'?max.z-min.z:max.x-min.x,q=wallSpot(side,along,(min.y+max.y)/2,deep*.9,at);
  panel('painting',q.x,q.y,q.z,wide*.78,tall*.8,painting(art,PAINTINGS[art]),w.face,root);
}
function placeDecor(){
  // Produce stand: a low bench of fresh crates under a chalkboard by the front windows.
  {const d=DECOR.find(x=>x.id==='produce stand'),r=node('decor produce stand',d.x,0,d.z);
   box('produce bench',0,.16,0,d.w,.32,d.d-.06,M.wood,r);
   ['tomatoes','carrots','lettuce','onions'].forEach((k,i)=>{const c=decorModel('crate-'+k,r,(i-1.5)*.63,.32,.02,(i%2?.06:-.05),1);if(c)c.rotation.x=-.12;});
   const baked=bakeDecor(r);const g=node('decor produce stand',0,0,0);for(const m of baked)m.parent=g;decorFloor.set(d.id,g);}
  {const d=DECOR.find(x=>x.id==='crates'),r=node('decor crates',d.x,0,d.z);
   decorModel('crate-potatoes',r,0,0,-.28,.12);decorModel('crate',r,.02,0,.32,-.08);decorModel('crate',r,0,.22,.3,.2);
   const baked=bakeDecor(r);const g=node('decor crates',0,0,0);for(const m of baked)m.parent=g;decorFloor.set(d.id,g);}
  // A striped rug down the left aisle.
  {const rug=texMaterial('aisle rug',256,384,(ctx,W,H)=>{
     ctx.fillStyle='#f4ead2';ctx.fillRect(0,0,W,H);const bands=['#2e6f7a','#f4ead2','#e9776a','#f4ead2','#f2c56b','#f4ead2','#2e6f7a'];
     bands.forEach((c,i)=>{ctx.fillStyle=c;ctx.fillRect(18,30+i*46,W-36,i%2?14:30);});
     ctx.strokeStyle='#2e6f7a';ctx.lineWidth=6;ctx.strokeRect(14,14,W-28,H-28);ctx.fillStyle='#d9c9a6';for(let x=20;x<W-14;x+=12){ctx.fillRect(x,0,4,12);ctx.fillRect(x,H-12,4,12);}});
   decorRug=mesh('decor rug','CreateGround',{width:1.5,height:2.3},-3,.014,1.8,rug.material);decorRug.isPickable=false;decorRug.freezeWorldMatrix();}
  // Back wall: floating shelves with jars and books, a painting above each.
  dressWall('back',root=>{
    for(const [x,art] of [[-2.2,'sailboat'],[2.2,'lighthouse']]){
      const w=WALL_IN.back;
      decorModel('shelf-a-small',root,x,1.55,w.z,w.model,.9);
      decorModel('jar-a-medium',root,x-.3,1.64,w.z-.22,0);decorModel('jar-b-small',root,x-.08,1.64,w.z-.22,.4);decorModel('book-set',root,x+.26,1.64,w.z-.24,Math.PI+.1);
      framed(root,'back','large-a',Math.sign(x)*3.62,2.08,art);
    }
    decorModel('cactus-small-a',root,4.55,1.315,7.2,.3);decorModel('cactus-small-a',root,-6.95,1.315,7.2,-.5);
  });
  // Front wall: the chalkboard over the produce stand.
  dressWall('front',root=>{const q=wallSpot('front',-4.3,1.55,.03);panel('fresh today board',q.x,q.y,q.z,1.3,.76,chalkboard(),WALL_IN.front.face,root);});
  // Left wall: a surfboard over the fish tank and a little whale painting by the plant.
  dressWall('left',root=>{
    const s=sphere('surfboard',-7.86,2.5,-4.3,.07,.5,2.1,M.coral,root);s.rotation.x=.04;
    box('surfboard stripe',-7.83,2.5,-4.3,.02,.08,1.55,M.white,root);
    framed(root,'left','medium',5.0,2.0,'whale');
  });
  // Right wall: a clock between the windows and a small shell painting.
  dressWall('right',root=>{
    clockOn(root,'right',3.5);
    framed(root,'right','small-a',-1.35,2.05,'shells');
    decorModel('cactus-small-a',root,7.68,1.305,2.05,.8);
  });
  decorReady=true;syncPlots();syncDecor();updateCutaway();
}
// Floor decor that a built fixture covers is packed away (the sim stops treating it as a wall too).
function syncDecor(){
  if(!S)return;const shown=new Set(decorShown(S.layout).map(d=>d.id));
  for(const [id,g] of decorFloor)g.setEnabled(shown.has(id));
  if(decorRug){const r={minX:-3.75,maxX:-2.25,minZ:.68,maxZ:2.92};decorRug.setEnabled(!S.layout.fixtures.some(f=>{const o=fixtureRect(f);return o.minX<r.maxX&&o.maxX>r.minX&&o.minZ<r.maxZ&&o.maxZ>r.minZ;}));}
}
function loadDecor(){
  const ids=Object.values(assets.manifest.decor||{});if(!ids.length)return;
  assets.preload(ids,20000).then(()=>{try{placeDecor();}catch(e){console.warn('Shop decor skipped: '+(e?.message||e));}});
}
// ---- The wall clock follows the day: 9 in the morning when the shop opens, 5 at closing ----
let decorReady=false;const clockHands=[];let clockShown=9;
function clockOn(root,side,along,at){
  const w=wallIn(side,at),q=wallSpot(side,along,2.45,.04,at),f=wallSpot(side,along,2.45,.08,at),h=wallSpot(side,along,2.45,.095,at);
  const rim=cylinder('clock rim',q.x,q.y,q.z,.56,.56,.07,M.navy,root,32);if(side==='left'||side==='right')rim.rotation.z=Math.PI/2;else rim.rotation.x=Math.PI/2;
  const face=mesh('clock face','CreateDisc',{radius:.24,tessellation:32},f.x,f.y,f.z,clockFace(),root);face.rotation.y=w.face;
  const pivot=node('clock hands',h.x,h.y,h.z);pivot.rotation.y=w.face;
  const hand=(len,wide)=>{const spin=node('clock spin',0,0,0,pivot);box('clock hand',0,len/2-.03,0,wide,len,.012,M.dark,spin);return spin;};
  const set={hour:hand(.13,.035),minute:hand(.2,.022)};clockHands.push(set);
  const parts=pivot.getChildMeshes();
  for(const m of parts){m.isPickable=false;m.metadata={group:'wall-'+side,shared:true,...(at!=null?{at}:{})};wallGroups[side].push(m);if(at==null)baseWalls[side].push(m);}
  if(at!=null)plotParts.push(pivot);
  return set;
}
function dayHour(){
  if(!S)return 9;const goal=dayGoal(S)||1,t=S.today||{};
  const p=S.dayDone?1:Math.min(1,Math.max((t.sales||0)/goal,(t.visits?.length||0)/(2*goal)));
  return 9+8*p;
}
function updateClock(dt){
  if(!clockHands.length)return;
  const want=dayHour();clockShown+=(want-clockShown)*Math.min(1,dt*1.5);if(want<clockShown-1)clockShown=want; // a new day jumps back to 9
  const hr=clockShown,min=(hr%1)*60;
  for(let i=clockHands.length-1;i>=0;i--){const c=clockHands[i];if(c.hour.isDisposed()){clockHands.splice(i,1);continue;}
    c.hour.rotation.z=-((hr%12)/12)*Math.PI*2;c.minute.rotation.z=-(min/60)*Math.PI*2;}
}
// ---- Decor for the bought rooms ----
// Rebuilt with the rooms in syncPlots. A wall piece goes only where that room still has the wall
// (a wall opened into the next room takes its pieces with it).
function roomWall(segs,plot,side,build){
  const sg=segs.find(w=>w.plot===plot&&w.side===side);if(!sg)return;
  const root=node('decor '+plot+' '+side);build(root,sg.at);
  for(const m of bakeDecor(root,side,{base:false,at:sg.at}))plotParts.push(m);
}
function roomFloor(id,build){
  const root=node('decor '+id);build(root);
  const g=node('decor '+id,0,0,0);g.metadata={shared:true};for(const m of bakeDecor(root,null,{base:false})){m.parent=g;}
  decorFloor.set(id,g);plotParts.push(g);
}
function lifeRingOn(root,side,along,y,at){
  const q=wallSpot(side,along,y,.08,at),ring=mesh('life ring','CreateTorus',{diameter:.62,thickness:.15,tessellation:24},q.x,q.y,q.z,lifeRing,root);
  const across=side==='left'||side==='right';if(across)ring.rotation.z=Math.PI/2;else ring.rotation.x=Math.PI/2;
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4,b=box('life ring band',q.x+(across?0:Math.cos(a)*.31),q.y+Math.sin(a)*.31,q.z+(across?Math.cos(a)*.31:0),.13,.13,.13,M.red,root);if(across)b.rotation.x=-a;else b.rotation.z=a;}
}
function surfboardOn(root,side,along,y,mat,at){
  const q=wallSpot(side,along,y,.05,at),across=side==='left'||side==='right';
  const s=sphere('surfboard',q.x,q.y,q.z,across?.07:2.1,.5,across?2.1:.07,mat,root);
  const t=wallSpot(side,along,y,.085,at);box('surfboard stripe',t.x,t.y,t.z,across?.02:1.55,.08,across?1.55:.02,M.white,root);return s;
}
const fabric=()=>sharedTex('deck chair stripes',128,128,(ctx,W,H)=>{for(let i=0;i<8;i++){ctx.fillStyle=i%2?'#fff6e6':'#e9776a';ctx.fillRect(i*16,0,16,H);}});
const netTex=()=>{const m=sharedTex('fishing net',256,160,(ctx,W,H)=>{ctx.clearRect(0,0,W,H);ctx.strokeStyle='#c9b48a';ctx.lineWidth=3;for(let x=-H;x<W;x+=18){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+H,H);ctx.stroke();ctx.beginPath();ctx.moveTo(x+H,0);ctx.lineTo(x,H);ctx.stroke();}ctx.strokeStyle='#8a6a43';ctx.lineWidth=6;ctx.strokeRect(3,3,W-6,H-6);});m.diffuseTexture.hasAlpha=true;m.useAlphaFromDiffuseTexture=true;m.backFaceCulling=false;return m;};
const trellisTex=()=>{const m=sharedTex('garden trellis',192,288,(ctx,W,H)=>{ctx.clearRect(0,0,W,H);ctx.strokeStyle='#f4ead2';ctx.lineWidth=7;for(let x=-H;x<W;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+H,H);ctx.stroke();ctx.beginPath();ctx.moveTo(x+H,0);ctx.lineTo(x,H);ctx.stroke();}
  ctx.strokeStyle='#4f8a5b';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(96,H);for(let y=H;y>20;y-=24)ctx.lineTo(96+Math.sin(y/30)*40,y);ctx.stroke();
  for(let y=H-30;y>30;y-=28){const x=96+Math.sin(y/30)*40;ctx.fillStyle='#5c9a66';ctx.beginPath();ctx.ellipse(x+14,y,12,6,.5,0,Math.PI*2);ctx.fill();ctx.fillStyle=(y/28|0)%2?'#f28fa2':'#f7c948';ctx.beginPath();ctx.arc(x-12,y-8,8,0,Math.PI*2);ctx.fill();}});
  m.diffuseTexture.hasAlpha=true;m.useAlphaFromDiffuseTexture=true;return m;};
const roomSign=(name,label)=>sharedTex('room sign '+name,512,128,(ctx,W,H)=>{ctx.fillStyle='#2f6b4f';ctx.fillRect(0,0,W,H);ctx.strokeStyle='#f9df94';ctx.lineWidth=5;ctx.strokeRect(8,8,W-16,H-16);ctx.fillStyle='#fff9e9';ctx.textAlign='center';ctx.textBaseline='middle';fitText(ctx,label,W/2,H/2,W-50,90,58,28,{lines:1});});
function buntingOn(root,side,from,to,y,at){
  const cols=[M.coral,M.teal,M.gold,M.white];let i=0;
  for(let a=from;a<=to;a+=.55,i++){const q=wallSpot(side,a,y,.12,at),f=cylinder('bunting flag',q.x,q.y,q.z,.3,0,.32,cols[i%4],root,3);f.scaling.set(side==='left'||side==='right'?.25:1,1,side==='left'||side==='right'?1:.25);}
  const q=wallSpot(side,(from+to)/2,y+.16,.12,at),len=to-from+.4;box('bunting string',q.x,q.y,q.z,side==='left'||side==='right'?.02:len,.02,side==='left'||side==='right'?len:.02,M.edge,root);
}
function dressRooms(segs){
  for(const d of DECOR)if(d.plot)decorFloor.delete(d.id);
  const owned=S.layout.plots;
  if(owned.includes('annex')){
    roomWall(segs,'annex','right',(root,at)=>{
      surfboardOn(root,'right',-4.2,2.65,M.coral,at);surfboardOn(root,'right',-4.2,1.95,M.teal,at);
      framed(root,'right','large-a',-2.0,2.1,'palms',at);lifeRingOn(root,'right',4.7,2.3,at);
      buntingOn(root,'right',-7,7,3.2,at);
      if(!baseWalls.right.length)clockOn(root,'right',2.7,at);
    });
    roomWall(segs,'annex','back',(root,at)=>{framed(root,'back','medium',9.2,2.0,'sailboat',at);});
    roomFloor('beach corner',root=>{
      cylinder('umbrella pole',13.45,1.1,-7.0,.05,.05,2.2,M.white,root,8);
      const top=cylinder('umbrella canopy',13.45,2.2,-7.0,0,1.7,.4,M.coral,root,8);top.rotation.y=.2;
      cylinder('umbrella top',13.45,2.43,-7.0,0,.18,.12,M.white,root,8);
      const chair=node('deck chair',12.75,0,-6.3,root);chair.rotation.y=-2.4;
      for(const x of [-.27,.27]){const l=box('chair rail',x,.32,0,.05,.05,1.1,M.wood,chair);l.rotation.x=-.45;box('chair leg',x,.18,.42,.05,.36,.05,M.wood,chair);}
      const seat=panel('chair fabric',0,.35,0,.5,1.0,fabric(),0,chair);seat.rotation.x=Math.PI/2-.45;
      box('beach towel',12.6,.012,-6.95,.6,.02,1.1,M.blue,root).rotation.y=.3;
    });
  }
  if(owned.includes('dock')){
    roomWall(segs,'dock','back',(root,at)=>{
      const q=wallSpot('back',-4,2.2,.07,at),wheel=node('ship wheel',q.x,q.y,q.z,root);
      const rim=mesh('wheel rim','CreateTorus',{diameter:.8,thickness:.07,tessellation:24},0,0,0,M.wood,wheel);rim.rotation.x=Math.PI/2;
      cylinder('wheel hub',0,0,0,.16,.16,.08,M.wood,wheel,12).rotation.x=Math.PI/2;
      for(let i=0;i<8;i++){const sp=box('wheel spoke',0,0,0,.04,1.05,.04,M.wood,wheel);sp.rotation.z=i*Math.PI/8*2/2;}
      const n=wallSpot('back',4,2.25,.03,at);panel('fishing net',n.x,n.y,n.z,2.4,1.4,netTex(),0,root);
      for(let i=0;i<5;i++){const f=wallSpot('back',3+i*.5,2.9-Math.abs(i-2)*.12,.08,at);sphere('net float',f.x,f.y,f.z,.14,.14,.14,i%2?M.white:M.coral,root);}
      framed(root,'back','medium',-6.6,2.05,'anchor',at);
    });
    roomWall(segs,'dock','left',(root,at)=>{lifeRingOn(root,'left',8.5,2.3,at);});
    roomWall(segs,'dock','right',(root,at)=>{framed(root,'right','small-a',8.6,2.05,'whale',at);});
    roomFloor('dock corner',root=>{
      for(const [x,z] of [[-7.45,13.0],[-6.75,13.1]]){cylinder('barrel',x,.42,z,.52,.52,.84,M.wood,root,12);for(const y of [.16,.68])cylinder('barrel hoop',x,y,z,.55,.55,.05,M.metal,root,12);}
      decorModel('crate',root,-7.35,0,12.15,.2);
      const coil=mesh('rope coil','CreateTorus',{diameter:.34,thickness:.08,tessellation:16},-7.35,.29,12.15,M.straw,root);coil.scaling.y=.6;
      mesh('rope coil','CreateTorus',{diameter:.2,thickness:.07,tessellation:16},-7.35,.33,12.15,M.straw,root).scaling.y=.6;
    });
  }
  if(owned.includes('garden')){
    roomWall(segs,'garden','back',(root,at)=>{const q=wallSpot('back',9.0,1.55,.03,at);panel('trellis',q.x,q.y,q.z,1.4,2.1,trellisTex(),0,root);framed(root,'back','small-a',13.1,2.1,'flowers',at);});
    roomWall(segs,'garden','right',(root,at)=>{const q=wallSpot('right',8.55,2.7,.03,at);panel('garden sign',q.x,q.y,q.z,1.5,.38,roomSign('garden','GARDEN CORNER'),Math.PI/2,root);framed(root,'right','medium',12.5,2.05,'flowers',at);});
    roomFloor('garden corner',root=>{
      for(const [x,z] of [[13.5,13.05],[12.75,13.15]]){const p=plant(x,z);p.parent=root;}
      decorModel('crate',root,13.5,0,12.3,-.15);decorModel('cactus-small-a',root,13.5,.22,12.3,.4);
    });
  }
}
// Room walls use the same wallpaper as the shop, cut to their length.
const roomPaper=new Map();
function paperFor(kind,len){const k=kind+len;if(!roomPaper.has(k)){const w=wallpaper(kind+' wallpaper '+len,PAPERS[kind]);w.texture.uScale=len/2;roomPaper.set(k,w.material);}return roomPaper.get(k);}
function syncFixtures(){
  const want=new Map(S.layout.fixtures.filter(f=>!FIXTURE_KINDS[f.kind].fixed).map(f=>[f.id,f]));
  for(const id of [...built.keys()])if(!want.has(id)||built.get(id).sig!==sigOf(want.get(id)))disposeFixture(id);
  for(const f of want.values())if(!built.has(f.id))buildFixture(f);
  syncDecor();
}
// Customers walk in from the boardwalk, wait at the register, then wave goodbye.
const SKINS=[M.skin,M.skin2,material('skin deep','#8D5A3B'),material('skin warm','#B5774F')];
const HAIRS=[M.hair,material('hair black','#2B2A2E'),material('hair blond','#D9B46A'),material('hair red','#B4583A'),material('hair grey','#B9BCB8')];
const SHIRTS=[M.coral,M.blue,M.green,M.gold,M.pink,M.mint,material('lilac','#B79BDA'),material('stripe navy','#3E5C8A')];
const PANTS=[M.pants,material('khaki','#C9AE7C'),material('shorts teal','#2F7F7A'),material('plum','#6B4C6E')];
const HATS=['none','sun','captain','bucket','none','sun'];
// People share one model per body shape and get their own colours from a tiny palette
// texture (one pixel per colour, issue: better people). Same look = same material, so a
// busy shop still draws each person in one call.
const paletteMaterials=new Map();
const hexOf=m=>(m?.diffuseColor||m)?.toHexString?.()??null;
function paintPerson(model,assetId,colors){
  const a=assets.manifest.assets[assetId],mesh=model.root.getChildMeshes().find(m=>m.material?.diffuseTexture);
  if(!a?.palette||!mesh)return;
  const slots=a.palette.map(([name,hex])=>colors[name]||hex),key=assetId+'|'+slots.join(',');
  if(!paletteMaterials.has(key)){
    const mat=mesh.material.clone(assetId+' look '+paletteMaterials.size);
    const tex=new B.DynamicTexture('person palette',{width:8,height:1},scene,false,B.Texture.NEAREST_SAMPLINGMODE);
    const ctx=tex.getContext();slots.forEach((hex,i)=>{ctx.fillStyle=hex;ctx.fillRect(i,0,1,1);});tex.update(false);
    tex.wrapU=tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;
    mat.diffuseTexture=tex;paletteMaterials.set(key,mat);
  }
  for(const m of model.root.getChildMeshes())if(m.material===mesh.material)m.material=paletteMaterials.get(key);
}
function lookColors(look,role){
  const c={Skin:hexOf(look.skin),Face:'#2B211C',Hair:hexOf(look.hair),Pants:hexOf(look.pants)};
  if(role){const vest=role==='cashier'?hexOf(M.teal):hexOf(CLERK_APRON);c.Vest=vest;c.Hat=vest;}
  else c.Shirt=hexOf(look.shirt);
  for(const k in c)if(!c[k])delete c[k];
  return c;
}
function makeCustomer(look,assetId,role){
  const root=node('customer',DOOR.x,0,-7.7);
  const body=node('customer body',0,0,0,root);
  const name='person '+root.uniqueId;
  const model=assets.instantiate(assetId,body,name);
  const clips={};
  if(model){
    const names=assets.manifest.assets[assetId].animations;
    for(const group of model.animations){
      const role=Object.keys(names).find(key=>group.name===name+' '+names[key]);
      if(!role){group.dispose();continue;}
      // Blending copies each bone's current value first; a bone with no rotation quaternion yet
      // (some converted rigs) made Safari throw "null is not an object (s.clone)". Give them one.
      for(const t of group.targetedAnimations){const n=t.target;if(t.animation.targetProperty==='rotationQuaternion'&&n&&!n.rotationQuaternion)n.rotationQuaternion=B.Quaternion.FromEulerVector(n.rotation||B.Vector3.Zero());}
      group.enableBlending=!reduceMotion;
      group.blendingSpeed=.16;
      clips[role]=group;
    }
    model.animations=Object.values(clips);
    paintPerson(model,assetId,lookColors(look,role));
  }
  const legs=[],armsList=[];
  if(!model){
    box('customer shirt',0,1.03,0,.48,.59,.31,look.shirt,body);
    sphere('customer head',0,1.55,0,.41,.44,.39,look.skin,body);
    sphere('customer hair',0,1.73,-.015,.43,.21,.41,look.hair,body);
    sphere('customer smile',0,1.48,.187,.09,.023,.02,M.hair,body);
    for(const side of [-1,1]){
      sphere('customer eye',side*.083,1.59,.18,.037,.045,.025,M.dark,body);
      sphere('customer cheek',side*.13,1.5,.17,.07,.04,.02,M.pink,body);
      const hip=node('hip',side*.13,.72,0,root);legs.push(hip);
      box('customer leg',0,-.3,0,.19,.59,.22,look.pants,hip);sphere('customer shoe',0,-.6,.06,.23,.18,.36,M.shoe,hip);
      const shoulder=node('shoulder',side*.3,1.28,0,body);shoulder.rotation.z=side*.15;armsList.push(shoulder);
      box('customer arm',0,-.26,0,.16,.52,.16,look.shirt,shoulder);sphere('customer hand',side*.02,-.56,.02,.17,.2,.17,look.skin,shoulder);
    }
    if(look.hat==='sun'){cylinder('sun hat brim',0,1.78,0,.78,.78,.03,M.straw,body,24);cylinder('sun hat top',0,1.86,0,.36,.42,.17,M.straw,body,18);cylinder('hat ribbon',0,1.81,0,.43,.43,.05,M.coral,body,18);}
    else if(look.hat==='captain'){cylinder('captain cap',0,1.84,0,.46,.44,.16,M.white,body,18);cylinder('cap band',0,1.77,0,.45,.45,.05,M.navy,body,18);const peak=box('cap peak',0,1.75,.2,.3,.03,.16,M.navy,body);peak.rotation.x=.25;}
    else if(look.hat==='bucket'){cylinder('bucket hat',0,1.8,0,.4,.6,.22,M.gold,body,18);}
  }
  if(role&&!model)box('staff apron',0,1.02,.165,.42,.42,.035,role==='cashier'?M.teal:CLERK_APRON,body);
  const bubbleTex=new B.DynamicTexture('speech bubble',{width:512,height:200},scene,false);bubbleTex.hasAlpha=true;
  const bubbleMat=new B.StandardMaterial('speech bubble mat',scene);bubbleMat.diffuseTexture=bubbleTex;bubbleMat.useAlphaFromDiffuseTexture=true;bubbleMat.emissiveColor=C.White();bubbleMat.disableLighting=true;
  const bubble=mesh('speech bubble','CreatePlane',{width:1.15,height:.45},0,2.32,0,bubbleMat,root);bubble.billboardMode=B.Mesh.BILLBOARDMODE_ALL;bubble.layerMask=BUBBLE_LAYER;
  const ground=shadow(0,0,.75,.55);ground.parent=root;ground.position.y=.016;
  pickProxy('customer pick',0,.95,0,.8,1.9,.8,{kind:'customer'},root);
  return {root,body,model,clips,legs,arms:armsList,bubbleTex,bubbleMat,bubble,state:'active',x:DOOR.x,z:-7.7,wave:0};
}
function say(c,text){
  if(!c)return;const t=c.bubbleTex,ctx=t.getContext();ctx.clearRect(0,0,512,200);
  if(!text){c.bubble.setEnabled(false);return;}c.bubble.setEnabled(true);
  ctx.fillStyle='#fffaeb';ctx.strokeStyle='#226d70';ctx.lineWidth=8;
  ctx.beginPath();ctx.roundRect(8,8,496,140,40);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(230,146);ctx.lineTo(256,192);ctx.lineTo(282,146);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#fffaeb';ctx.fillRect(226,138,60,14);
  ctx.fillStyle='#163d46';ctx.textAlign='center';ctx.textBaseline='middle';
  fitText(ctx,text,256,78,440,120,58,28);t.update();
}
function disposeCustomer(c){
  if(!c)return;
  for(const group of c.model?.animations||[])group.dispose();
  c.bubbleTex.dispose();c.bubbleMat.dispose();c.root.dispose(false,false);
  for(const skeleton of c.model?.skeletons||[])skeleton.dispose();
}
// ---- Staff in the shop (issue #8) ----
const CLERK_APRON=material('clerk apron','#EB8A44');
function staffLook(worker){
  if(worker.starter)return {skin:M.skin,hair:M.hair,shirt:M.teal,pants:M.pants,hat:'captain'};
  const n=worker.look>>>0,at=(list,shift)=>list[(n>>>shift)%list.length];
  return {skin:at(SKINS,0),hair:at(HAIRS,4),shirt:M.teal,pants:at(PANTS,12),hat:worker.role==='cashier'?'captain':'bucket'};
}
function staffTag(worker){
  const sv=S.register.serving;
  if(worker.status==='leaving')return '👋 '+worker.name;
  if(sv?.worker===worker.id)return '🧾 '+worker.name+': serving';
  if(worker.status==='arriving')return '🚶 '+worker.name;
  if(worker.carrying)return '📦 '+worker.name;
  return (worker.cheerUntil>S.time?'✨ ':ROLES[worker.role].emoji+' ')+worker.name;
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
    if(!!worker.carrying!==!!m.box){if(m.box){m.box.dispose();m.box=null;}else m.box=cardboardBox(m.body,0,m.model ? .53 : 1.12,.38);}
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
  sign('freezer sign','ICE CREAM',money(225)+' EACH',x,1.35,z+.38,2.2,.5,0,'#b0577d');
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
const S=createState({seed:params.get('seed')??Date.now(),progress:loaded.progress});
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
// Bottom-bar buttons: an icon over a short label on phones, side by side on bigger screens.
function barLabel(id,icon,text){const b=$(id);if(b.dataset.label===icon+text)return;b.dataset.label=icon+text;const i=document.createElement('b');i.textContent=icon;b.replaceChildren(i,' '+text);}
function shellsHtml(n){const f=document.createDocumentFragment();for(let i=0;i<5;i++){const e=document.createElement('span');e.textContent='🐚';if(i>=n)e.className='dim';f.append(e);}return f;}
function refreshRating(){const n=shellsFor(S.reputation),b=$('rating-btn');if(b.dataset.n!==String(n)){b.dataset.n=String(n);b.replaceChildren(shellsHtml(n));b.setAttribute('aria-label','Shop rating: '+n+' of 5 shells. Tap to see why.');}}
$('rating-btn').onclick=()=>{if(mode==='manager'&&!building)select({kind:'rating'});};
// ---- The guide (issue #16) ----
const HAT_EMOJI={none:'',captain:'🧢',sun:'👒',crown:'👑',bucket:'🎩'};
// Buttons inside cards are found by their words, so the guide can point at them.
const CARD_TARGET={help:/^Pick 1/,serve:/^Serve customer/,auto:/^Auto serve: Off/,possess:/Take control/,restock:/Restock now/};
let guideGlow=null,guideLooked=false;
function guideFace(el){el.style.setProperty('--guide',S.guide.color);el.querySelector('.hat').textContent=HAT_EMOJI[S.guide.hat]??'';}
function refreshGuide(){
  const o=currentObjective(S),box=$('guide');
  for(const [id,tool] of [['staff-btn','staff'],['order-btn','order'],['build-btn','build']])$(id).hidden=!toolShown(S,tool);
  box.hidden=!o||modalOpen();
  if(o){if($('guide-text').textContent!==objectiveText(o,S)){$('guide-text').textContent=objectiveText(o,S);$('guide-name').textContent=S.guide.name+':';}guideFace($('guide-face'));}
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
  if(!o||mode!=='manager'||building||modalOpen())return null;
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
function cardGuide(){const o=currentObjective(S);if(!o)return null;const d=document.createElement('div');d.className='card-guide';const f=document.createElement('span');f.className='guide-face';const b=document.createElement('span');b.className='beak';const h=document.createElement('span');h.className='hat';f.append(b,h);guideFace(f);const t=document.createElement('span');t.textContent=S.guide.name+': '+objectiveText(o,S);d.append(f,t);return d;}
// Pelly's line inside a full-screen panel (staff room, order, checkout): the floating guide hides
// behind panels, which is exactly when a child needs the next step (playtest).
function pellySays(text){const d=cardGuide();if(!d)return null;d.lastChild.textContent=S.guide.name+': '+text;d.classList.add('panel-guide');return d;}
$('guide-face').onclick=()=>{if(mode==='manager'&&!building)select({kind:'guide'});};
function refresh(){
  $('money').textContent=money(S.cash);$('sales').textContent=String(S.today.sales);$('day').textContent=String(S.day);$('goal').textContent=String(dayGoal(S));$('tips').textContent=money(S.tipJar);
  const fb=F()?.basket??[],waiting=S.queue.length;
  $('basket').textContent=fb.length?'Basket: '+fb.length+' item(s)':'Basket: empty';
  $('queue-count').textContent=waiting?waiting+' in line':'';
  barLabel('staff-btn','👥','Staff ('+S.staff.filter(w=>w.status!=='leaving').length+')');
  {const n=openOrders(S).length;barLabel('order-btn','📦',n?'Order · 🚚'+n:'Order');$('order-btn').setAttribute('aria-label',n?'Order stock, '+n+' on the way':'Order stock');}
  $('undo').disabled=!canUndo()||!!S.checkout?.open;
  updateAutoButton();refreshRating();refreshGuide();updateOrder();updateMood();syncShelves();if(selected)renderSelection();monitor('IN LINE: '+waiting,validOrder()?'READY TO PAY':S.shoppers.length?'SHOPPING…':'NEXT CUSTOMER');
}
function clearBelt(){for(const child of beltRoot.getChildren())child.dispose();}
function clearHeld(){for(const child of carried.getChildren())child.dispose();}
function showHeld(p){clearHeld();if(p)productModel(p,carried,.58);grabTime=.28;}
const dynamicBlockers=()=>[...people.values()].filter(c=>c.state!=='gone'&&!(c.staffId&&c.staffId===S.possessed)).map(c=>({x:c.x,z:c.z,r:.55}));
function isBlocked(x,z){const r=.31;if(!onFloor(x,z,.45,S.layout))return true;for(const o of gridFor(S.layout).rects){const cx=Math.max(o.minX,Math.min(x,o.maxX)),cz=Math.max(o.minZ,Math.min(z,o.maxZ));if((x-cx)**2+(z-cz)**2<r*r)return true;}for(const d of dynamicBlockers())if((x-d.x)**2+(z-d.z)**2<d.r*d.r)return true;return false;}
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
// Turns the order's look number into an outfit, so the same customer always looks the same.
function lookFor(o){
  if(o.tutorial&&o.name==='Alex')return {skin:M.skin2,hair:M.hair,shirt:M.coral,pants:M.pants,hat:'sun'};
  const n=o.look>>>0,at=(list,shift)=>list[(n>>>shift)%list.length];
  return {skin:at(SKINS,0),hair:at(HAIRS,4),shirt:at(SHIRTS,8),pants:at(PANTS,12),hat:at(HATS,16)};
}
let sleepy=false;
// Everything the view does in response to the simulation.
function onEvent(e){
  switch(e.type){
    case 'customer':{
      const choices=assets.manifest.characters?.shoppers||[];
      const m=makeCustomer(lookFor(e.shopper),choices[(e.shopper.look>>>0)%choices.length]);m.walkerId=e.walker.id;people.set(e.walker.id,m);
      for(const pm of m.root.getChildMeshes())if(pm.metadata?.pick)pm.metadata={pick:{kind:'customer',walker:e.walker.id}};
      say(m,e.shopper.tutorial?'Can you help me find '+e.shopper.items.map(i=>products[i].emoji).join(' ')+'?':orderBubble(e.shopper));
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
    case 'objectiveDone':persist();chime([784,988]);if(e.reward)floatText('+'+money(e.reward),'money');
      toast('🎉 '+S.guide.name+': Great job!'+(e.reward?' Here is '+money(e.reward)+' for the shop.':''),2200);break;
    case 'priceReaction':say(meshOf(e.shopper),REACTION[e.feel]+' '+products[e.product].emoji+(e.feel==='tooPricey'?' too pricey!':''));break;
    case 'priceSet':persist();toast(products[e.product].name+' now '+money(e.price)+' '+REACTION[e.feel]+' '+{bargain:'Shoppers will love it!',fair:'A fair price.',pricey:'A bit pricey: shoppers grumble.',tooPricey:"Too pricey: shoppers won't buy it."}[e.feel],2200);if(selected)renderSelection();break;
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
    case 'collected':{const p=products[e.product];showHeld(p);tone();toast('Gave '+e.shopper.name+' '+p.name+' • '+money(p.price));say(meshOf(e.shopper),p.emoji+' Thank you!');break;}
    case 'orderReady':chime([660,880],'sine',.1);say(meshOf(e.shopper),'🛒 Done! To the register');if(S.queue.length===1)toast(e.shopper.name+' is ready to pay! Head to the checkout.',1800);else if(mode==='walk'&&!S.register.auto)toast('🧾 '+S.queue.length+' waiting at the register',1800);break;
    case 'returned':{const p=products[e.product];const last=S.assisted.at(-1);showHeld(last?products[last.product]:null);tone();toast('Returned '+p.name+' to its shelf.');break;}
    case 'checkoutOpened':showCheckout(e.checkout);break;
    case 'wrongAnswer':$('feedback').textContent=e.hint||'Not quite! Check the prices and try again.';$('feedback').classList.remove('good');tone(false);break;
    case 'patienceOut':say(meshOf(e.shopper),'😴 I can wait…');break;
    case 'sale':
      if(e.auto){
        // Pip finished a sale: no checkout panel, a smaller celebration.
        monitor('SALE COMPLETE',money(e.total));chime([659,880],'triangle',.1);floatText('+'+money(e.total),'money');if(e.tip)setTimeout(()=>floatText('+'+money(e.tip)+' tip','tips'),350);
        {const m=meshOf(e.shopper);if(m){m.wave=1.2;say(m,'Thanks, '+(e.worker||'friend')+'! 💛');}}
        if(S.dayDone){refresh();toast('That was the last customer today!',2200);setTimeout(endDay,1600);}
        break;
      }
      clearHeld();clearBelt();
      $('feedback').textContent='Correct! Sale complete. Your store earned '+money(e.total)+'.'+(e.tip?' Tip: '+money(e.tip)+' 🪙':'');$('feedback').classList.add('good');
      $('submit').disabled=true;$('close').disabled=true;
      monitor('SALE COMPLETE',money(e.total));chime([523,659,784,1047]);confetti();floatText('+'+money(e.total),'money');if(e.tip)setTimeout(()=>floatText('+'+money(e.tip)+' tip','tips'),350);
      {const m=meshOf(e.shopper);if(m){m.wave=1.2;say(m,(e.streak>=3?'🔥 ':'')+'Thanks! 💛');}}
      successTimer=setTimeout(()=>{successTimer=null;close();
        if(S.dayDone){refresh();toast('That was the last customer today!',2200);setTimeout(endDay,1600);}
        else{refresh();toast(S.today.streak>=3?'🔥 '+S.today.streak+' in a row! Next customer coming.':'Next customer! Find their order.');}
      },1500);
      break;
    case 'upgradeBought':applyUpgrades();chime([784,988,1175]);break;
    case 'autoServe':{const c=registerWorker(S);toast(e.on?(c?'Auto serve is on: '+c.name+' will serve the line (smaller tips).':'Auto serve is on, but nobody is on the register. Hire a cashier or put one there.'):'Auto serve is off: you serve the line.',2600);break;}
    case 'autoServeStarted':say(meshOf(e.shopper),'💳 '+e.worker.name+' is helping me');if(!e.lane)monitor(e.worker.name.toUpperCase()+' SERVING',e.shopper.name.toUpperCase());break;
    case 'laneCalled':say(meshOf(e.shopper),'🛒 Over to checkout '+(checkoutsOf(S.layout).findIndex(f=>f.id===e.lane)+2)+'!');break;
    // Interview answers are saved straight away, so the same people say the same things after a reload.
    case 'interviewAnswer':persist();break;
    case 'staffHired':chime([784,988,1319]);toast(e.worker.name+' is walking in to start work!',2200);persist();break;
    case 'staffArrived':toast(e.worker.name+(e.worker.station==='register'?' is at the register.':' is ready to help.'));break;
    case 'staffAssigned':case 'workerDropped':toast(e.worker.name+(e.station==='register'?' is on the register now.':' is free now.'));persist();break;
    case 'staffLeaving':toast(e.afterTask?e.worker.name+' will finish this customer, then wave goodbye.':e.worker.name+' waves goodbye. 👋',2200);{const m=people.get(e.worker.walker);if(m)m.wave=2;}persist();break;
    case 'staffRenamed':persist();break;
    case 'cheered':{const m=people.get(e.worker.walker);if(m)m.wave=.8;chime([988,1319,1568],'sine',.08);toast('Go, '+e.worker.name+'! ✨ Super speed for 10 seconds.');break;}
    case 'staffAlert':toast(e.reason,2600);tone(false);break;
    case 'possessed':break;
    case 'possessionEnded':if(e.reason==='dismissed'&&mode==='walk'){setMode('manager',true);toast(e.worker.name+' is heading home.');}break;
    case 'serviceInterrupted':if(e.shopper)say(meshOf(e.shopper),'⏳ Ready to pay!');break;
  }
  refresh();
}
// ---- End of day: stars, the tip jar and the upgrade shop ----
function endDay(){
  if(!$('day-panel').hidden)return;
  const r=run('closeDay');if(!r.ok)return;
  const s=r.events[0].summary;simClock.paused=true;clearInput();
  $('day-title').textContent='Day '+s.day+' complete!';
  $('day-stars').textContent='★'.repeat(s.stars)+'☆'.repeat(3-s.stars);$('day-stars').setAttribute('aria-label',s.stars+' out of 3 stars');
  $('day-stats').replaceChildren();renderMoneyStory(s);
  // Payday: every helper gets their coins.
  for(const ps of s.payslips||[]){const w=workerById(S,ps.id);const m=w&&people.get(w.walker);if(m)say(m,'💰 Payday!');}
  for(const [k,v] of [['Customers served',String(s.sales)+(s.auto?' ('+s.auto+' by Pip)':'')],['Right first time',s.firstTry+' of '+s.sales],['Best streak',String(s.best)]]){const row=document.createElement('div');row.className='receipt-line';const a=document.createElement('span');a.textContent=k;const b=document.createElement('strong');b.textContent=v;row.append(a,b);$('day-stats').append(row);}
  persist();renderShop();$('next-day').textContent='Open Day '+S.day+' ▶';
  $('day-panel').hidden=false;chime([523,659,784,659,1047],'triangle',.16);confetti(80);refresh();
}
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
  msg.textContent=left>0?'Great work! 🎉':"Let's try to sell more tomorrow.";
  if(s.wagesDue>0)msg.textContent+=' There wasn\'t enough to pay everyone: '+money(s.wagesDue)+' is waiting for the next payday.';
  for(const p of s.payday||[])msg.textContent+=' 💰 Payday for '+p.name+': '+money(p.amount)+'!';
  if(s.owedLater>0)msg.textContent+=' The team has earned '+money(s.owedLater)+' that will be paid on their paydays.';
  story.append(msg);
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
    const b=document.createElement('button');b.type='button';b.textContent='Find';b.setAttribute('aria-label','Find '+w.name);b.onclick=()=>{closeStaff();select({kind:'staff',id:w.id});const m=people.get(w.walker);if(m){mgr.target.x=m.x;mgr.target.z=m.z;clampTarget();updateCutaway();}};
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
// ---- Ordering stock from Harbor Wholesale (issue #11) ----
let cart={},cartRef=null,payConfirm=false,cancelConfirm=null;
const newCartRef=()=>'cart-'+Date.now().toString(36)+'-'+Math.floor(Math.random()*1e6).toString(36);
const isUnlocked=i=>!products[i].unlockedBy||S.owned.includes(products[i].unlockedBy)||S.layout.plots.includes(products[i].unlockedBy);
const unlockedProducts=()=>products.map((p,i)=>i).filter(isUnlocked);
function cartLines(){return Object.entries(cart).filter(([,n])=>n>0).map(([p,n])=>({product:+p,cases:n}));}
function cartCost(){return cartLines().reduce((t,l)=>t+l.cases*caseCost(l.product),0);}
function orderLabel(o){return o.lines.map(l=>products[l.product].emoji+'×'+l.cases).join(' ');}
function orderStatus(o){
  if(o.status==='ordered')return '🚚 Arrives in '+Math.max(1,Math.ceil(o.dueAt-S.time))+'s';
  if(o.status==='waiting'){const left=o.lines.reduce((n,l)=>n+l.units-l.delivered,0);return '📦 '+left+' waiting for room in the storeroom';}
  if(o.status==='delivered')return '✅ Delivered';
  return 'Cancelled · '+money(o.refunded)+' back';
}
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function renderOrders(){
  const list=$('supply-list');list.replaceChildren();const sug=suggestions(S);
  const ordering=currentObjective(S)?.id==='order';
  {$('order-panel').querySelector('.panel-guide')?.remove();if(ordering){const g=pellySays(Object.values(cart).some(n=>n>0)?'Now tap the button at the bottom to pay for your box.':'Tap + to add a box of something.');if(g)list.before(g);}}
  // Only things the shop has a shelf for can be ordered.
  for(const i of unlockedProducts().filter(i=>fixtureForProduct(S,i))){
    const p=products[i],f=fixtureForProduct(S,i),st=f&&stockOf(S,f.id),n=cart[i]??0,auto=S.autoOrder.skus[p.id];
    const row=el('div','supply-row');row.append(el('span','shop-icon',p.emoji));
    const text=el('div');text.append(el('strong',null,p.name+' · box of '+p.caseSize));
    text.append(el('small',null,money(caseCost(i))+' a box ('+money(p.cost)+' each)'));
    text.append(el('small','margin','You sell for '+money(p.price)+': you keep '+money(marginOf(i))+' each'));
    text.append(el('small',null,(st?'Shelf '+st.onShelf+'/'+st.capacity+' · ':'')+'Storeroom '+(S.stock.storeroom[p.id]??0)+(incomingUnits(S,i)?' · Coming '+incomingUnits(S,i):'')));
    if(sug[i])text.append(el('span','suggest','💡 Suggested: '+sug[i]+(sug[i]===1?' box':' boxes')));
    row.append(text);
    const ctl=el('div','supply-controls'),step=el('div','stepper');
    const minus=el('button',null,'−');minus.type='button';minus.setAttribute('aria-label','Fewer '+p.name+' boxes');minus.disabled=n<=0;minus.onclick=()=>{cart[i]=Math.max(0,n-1);payConfirm=false;renderOrders();};
    const out=el('output',null,String(n));out.setAttribute('aria-label',p.name+' boxes in your order');
    const plus=el('button',null,'+');plus.type='button';plus.setAttribute('aria-label','More '+p.name+' boxes');plus.disabled=n>=MAX_CASES_PER_LINE;plus.onclick=()=>{cart[i]=n+1;payConfirm=false;renderOrders();};if(ordering&&!Object.values(cart).some(n=>n>0)&&!list.querySelector('.guide-glow'))plus.classList.add('guide-glow');
    step.append(minus,out,plus);
    const at=el('button','auto-toggle','Auto: '+(auto?.on?'On':'Off'));at.type='button';at.setAttribute('aria-pressed',String(!!auto?.on));at.setAttribute('aria-label','Auto-order '+p.name);
    at.onclick=()=>{const r=run('setAutoOrder',i,{on:!auto?.on});if(!r.ok)toast(r.reason);persist();renderOrders();};
    ctl.append(step,at);row.append(ctl);list.append(row);
  }
  const cost=cartCost(),boxes=cartLines().reduce((t,l)=>t+l.cases,0),can=spendable(S);
  $('cart-summary').replaceChildren(el('strong',null,boxes?boxes+(boxes===1?' box':' boxes')+' · '+money(cost):'Nothing in your order yet'),el('small',null,'Store money '+money(S.cash)+(boxes?' → '+money(S.cash-cost)+' after paying':'')+(can<S.cash?" · today's sales can be spent after closing":'')));
  const place=$('order-place');place.classList.toggle('confirm',payConfirm);place.classList.toggle('guide-glow',ordering&&Object.values(cart).some(n=>n>0));
  place.textContent=!boxes?'Choose some boxes':cost>can?'Not enough money to spend':payConfirm?'Tap again to pay '+money(cost):'Order '+boxes+(boxes===1?' box':' boxes')+' · '+money(cost);
  place.disabled=!boxes||cost>can;
  $('order-suggest').disabled=!Object.keys(sug).length;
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
  $('reserve-amount').textContent=money(S.autoOrder.reserve);
  $('auto-note').textContent='Turn on Auto for a product and '+SUPPLIER+' sends '+AUTO_DEFAULT.cases+' boxes whenever its storeroom drops to '+AUTO_DEFAULT.threshold+' or fewer, as long as you keep the money below. Nothing is ever bought unless you switch it on.';
}
function placeCartOrder(){
  if(!payConfirm){payConfirm=true;renderOrders();return;}
  payConfirm=false;
  const r=run('placeOrder',cartLines(),{ref:cartRef});
  if(!r.ok){toast(r.reason);tone(false);renderOrders();return;}
  cart={};cartRef=newCartRef();renderOrders();
}
function openOrders_(){clearInput();if(!cartRef)cartRef=newCartRef();payConfirm=false;cancelConfirm=null;renderOrders();$('order-panel').hidden=false;simClock.paused=true;}
function closeOrders(){$('order-panel').hidden=true;if($('day-panel').hidden&&$('staff-panel').hidden)simClock.paused=false;refresh();}
$('order-btn').onclick=openOrders_;$('day-order').onclick=openOrders_;$('order-close').onclick=closeOrders;$('order-place').onclick=placeCartOrder;
$('order-suggest').onclick=()=>{const sug=suggestions(S);for(const [p,n] of Object.entries(sug))cart[p]=Math.max(cart[p]??0,n);payConfirm=false;renderOrders();};
$('reserve-down').onclick=()=>{run('setAutoReserve',Math.max(0,S.autoOrder.reserve-500));persist();renderOrders();};
$('reserve-up').onclick=()=>{run('setAutoReserve',S.autoOrder.reserve+500);persist();renderOrders();};
// Boxes from the van, stacked by the Staff only door for a moment before they are carried in.
let deliveryPile=null,deliveryUntil=0;
function showDelivery(boxes){
  if(deliveryPile)deliveryPile.dispose();deliveryPile=node('delivery pile',STAFF_DOOR.x+.42,0,STAFF_DOOR.z-1.05);
  for(let i=0;i<Math.min(4,boxes);i++)cardboardBox(deliveryPile,(i%2)*.06,.22+i*.45,(i%2)*-.05,1.4);
  deliveryUntil=performance.now()+9000;
}

// ---- Build mode (issue #12) ----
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
function renderBuild(){
  if(!building)return;
  $('build-cash').textContent='Store money '+money(S.cash);
  $('build-undo').disabled=!S.building?.undo.length;
  const cat=$('build-catalog');cat.replaceChildren();
  for(const k of BUILDABLE){
    const kind=FIXTURE_KINDS[k],b=document.createElement('button');b.type='button';b.className='build-card';
    const i=document.createElement('b');i.textContent=kind.emoji;const n=document.createElement('span');n.textContent=kind.name;const c=document.createElement('small');c.textContent=money(kind.cost);
    b.append(i,n,c);b.setAttribute('aria-pressed',String(tool?.mode==='new'&&tool.kind===k));b.setAttribute('aria-label','Build a '+kind.name.toLowerCase()+', '+money(kind.cost));
    b.onclick=()=>{buildSel=null;sellConfirm=null;tool={mode:'new',kind:k,rot:0,x:null,z:null,product:kind.needsProduct?buildProduct:undefined};showGhost();renderBuild();};
    // More shelves need more room: the shelf card stays locked until a new room is bought.
    if(k==='checkout'&&S.layout.plots.length>=2&&checkoutsOf(S.layout).length>=MAX_EXTRA_CHECKOUTS){c.textContent='All built';b.classList.add('locked');b.onclick=()=>{tool=null;showGhost();renderBuild();setBuildStatus('Your shop has room for '+MAX_EXTRA_CHECKOUTS+' extra checkouts.');};}
    if((k==='shelf'||k==='checkout')&&S.layout.plots.length<2){
      c.textContent='🔒 Buy a room first';b.classList.add('locked');b.setAttribute('aria-label',kind.name+', locked: buy a new room first');
      b.onclick=()=>{tool=null;showGhost();renderBuild();setBuildStatus('Grow your shop first! Buy a new room, then you can add '+(k==='shelf'?'more shelves.':'another checkout.'));};
    }
    cat.append(b);
  }
  // Shelves sell one product: choose it here.
  const prods=$('build-products');prods.replaceChildren();prods.hidden=!(tool?.mode==='new'&&FIXTURE_KINDS[tool.kind].needsProduct);
  if(!prods.hidden)for(const i of products.map((p,i)=>i).filter(isUnlocked)){
    const b=document.createElement('button');b.type='button';b.textContent=products[i].emoji+' '+products[i].name;b.setAttribute('aria-pressed',String(tool.product===i));
    b.onclick=()=>{tool.product=i;buildProduct=i;showGhost();renderBuild();};prods.append(b);
  }
  const fixtureSelect=$('build-fixture');
  fixtureSelect.hidden=!!tool;
  fixtureSelect.replaceChildren(new Option('Choose a fixture',''));
  const labels=new Map();
  for(const f of S.layout.fixtures)if(!FIXTURE_KINDS[f.kind].fixed){
    const label=f.product!=null?products[f.product].name:FIXTURE_KINDS[f.kind].name;
    const count=(labels.get(label)||0)+1;labels.set(label,count);
    fixtureSelect.add(new Option(count>1?label+' '+count:label,f.id));
  }
  fixtureSelect.value=buildSel??'';
  const st=$('build-status'),acts=$('build-actions');acts.replaceChildren();st.className='';
  const btn=(label,fn,{primary=false,enabled=true,cls=''}={})=>{const b=cardButton(label,fn,enabled,primary);if(cls)b.classList.add(cls);acts.append(b);return b;};
  // While placing, fold the catalog away so more of the floor can be tapped.
  document.body.toggleAttribute('data-placing',!!tool&&!(FIXTURE_KINDS[tool.kind].needsProduct&&tool.product==null));
  $('build-tip').textContent='';
  if(tool){
    const kind=FIXTURE_KINDS[tool.kind],chk=showGhost();
    if(kind.needsProduct&&tool.product==null)st.textContent='What will this shelf sell? Choose below.';
    else if(tool.x==null)st.textContent=(tool.mode==='move'?'Tap where the ':'Tap the floor where the ')+kind.name.toLowerCase()+' should go. You can use the arrow keys.';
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
    st.textContent=kind.emoji+' '+kind.name+(f.kind==='shelf'?' · '+products[f.product].name+' · '+st2.onShelf+' on it':'')+(f.day===S.day?' · built today':'');
    btn('✥ Move',()=>{tool={mode:'move',id:f.id,kind:f.kind,product:f.product,rot:f.rot,x:f.x,z:f.z};buildSel=null;showGhost();renderBuild();},{primary:true});
    btn('⟳ Turn',()=>{const r=run('moveFixture',f.id,{rot:f.rot===90?0:90});if(!r.ok){toast(r.reason);tone(false);setBuildStatus(r.reason);}});
    btn(sellConfirm===f.id?'Tap again: sell for '+money(refund):'Sell · '+money(refund)+' back',()=>{if(sellConfirm!==f.id){sellConfirm=f.id;renderBuild();return;}sellConfirm=null;const r=run('sellFixture',f.id);if(r.ok)buildSel=null;renderBuild();if(!r.ok){setBuildStatus(r.reason);tone(false);}},{cls:sellConfirm===f.id?'confirm':'bye'});
    btn('Close',()=>{buildSel=null;sellConfirm=null;renderBuild();});
  }else st.textContent='Choose something to build, or tap a shelf or decoration to move it.'+(PLOT_IDS.some(id=>!S.layout.plots.includes(id))?' Want more room? Press Done, then tap a For sale plot outside the shop.':'');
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
    const was={x:tool.x,z:tool.z};snapTool(p.x,p.z);
    // Tapping the same spot again places it (when it fits); otherwise the spot stays put
    // until the next tap, so reaching for the Place button can't drag it somewhere else.
    if(tool.locked&&was.x===tool.x&&was.z===tool.z&&showGhost()?.ok){placeTool();return;}
    tool.locked=true;renderBuild();return;
  }
  const r=canvas.getBoundingClientRect();
  const hit=scene.pick(clientX-r.left,clientY-r.top,m=>!!m.metadata?.pick?.fixture&&m.isEnabled(),false,mgr);
  const id=hit?.hit?hit.pickedMesh.metadata.pick.fixture:null,f=id&&S.layout.fixtures.find(x=>x.id===id);
  buildSel=f&&!FIXTURE_KINDS[f.kind].fixed?f.id:null;sellConfirm=null;
  if(f&&FIXTURE_KINDS[f.kind].fixed)setBuildStatus('The '+FIXTURE_KINDS[f.kind].name.toLowerCase()+" can't be moved yet.");else renderBuild();
}
function buildHover(clientX,clientY){
  if(!tool||tool.locked)return;const p=floorPoint(clientX,clientY);if(!p)return;
  const was={x:tool.x,z:tool.z};snapTool(p.x,p.z);if(tool.x===was.x&&tool.z===was.z)return;renderBuild();
}
function enterBuild(){
  if(building||mode!=='manager'||modalOpen())return;
  const r=run('beginBuild');if(!r.ok){toast(r.reason);tone(false);return;}
  building=true;tool=null;buildSel=null;sellConfirm=null;select(null);clearInput();simClock.paused=true;
  document.body.dataset.build='1';$('build-bar').hidden=false;$('build-chip').hidden=false;showGridOverlay(true);renderBuild();
}
function exitBuild(){
  if(!building)return;
  run('endBuild');building=false;tool=null;buildSel=null;showGhost();
  delete document.body.dataset.build;document.body.removeAttribute('data-placing');footprint.setEnabled(false);$('build-bar').hidden=true;$('build-chip').hidden=true;showGridOverlay(false);
  if($('day-panel').hidden&&$('staff-panel').hidden&&$('order-panel').hidden)simClock.paused=false;
  persist();refresh();
}
$('build-btn').onclick=enterBuild;$('build-done').onclick=exitBuild;$('build-undo').onclick=()=>{const r=run('undoBuild');if(!r.ok)toast(r.reason);};
const overlayIds=['save-notice','order-panel','staff-panel','day-panel','panel'];
function activeOverlay(){return overlayIds.map($).find(el=>!el.hidden);}
function modalOpen(){return !!activeOverlay()||!!document.querySelector('dialog[open]');}

// If the saved shop could not be read, ask before replacing it.
if(!saveAllowed){
  $('save-notice').hidden=false;
  $('save-new').onclick=()=>{resetProgress(storage);saveAllowed=true;$('save-notice').hidden=true;};
  $('save-keep').onclick=()=>{$('save-notice').hidden=true;};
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
  window.seaside={clock:()=>({hour:+dayHour().toFixed(2),shown:+clockShown.toFixed(2),clocks:clockHands.filter(c=>!c.hour.isDisposed()).length}),decor:()=>({ready:decorReady,floor:[...decorFloor].filter(([,g])=>!g.isDisposed()&&g.isEnabled()).map(([id])=>id).sort(),rooms:scene.meshes.filter(m=>/^decor (annex|dock|garden)/.test(m.name)&&!m.isDisposed()).length}),assets:()=>assets.stats(),look:()=>({drawn:drawnLook.isOn(),outlines:drawnLook.hasOutlines()}),fitBubble:text=>{const c=document.createElement('canvas').getContext('2d');return fitText(c,text,256,78,440,120,58,28);},walkClip:id=>{const m=people.get(id);return m?.clip?{name:m.clip.name,playing:m.clip.isPlaying,speed:m.clip.speedRatio,walkFor:m.walkFor,x:m.x,z:m.z}:null;},
    state:()=>JSON.parse(JSON.stringify(S)),guideArrow:()=>guideArrowAt&&{...guideArrowAt},waitedForHelp:sec=>{for(const sh of S.shoppers)if(sh.state==='waiting-help')sh.helpWait=Math.max(sh.helpWait,sec);},
    staffMesh:id=>{const w=workerById(S,id);const m=w&&people.get(w.walker);return m?{x:m.x,z:m.z}:null;},
    customerMesh:()=>{const m=meshOf(S.shoppers[0]);return m?{x:m.x,z:m.z}:null;},
    forcePayment:type=>{forcedPayment=type;},
    place:(x,z,yaw)=>{cam.position.x=x;cam.position.z=z;if(yaw!==undefined)cam.rotation.y=yaw;},
    mode:()=>mode,
    setMode:m=>setMode(m),
    possess:id=>takeControl(id),
    stock:fx=>stockOf(S,fx),
    building:()=>building,
    finishDay:()=>{S.dayDone=true;endDay();},
    addVisit:v=>{S.today.visits.push(v);},
    tool:()=>tool&&{...tool},
    fixtureFor:p=>fixtureForProduct(S,p)?.id,
    unpossess:()=>returnToManager(),
    busy:()=>!!tween,
    leaks:()=>({characterGroups:scene.animationGroups.filter(g=>g.name.startsWith('person ')).length,characterSkeletons:scene.skeletons.length,observers:scene.onBeforeRenderObservable.observers.length,staffBodies:[...people.values()].filter(m=>m.staffId).length,hidden:[...people.values()].filter(m=>m.staffId&&!m.root.isEnabled()).length}),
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
  if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
  if(k==='escape'&&selected&&!building&&mode==='manager'){select(null);$('manager-list').focus();return;}
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','shift'].includes(k))e.preventDefault();
  if(building&&tool&&['arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
    snapTool((tool.x??mgr.target.x)+(Number(k==='arrowright')-Number(k==='arrowleft'))*BUILD_GRID,(tool.z??mgr.target.z)+(Number(k==='arrowup')-Number(k==='arrowdown'))*BUILD_GRID);
    tool.locked=true;renderBuild();
    return;
  }
  // Build hotkeys: Enter or Space places, R turns.
  if(building&&tool&&(k==='enter'||k===' ')&&!e.repeat&&!e.target.closest?.('button')){e.preventDefault();if(showGhost()?.ok)placeTool();else if(tool.x==null)setBuildStatus('Tap the floor first, or use the arrow keys.');else{tone(false);renderBuild();}return;}
  if(building&&tool&&k==='r'&&!e.repeat){turnTool();return;}
  if(k==='escape'&&building&&!e.repeat){if(tool){tool=null;showGhost();renderBuild();}else exitBuild();return;}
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
let plotConfirm=null,guideSkipConfirm=false;
let mode='manager',userPaused=false,selected=null,renaming=null,renameDraft=null,byeConfirm=null;
const mgr=new B.ArcRotateCamera('manager',-Math.PI/2,.95,17,new V(.4,0,-.6),scene);
mgr.inputs.clear();mgr.minZ=.1;mgr.maxZ=120;mgr.fov=.9;
mgr.lowerBetaLimit=.55;mgr.upperBetaLimit=1.15;mgr.lowerRadiusLimit=8;mgr.upperRadiusLimit=32;
mgr.layerMask=0x0FFFFFFF;
// Speech bubbles and stock tags are drawn by overlay cameras after the comic ink pass, so they keep
// only their own drawn border (the ink pass used to add a second thick outline around them).
const BUBBLE_LAYER=0x20000000;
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
  if(sel.kind==='rating'||sel.kind==='guide')return {x:checkout.x,z:checkout.z,w:0,d:0};
  if(sel.kind==='plot'){const r=PLOTS[sel.plot].rect;return {x:(r.minX+r.maxX)/2,z:(r.minZ+r.maxZ)/2,w:r.maxX-r.minX,d:r.maxZ-r.minZ};}
  const f=sel.fixture?S.layout.fixtures.find(x=>x.id===sel.fixture):S.layout.fixtures.find(x=>x.product===sel.product);
  if(!f)return null;const {w,d}=sizeOf(f);return {x:f.x,z:f.z,w:w+.5,d:d+.5};
}
function select(sel){if(sel?.kind==='shelf')setTimeout(()=>guideSignal('shelf'),0);plotConfirm=null;selected=sel;renaming=null;renameDraft=null;byeConfirm=null;renderSelection();if(sel)tone();}
function freeSlotFor(product,fixture=null){const used=takenSlots(S),empty=new Set(S.stock.empty),ok=i=>i.slot.product===product&&!used.has(i.slot.id)&&!empty.has(i.slot.id);return (fixture&&items.find(i=>ok(i)&&i.slot.fixture===fixture)||items.find(ok))?.slot;}
function clerkDoing(worker){
  const t=S.tasks.find(x=>x.id===worker.task),f=t&&fixtureById(S,t.target),name=f&&products[f.product].name;
  if(worker.carrying)return 'Carrying '+worker.carrying.qty+' '+products[worker.carrying.product].name+' to the shelf';
  if(t)return 'Fetching a box of '+name+' from the storeroom';
  return 'Watching the shelves';
}
function cardButton(label,onClick,enabled=true,primary=false){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=!enabled;if(primary)b.className='primary';b.onclick=onClick;return b;}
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
function renderSelection(){
  if(cardHeld&&selected){cardPending=true;return;}
  const card=$('select-card'),pos=selectedPosition(selected);
  if(!selected||!pos||mode!=='manager'||building){card.hidden=true;selRing.setEnabled(false);return;}
  selRing.setEnabled(true);selRing.position.set(pos.x,.04,pos.z);selRing.scaling.set(pos.w,1,pos.d);
  const actions=$('sel-actions'),focused=actions.contains(document.activeElement)?document.activeElement:null;
  const focusName=focused?.getAttribute('aria-label')||focused?.textContent;
  actions.replaceChildren();let title='',text='',note='';
  if(selected.kind==='shelf'){
    const f=selected.fixture?fixtureById(S,selected.fixture):fixtureForProduct(S,selected.product),st=f&&stockOf(S,f.id);
    if(!st){select(null);return;}
    const p=products[f.product];
    const who=S.shoppers.find(x=>isHelpable(x)&&x.todo.includes(f.product));
    const need=who?countOf(who.todo,f.product):0;
    title=p.emoji+' '+p.name;text=money(priceOf(S,f.product))+' each · '+st.onShelf+' of '+st.capacity+' on the shelf'+(S.day>1?' · '+st.storeroom+' in the storeroom':'')+(st.incoming?' · 📦 '+st.incoming+' on the way':'')+(who?' · '+who.name+' needs '+need+' more':'');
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
  }else if(selected.kind==='guide'){
    title='🦩 Your guide';text='Give your guide a name, a colour and a hat.';
    const f=document.createElement('form');f.className='rename';const i=document.createElement('input');i.value=S.guide.name;i.maxLength=12;i.setAttribute('aria-label','Guide name');const sb=document.createElement('button');sb.type='submit';sb.textContent='Save';f.append(i,sb);
    f.onsubmit=ev=>{ev.preventDefault();const r=run('setGuideLook',{name:i.value});if(!r.ok)toast(r.reason);else persist();renderSelection();};actions.append(f);
    const cols=document.createElement('div');cols.className='chip-row';for(const c of GUIDE_COLORS){const b=cardButton('',()=>{run('setGuideLook',{color:c});persist();renderSelection();});b.className='swatch';b.style.background=c;b.setAttribute('aria-label','Colour '+c);b.setAttribute('aria-pressed',String(S.guide.color===c));cols.append(b);}actions.append(cols);
    const hats=document.createElement('div');hats.className='chip-row';for(const h of GUIDE_HATS){const b=cardButton(h==='none'?'No hat':HAT_EMOJI[h],()=>{run('setGuideLook',{hat:h});persist();renderSelection();});b.setAttribute('aria-pressed',String(S.guide.hat===h));b.setAttribute('aria-label',h==='none'?'No hat':h+' hat');hats.append(b);}actions.append(hats);
    if(!S.guide.skipped){const sk=cardButton(guideSkipConfirm?'Tap again to turn the guide off':'Turn the guide off',()=>{if(!guideSkipConfirm){guideSkipConfirm=true;renderSelection();return;}guideSkipConfirm=false;run('skipGuide');persist();select(null);});sk.classList.add('bye');actions.append(sk);}
    actions.append(cardButton('Start the lessons again',()=>{run('replayGuide');persist();select(null);}));
    note='You can turn the guide back on from the home page.';
  }else if(selected.kind==='rating'){
    const n=shellsFor(S.reputation),r=S.lastReport;title='🐚 '+n+(n===1?' shell':' shells')+' · '+S.reputation+' of 100';
    text=r?'Yesterday\'s shoppers gave the shop '+r.score+' out of 100. The rating moves a little towards that each day.':'Shoppers will rate the shop at closing time.';
    if(r){const parts=document.createElement('div');parts.className='rating-parts';
      for(const [k,label] of [['found','Found what they wanted'],['wait','Didn\'t wait too long'],['price','Happy with the prices'],['service','Right first time']]){const row=document.createElement('div');row.className='rating-part';const a=document.createElement('span');a.textContent=label+' ('+REP_WEIGHTS[k]+')';const bar=document.createElement('i');const fill=document.createElement('b');fill.style.width=Math.round(r.part[k]*100)+'%';bar.append(fill);const pc=document.createElement('strong');pc.textContent=Math.round(r.part[k]*100)+'%';row.append(a,bar,pc);parts.append(row);}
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
  }else if(selected.kind==='decor'){
    const f=S.layout.fixtures.find(x=>x.id===selected.fixture);if(!f){select(null);return;}
    const k=FIXTURE_KINDS[f.kind];title=k.emoji+' '+k.name;text='Decorations make shoppers a little more patient.';note='Open 🔨 Build to move it or sell it.';
  }else if(selected.kind==='storeroom'){
    title='🚪 Storeroom';
    text=fixtures(S).map(f=>products[f.product].emoji+' '+(S.stock.storeroom[products[f.product].id]??0)).join(' · ');
    const coming=openOrders(S).length;text+=coming?' · 🚚 '+coming+(coming===1?' delivery':' deliveries')+' on the way':'';
    note='Buy more with 📦 Order. Boxes from '+SUPPLIER+' arrive here, and clerks fetch them for the shelves.';
    actions.append(cardButton('📦 Order stock',()=>{select(null);openOrders_();},true,true));
  }else if(selected.kind==='register'){
    const h=head(),sv=S.register.serving,svName=sv&&shopperById(S,sv.shopper)?.name;title='🧾 Register';
    const cashier=registerWorker(S);
    text=sv?(workerById(S,sv.worker)?.name??'Pip')+' is serving '+svName+'…':h?h.name+"'s order is ready to pay."+(S.queue.length>1?' '+(S.queue.length-1)+' more in line.':''):S.dayDone?'The shop is closed for today.':S.shoppers.length?'Nobody is ready to pay yet.':'Waiting for the next customer.';
    if(sv){const bar=document.createElement('div');bar.className='serve-progress';const fill=document.createElement('i');fill.style.transform='scaleX('+(1-sv.remaining/sv.duration).toFixed(3)+')';bar.append(fill);actions.append(bar);}
    actions.append(cardButton('Serve customer',()=>{const r=run('openCheckout',{payment:forcedPayment??undefined});if(!r.ok){toast(r.reason);tone(false);}},!!h&&!sv,true));
    // Day 1 teaches serving by hand first: Auto serve shows up from Pelly's Auto serve step.
    if(autoServeShown()){const auto=cardButton(S.register.auto?'Auto serve: On':'Auto serve: Off',()=>run('setAutoServe',!S.register.auto));auto.setAttribute('aria-pressed',String(S.register.auto));auto.classList.toggle('on',S.register.auto);actions.append(auto);}
    if(canUndo())actions.append(cardButton('Undo last item',undo));
    if(cashier)actions.append(cardButton(ROLES.cashier.emoji+' '+cashier.name,()=>select({kind:'staff',id:cashier.id})));
    note=!cashier?'No cashier on the register. Hire one from Staff, or drop a cashier here. You can always serve by hand.':!autoServeShown()?'Do the checkout math to earn tips!':S.register.auto?cashier.name+' serves the line for smaller tips. Serve yourself to practise the math and earn full tips.':'Do the checkout math yourself for full tips, or turn on Auto serve and let '+cashier.name+' do it.';
  }else if(selected.kind==='staff'){
    const worker=workerById(S,selected.id);
    if(!worker||worker.status==='leaving'){select(null);return;}
    const role=ROLES[worker.role],trait=TRAITS[worker.trait],sv=S.register.serving;
    title=role.emoji+' '+worker.name;
    const laneNo=id=>checkoutsOf(S.layout).findIndex(f=>f.id===id)+2,lane=worker.station&&worker.station!=='register'?S.lanes?.[worker.station]:null;
    const doing=sv?.worker===worker.id?'Serving '+(shopperById(S,sv.shopper)?.name??'a customer'):lane?.serving?'Serving '+(shopperById(S,lane.serving.shopper)?.name??'a customer')+' at checkout '+laneNo(worker.station):worker.status==='arriving'?'Walking in':worker.station==='register'?'At the register':worker.station?'At checkout '+laneNo(worker.station):worker.role==='clerk'?clerkDoing(worker):'Free to help';
    text=role.name+' · '+trait.name+': '+trait.desc+' · '+doing;
    actions.append(cardButton('🎮 Take control',()=>takeControl(worker.id),worker.status!=='leaving'&&!S.checkout?.open,true));
    actions.append(cardButton('✨ Cheer',()=>{const r=run('cheer',worker.id);if(!r.ok)toast(r.reason);},S.time>=worker.cheerReadyAt));
    if(worker.role==='cashier'){
      const put=(st,label)=>actions.append(cardButton(label,()=>{const r=run('assignStation',worker.id,st);if(!r.ok){toast(r.reason);tone(false);}}));
      // The main register, then any extra checkout that has nobody on it.
      if(worker.station)put(null,worker.station==='register'?'Take off register':'Take off checkout '+laneNo(worker.station));
      if(worker.station!=='register'&&!registerWorker(S))put('register','Put on register');
      for(const f of checkoutsOf(S.layout))if(worker.station!==f.id&&!laneCashier(S,f.id))put(f.id,'Put on checkout '+laneNo(f.id));
    }
    actions.append(cardButton('Rename',()=>{renaming=renaming===worker.id?null:worker.id;renameDraft=null;renderSelection();}));
    const bye=cardButton(byeConfirm===worker.id?'Tap again to say goodbye':'Say goodbye',()=>{if(byeConfirm!==worker.id){byeConfirm=worker.id;renderSelection();return;}byeConfirm=null;run('dismiss',worker.id);select(null);});bye.classList.add('bye');actions.append(bye);
    if(renaming===worker.id){const f=document.createElement('form');f.className='rename';const i=document.createElement('input');i.value=renameDraft??worker.name;i.oninput=()=>{renameDraft=i.value;};i.maxLength=14;i.setAttribute('aria-label','New name for '+worker.name);const b=document.createElement('button');b.type='submit';b.textContent='Save';f.append(i,b);f.onsubmit=ev=>{ev.preventDefault();const r=run('renameWorker',worker.id,i.value);if(!r.ok)toast(r.reason);renaming=null;renameDraft=null;renderSelection();};actions.prepend(f);const fresh=renameDraft==null;if(fresh)renameDraft=worker.name;if(fresh||document.activeElement?.closest?.('#sel-actions')||document.activeElement===document.body)setTimeout(()=>{i.focus();if(!fresh)i.setSelectionRange(i.value.length,i.value.length);},0);}
    note=worker.starter?'Pip is your free starter helper.':'Paid '+WAGE_PER_MINUTE[worker.role]+'¢ a minute in the shop · earned today '+money(Math.round(WAGE_PER_MINUTE[worker.role]*(worker.shift??0)/60))+' · payday is at closing time.';
  }else if(selected.kind==='customer'){
    const sh=S.shoppers.find(x=>x.walker===selected.walker);
    if(!sh||sh.state==='leaving'){select(null);return;}
    const f=sh.patience/sh.maxPatience,place=S.queue.indexOf(sh.id);title=moodFace(f)+' '+sh.name;
    const doing={'waiting-help':'Needs help finding '+sh.todo.map(i=>products[i].emoji).join(' '),entering:'Just walked in',shopping:sh.target?'Looking for '+products[sh.target.product].emoji:'Deciding what to get next',queued:place===0?(sh.atCounter?'At the counter, ready to pay':'Walking to the counter'):'In line, number '+(place+1),paying:'Paying at the register'}[sh.state]||'';
    text=doing+' · basket '+sh.basket.length+' of '+sh.items.length+(sh.skipped.length?' · could not find '+sh.skipped.map(i=>products[i].emoji).join(' '):'');
  }
  actions.append(cardButton('Close',()=>select(null)));
  const gl=selected.kind!=='guide'&&cardGuide();if(gl)actions.prepend(gl);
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
$('auto-serve').onclick=()=>{run('setAutoServe',!S.register.auto);persist();updateAutoButton();};
function autoServeShown(){return S.day>1||!S.guide||S.guide.skipped||S.guide.done.includes('auto')||currentObjective(S)?.id==='auto'||S.register.auto;}
function updateAutoButton(){const b=$('auto-serve');b.hidden=!S.staff?.some(w=>w.role==='cashier')||!autoServeShown();b.textContent='🧾 Auto serve: '+(S.register.auto?'On':'Off');b.setAttribute('aria-pressed',String(S.register.auto));b.classList.toggle('on',S.register.auto);}
$('speed').onclick=()=>{simClock.speed=simClock.speed===1?2:1;const speed=simClock.speed+'×';$('speed').textContent=speed;$('speed').setAttribute('aria-label','Speed: '+speed);};
$('pause').onclick=()=>{userPaused=!userPaused;barLabel('pause',userPaused?'▶':'⏸',userPaused?'Play':'Pause');$('pause').setAttribute('aria-pressed',String(userPaused));$('paused-chip').hidden=!userPaused;if(userPaused)clearInput();};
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
  if(touches.size===1&&e.button===0&&!building){const worker=staffAt(e.clientX,e.clientY);if(worker)holdTimer=setTimeout(()=>{if(gesture?.kind==='one'&&!gesture.moved)startCarry(worker);},HOLD_MS);}
  else{clearTimeout(holdTimer);holdTimer=null;}
  if(touches.size===1)gesture={kind:'one',moved:false};
  else if(touches.size===2){const [a,b]=[...touches.values()];gesture={kind:'two',d:Math.hypot(a.x-b.x,a.y-b.y)||1,ang:Math.atan2(b.y-a.y,b.x-a.x),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};}
  else gesture=null;
});
canvas.addEventListener('pointermove',e=>{
  if(building&&e.pointerType==='mouse'&&!touches.size)buildHover(e.clientX,e.clientY);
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
  if(e.type==='pointerup'&&gesture?.kind==='one'&&!gesture.moved&&performance.now()-t.t<600&&t.button===0){if(building)buildTapAt(e.clientX,e.clientY);else pickAt(e.clientX,e.clientY);}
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
  else{tx=DOOR.x;tz=-7.9;state='leave';c.simState='gone';if(Math.hypot(c.x-tx,c.z-tz)<.05){c.state='gone';return;}}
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
  // Glide at the person's own walking pace. The simulation moves people in 0.1 s steps; chasing
  // each step faster than walking pace made bodies dash and stop ten times a second (choppy).
  // Walking at pace keeps a small steady lag; only a bigger gap (a teleport, a speed change) is caught up.
  const dx=tx-c.x,dz=tz-c.z,d=Math.hypot(dx,dz),walking=c.walkFor>0||d>.05;
  const max=(pace*1.25+Math.max(0,d-.3)*6)*realDt+(d>3?d:0);
  if(d>max){c.x+=dx/d*max;c.z+=dz/d*max;}else{c.x=tx;c.z=tz;}
  c.root.position.set(c.x,0,c.z);
  const want=walking&&d>.03?Math.atan2(dx,dz):walking?c.root.rotation.y:w?(w.heading??c.root.rotation.y):c.root.rotation.y;
  let diff=want-c.root.rotation.y;diff=Math.atan2(Math.sin(diff),Math.cos(diff));c.root.rotation.y+=diff*Math.min(1,dt*(walking?9:6));
  if(c.model){
    // Legs first: anyone moving walks; a clerk with a box uses the carrying walk.
    const pose=walking?(c.workPose==='carry'&&c.clips.carryWalk?'carryWalk':'walk'):c.workPose==='carry'?'carry':c.wave>0?'wave':c.workPose||'idle';
    // The walk clip's stride matches walking pace (faster at 2×).
    playCharacter(c,pose,walking?STRIDE*pace/WALK_SPEED:1);
    c.wave=Math.max(0,c.wave-dt);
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
  if(deliveryPile&&performance.now()>deliveryUntil){deliveryPile.dispose();deliveryPile=null;}
  if(!reduceMotion)for(const t of stockTags.values())if(t.plane.isEnabled()){const k=t.low?1+Math.sin(performance.now()/260)*.07:1;t.plane.scaling.set(k,k,1);}
  if(!$('possess-chip').hidden!==(mode==='walk'&&!!S.possessed))updateToggle();
  updateClock(realDt);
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
      else if(target){hint(target.p.name+' · '+money(target.p.price)+' · Interact to collect',true);$('action-text').textContent='Pick up';}
      else if(validOrder()){hint(head().name+' is ready to pay! Head to the checkout near the front.');$('action-text').textContent='Interact';}
      else{const h=S.shoppers.find(isHelpable);hint(h?'Help '+h.name+': find '+h.todo.map(i=>products[i].emoji).join(' ')+' · drag to look':'Shoppers are busy shopping · drag to look');$('action-text').textContent='Interact';}
    }
  }
}
function resize(){const dpr=touchMode.matches?1:Math.max(1,Math.min(1.4,window.devicePixelRatio||1));engine.setHardwareScalingLevel(1/dpr);engine.resize();cam.fov=canvas.clientWidth<canvas.clientHeight?(touchMode.matches?1.48:1.24):1.12;const portrait=canvas.clientWidth<canvas.clientHeight;mgr.fovMode=portrait?B.Camera.FOVMODE_HORIZONTAL_FIXED:B.Camera.FOVMODE_VERTICAL_FIXED;mgr.fov=portrait?1.25:.9;}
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
  if(overlay){
    clearInput();
    const focusTarget=overlay.id==='panel'&&!touchMode.matches?$('answer'):overlay.querySelector('h2');
    if(focusTarget){focusTarget.tabIndex=focusTarget.tagName==='INPUT'?0:-1;focusTarget.focus({preventScroll:true});}
  }else if(last){
    const origin=overlayOrigins.get(last);
    if(origin?.isConnected&&origin.getClientRects().length)origin.focus({preventScroll:true});
  }
  if(last?.hidden)overlayOrigins.delete(last);
}
const modalObserver=new MutationObserver(syncOverlay);
for(const id of overlayIds)modalObserver.observe($(id),{attributes:true,attributeFilter:['hidden']});
syncOverlay();

$('build-fixture').onchange=event=>{buildSel=event.target.value||null;sellConfirm=null;renderBuild();};
const shopDialog=$('shop-dialog');
$('manager-list').onclick=()=>{
  clearInput();
  const list=$('shop-list-items');
  list.replaceChildren();
  const add=(label,selection)=>list.append(cardButton(label,()=>{
    shopDialog.close();
    select(selection);
    $('sel-actions').querySelector('button:not(:disabled)')?.focus();
  }));
  add('Register',{kind:'register'});
  add('Shop rating: '+shellsFor(S.reputation)+' of 5 shells',{kind:'rating'});
  add('Storeroom',{kind:'storeroom'});
  for(const f of S.layout.fixtures)if(f.product!=null)add(products[f.product].name,{kind:'shelf',fixture:f.id});
  for(const w of S.staff)if(w.status!=='leaving')add(w.name+' · '+ROLES[w.role].name+(w.station==='register'?' · At register':''),{kind:'staff',id:w.id});
  for(const shopper of S.shoppers)if(shopper.state!=='leaving')add(shopper.name,{kind:'customer',walker:shopper.walker});
  for(const plot of PLOT_IDS)if(!S.layout.plots.includes(plot))add(PLOTS[plot].name,{kind:'plot',plot});
  shopDialog.showModal();
};
const settings=setupSettings(prefs=>{
  soundOn=!prefs.mute;
  reduceMotion=prefs.motion||motionPreference.matches;
  $('sound').setAttribute('aria-pressed',String(soundOn));
  $('sound').textContent=soundOn?'♪':'×';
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
engine.runRenderLoop(()=>scene.render());
canvas.addEventListener('webglcontextlost',()=>fail('Graphics paused. Reload the page to reopen the shop.'));
})();
