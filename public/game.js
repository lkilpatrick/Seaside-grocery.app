(() => {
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
scene.clearColor = new B.Color4(.69,.86,.87,1);
scene.ambientColor = new C(.55,.58,.60);
const cam = new B.UniversalCamera('player',new V(1,1.65,-5.8),scene);
cam.rotation.set(0,0,0); cam.minZ=.04; cam.maxZ=70; cam.fov=1.12; cam.inertia=0; cam.inputs.clear();
scene.activeCamera=cam;
const sky = new B.HemisphericLight('soft skylight',new V(0,1,0),scene);
sky.intensity=.86; sky.groundColor=new C(.54,.62,.64);
const sun = new B.DirectionalLight('warm morning',new V(-.65,-1,.45),scene);
sun.intensity=.46; sun.diffuse=new C(1,.94,.80);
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
const obstacles=[];
function obstacle(x,z,w,d){obstacles.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});}
function shadow(x,z,w,d,y=.015){const o=cylinder('soft contact',x,y,z,1,1,.006,M.shadow,null,24);o.scaling.set(w,1,d);return o;}
function texMaterial(name,w,h,draw,emissive=false){
  const texture=new B.DynamicTexture(name,{width:w,height:h},scene,false);const ctx=texture.getContext();draw(ctx,w,h);texture.update();
  const m=new B.StandardMaterial(name+' mat',scene);m.diffuseTexture=texture;m.specularColor=C.Black();
  if(emissive){m.emissiveTexture=texture;m.emissiveColor=C.White();m.disableLighting=true;}
  return {texture,material:m};
}
function panel(n,x,y,z,w,h,m,rotation=0,parent=null){
  const o=mesh(n,'CreatePlane',{width:w,height:h},x,y,z,m,parent);o.rotation.y=rotation;return o;
}
function sign(n,label,sub,x,y,z,w,h,rotation=0,theme='#216361',parent=null){
  const tm=texMaterial(n,768,192,(ctx,W,H)=>{
    ctx.fillStyle=theme;ctx.fillRect(0,0,W,H);ctx.strokeStyle='#f9df94';ctx.lineWidth=5;ctx.strokeRect(9,9,W-18,H-18);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff9e9';
    ctx.font='bold '+(label.length>18?46:58)+'px sans-serif';ctx.fillText(label,W/2,sub?76:96);
    if(sub){ctx.fillStyle='#f9df94';ctx.font='bold 30px sans-serif';ctx.fillText(sub,W/2,136);}
  },true);
  return panel(n,x,y,z,w,h,tm.material,rotation,parent);
}
// Coastal market interior: a tiled floor, wainscoting, warm wood and a high, light ceiling.
const floorTex=texMaterial('floor tiles',512,512,(ctx,W,H)=>{
  ctx.fillStyle='#e7d9bd';ctx.fillRect(0,0,W,H);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){ctx.fillStyle=(i+j)%2===0?'#f6ebd4':'#e8deca';ctx.fillRect(i*128+2,j*128+2,124,124);}
});
floorTex.texture.uScale=4;floorTex.texture.vScale=4;floorTex.texture.wrapU=B.Texture.WRAP_ADDRESSMODE;floorTex.texture.wrapV=B.Texture.WRAP_ADDRESSMODE;
const floor=mesh('tiled floor','CreateGround',{width:16,height:15,subdivisions:1},0,0,0,floorTex.material);
box('ceiling',0,3.75,0,16,.16,15,M.white);
box('back wall',0,1.82,7.5,16,3.65,.18,M.wall);
box('front wall',0,1.82,-7.5,16,3.65,.18,M.wall);
box('left wall',-8,1.82,0,.18,3.65,15,M.white);
box('right wall',8,1.82,0,.18,3.65,15,M.white);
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
function plant(x,z){const p=node('potted plant',x,0,z);cylinder('pot',0,.24,0,.48,.33,.48,M.coral,p);cylinder('soil',0,.49,0,.40,.40,.025,M.edge,p);for(let i=0;i<6;i++){const a=i*Math.PI/3;const o=sphere('leaf',Math.cos(a)*.19,.75+(i%2)*.14,Math.sin(a)*.19,.19,.64,.12,M.plant,p);o.rotation.z=Math.cos(a)*.5;o.rotation.x=Math.sin(a)*.5;}shadow(x,z,.65,.65);obstacle(x,z,.45,.45);}
plant(-7,6.5);plant(7,6.5);plant(-7,-6.6);
box('entry mat',0,.02,-6.7,3.3,.04,1.0,M.deep);sign('entry sign','WELCOME','FRESH FOOD & FRIENDLY FACES',0,2.58,-7.35,4.4,.75,Math.PI);
const products=[
 {name:'Apples',price:125,emoji:'🍎',type:'apple',theme:'#9b4b3e'},
 {name:'Bread',price:250,emoji:'🍞',type:'bread',theme:'#9b6a3c'},
 {name:'Milk',price:350,emoji:'🥛',type:'milk',theme:'#387594'},
 {name:'Bananas',price:175,emoji:'🍌',type:'banana',theme:'#7b682a'},
 {name:'Peas',price:150,emoji:'🫛',type:'peas',theme:'#477548'},
 {name:'T-shirt',price:1000,emoji:'👕',type:'shirt',theme:'#326e71'}
];
const money=n=>'$'+(n/100).toFixed(2);
function productModel(p,parent,scale=1){
  const o=node(p.name+' model',0,0,0,parent);o.scaling.setAll(scale);
  switch(p.type){
    case 'apple': sphere('apple',0,.18,0,.32,.33,.32,M.red,o);cylinder('stem',0,.36,0,.025,.035,.08,M.edge,o,8);{const leaf=sphere('apple leaf',.055,.39,0,.14,.035,.07,M.green,o);leaf.rotation.z=.35;}break;
    case 'bread': box('paper band',0,.11,0,.35,.14,.31,M.breadLight,o);sphere('loaf',0,.16,0,.36,.28,.33,M.bread,o);for(let i=-1;i<=1;i++){const slit=box('loaf score',i*.08,.29,0,.035,.02,.14,M.breadLight,o);slit.rotation.y=.35;}break;
    case 'milk': box('carton',0,.19,0,.26,.38,.25,M.white,o);box('blue label',0,.15,-.128,.235,.17,.012,M.blue,o);box('blue label back',0,.15,.128,.235,.17,.012,M.blue,o);{const roof=box('folded carton',0,.39,0,.27,.10,.25,M.blue,o);roof.rotation.z=.10;}cylinder('cap',.06,.455,0,.10,.10,.045,M.white,o,12);break;
    case 'banana': for(let i=-1;i<=1;i++){const a=sphere('banana fruit',i*.085,.14,0,.12,.25,.29,M.yellow,o);a.rotation.x=-.65;a.rotation.z=i*.24;const b=sphere('banana tip',i*.085,.24,.1,.08,.17,.13,M.yellow,o);b.rotation.x=.2;}box('banana stems',0,.34,.08,.17,.07,.07,M.edge,o);break;
    case 'peas': cylinder('tin',0,.16,0,.27,.27,.32,M.green,o);cylinder('tin lid',0,.326,0,.28,.28,.025,M.metal,o);cylinder('label band',0,.18,0,.275,.275,.11,M.white,o);for(let i=-1;i<=1;i++)sphere('pea print',i*.065,.18,-.136,.047,.047,.018,M.green,o);break;
    case 'shirt': box('folded tee',0,.065,0,.37,.13,.31,M.teal,o);box('fold',0,.135,0,.34,.035,.25,M.blue,o);box('tee collar',0,.157,-.045,.12,.018,.09,M.deep,o);break;
  }
  return o;
}
const items=[];
for(const [i,x] of [-5,-1,3].entries())for(const z of [0,3.6]){
  const p=products[i*2+(z?1:0)];
  shadow(x,z,1.95,2.85);obstacle(x,z,1.8,2.8);
  box('shelf plinth',x,.12,z,1.8,.24,2.8,M.deep);
  box('shelf back',x,1.13,z,.15,2.1,2.75,M.wall);
  for(const end of [-1,1]){box('shelf upright',x,1.16,z+end*1.35,1.78,2.15,.09,M.teal);}
  for(const y of [.62,1.18,1.74]){
    box('wood shelf',x,y,z,1.8,.10,2.8,M.wood);
    for(const side of [-1,1]){
      box('shelf lip',x+side*.87,y+.03,z,.07,.10,2.75,M.edge);
      for(let j=0;j<3;j++){
        const root=node(p.name,x+side*.52,y+.06,z-.9+j*.9);
        root.rotation.y=side===1?-Math.PI/2:Math.PI/2;productModel(p,root);
        items.push({mesh:root,p,shelfX:x,side,z});
      }
    }
  }
  box('shelf top',x,2.1,z,1.86,.13,2.86,M.teal);
  sign('label '+p.name+' A',p.name.toUpperCase(),money(p.price)+' EACH',x+.95,2.10,z,2.68,.47,-Math.PI/2,p.theme);
  sign('label '+p.name+' B',p.name.toUpperCase(),money(p.price)+' EACH',x-.95,2.10,z,2.68,.47,Math.PI/2,p.theme);
  sign('end label '+p.name,p.name.toUpperCase(),money(p.price),x,1.48,z-1.411,1.62,.53,0,p.theme);
}
// Register and belt, with a readable, live monitor and staged groceries.
const checkout={x:5.4,z:-3.9};shadow(checkout.x,checkout.z,2.7,1.65);obstacle(checkout.x,checkout.z,2.5,1.30);
box('register body',5.4,.52,-3.9,2.5,1.04,1.30,M.deep);
box('wood counter lip',5.4,1.06,-3.9,2.60,.12,1.4,M.wood);
box('conveyor',5.05,1.14,-3.9,1.70,.07,1.02,M.dark);
for(let i=0;i<9;i++)box('belt seam',4.31+i*.18,1.18,-3.9,.017,.012,1.0,M.metal);
box('scanner',5.94,1.13,-3.9,.35,.10,.53,M.metal);
box('scanner glass',5.94,1.19,-3.9,.24,.015,.37,M.dark);
box('cash register base',6.22,1.20,-4.27,.56,.20,.40,M.white);
box('monitor stand',6.22,1.45,-4.27,.14,.4,.14,M.dark);
box('monitor bezel',6.22,1.72,-4.27,.76,.52,.13,M.dark);
const screen=texMaterial('checkout monitor',512,320,()=>{},true);
panel('monitor face',6.22,1.72,-4.195,.67,.42,screen.material,Math.PI);
sign('checkout marker','CHECKOUT','PAY HERE',5.4,2.57,-3.9,2.6,.72,Math.PI);
sign('checkout reverse','CHECKOUT','PAY HERE',5.4,2.57,-3.98,2.6,.72);
const marker=mesh('checkout mat','CreateGround',{width:2.8,height:.7},5.4,.021,-2.66,M.teal);
const beltRoot=node('groceries on belt');
function monitor(line1,line2){const c=screen.texture.getContext();c.fillStyle='#143d46';c.fillRect(0,0,512,320);c.fillStyle='#9ce0cc';c.font='bold 40px sans-serif';c.fillText('SEASIDE POS',24,65);c.fillStyle='#fff7d5';c.font='bold 45px sans-serif';c.fillText(line1,24,155);c.font='32px sans-serif';c.fillText(line2,24,235);screen.texture.update();}
// Batch static furniture by material to reduce draw calls on phones and tablets.
const batches=new Map();
for(const m of scene.meshes){
  if(m.parent||!m.material||m.material.alpha<1||m===floor||m===marker)continue;
  const list=batches.get(m.material)||[];list.push(m);batches.set(m.material,list);
}
for(const list of batches.values()){
  if(list.length<3){for(const m of list)m.freezeWorldMatrix();continue;}
  const combined=B.Mesh.MergeMeshes(list,true,true,undefined,false,false);
  if(combined){combined.isPickable=false;combined.freezeWorldMatrix();}
}
// A waiting customer; next order changes their outfit and name.
const customer=node('customer',5.4,0,-5.32);
const customerClothes=[M.coral,M.blue,M.green,M.gold];
const torso=box('customer shirt',0,1.03,0,.48,.59,.31,customerClothes[0],customer);
const head=sphere('customer head',0,1.55,0,.41,.44,.39,M.skin2,customer);
const hair=sphere('customer hair',0,1.73,-.015,.43,.21,.41,M.hair,customer);
for(const side of [-1,1]){
  sphere('customer eye',side*.083,1.59,.18,.037,.045,.025,M.dark,customer);
  box('customer leg',side*.13,.42,0,.19,.59,.22,M.pants,customer);
  sphere('customer shoe',side*.13,.12,.06,.23,.18,.36,M.shoe,customer);
  const arm=box('customer arm',side*.31,1.02,0,.16,.52,.16,customerClothes[0],customer);arm.rotation.z=side*.15;
  sphere('customer hand',side*.36,.72,.02,.17,.20,.17,M.skin2,customer);
}
sphere('customer smile',0,1.48,.187,.09,.023,.02,M.hair,customer);
shadow(5.4,-5.32,.75,.55);obstacle(5.4,-5.32,.55,.5);
const avatarShoes=node('first person feet');
const feet=[-1,1].map(side=>{const root=node('foot',side*.14,0,0,avatarShoes);box('player trouser',0,.34,0,.18,.53,.20,M.pants,root);sphere('player sneaker',0,.105,.08,.23,.18,.36,M.shoe,root);return root;});
const arms=node('first person arms',0,0,0,cam);
const hand=node('right hand',.37,-.30,.54,arms);
box('player sleeve',.08,-.11,-.08,.19,.22,.29,M.teal,hand).rotation.x=-.35;
sphere('player hand',0,0,.09,.14,.12,.22,M.skin,hand);
const carried=node('held product',-.075,.07,.24,hand);
const reticle=mesh('item highlight','CreateTorus',{diameter:.43,thickness:.025,tessellation:18},0,0,0,material('target gold','#F9D05D',{emissive:'#B98C28'}));reticle.setEnabled(false);
const orders=[
 {name:'Alex',items:[2]}, {name:'Sam',items:[0,1]}, {name:'Jordan',items:[3,4]}, {name:'Taylor',items:[2,1,0]},
 {name:'Casey',items:[5,3]}, {name:'Riley',items:[0,0,4]}, {name:'Morgan',items:[2,2,1]}
];
let basket=[],cash=10000,sales=0,challenge=null,customerIndex=0,target=null,soundOn=true,grabTime=0,clock=0,activeCheckout=false,feedbackUntil=0;
const keys=new Set(),pressedPointers=new Map();
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let vx=0,vz=0,look=null,audio=null,successTimer=null;
const touchMode=matchMedia('(pointer: coarse)');
const stick=$('mobile-move'),stickBase=$('stick-base'),knob=$('stick-knob');
let joystick=null,joyX=0,joyY=0,lookSpeed=1,lastTouchAction=-Infinity;
const lookScales=[.65,1,1.45],lookNames=['slow','normal','fast'];
$('look-speed').onclick=()=>{lookSpeed=(lookSpeed+1)%lookScales.length;$('look-speed').textContent='Look: '+lookNames[lookSpeed];};
function tone(ok=true){if(!soundOn)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio ||=new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(ok?620:190,audio.currentTime);o.frequency.exponentialRampToValueAtTime(ok?900:130,audio.currentTime+.1);g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.14);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.16);}catch(_){}}
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').setAttribute('aria-pressed',String(soundOn));$('sound').textContent=soundOn?'♪':'×';if(soundOn)tone();};
function currentOrder(){return orders[customerIndex%orders.length];}
function count(list,p){return list.filter(x=>x===p).length;}
function validOrder(){const wanted=currentOrder().items.map(i=>products[i]);return basket.length===wanted.length&&products.every(p=>count(basket.map(x=>x.p),p)===count(wanted,p));}
function updateOrder(){
  const order=currentOrder();$('customer-name').textContent=order.name+"'s order";
  const list=$('order-list');list.replaceChildren();
  for(const p of products){const wanted=count(order.items.map(i=>products[i]),p);if(!wanted)continue;const got=count(basket.map(x=>x.p),p);const el=document.createElement('span');el.className='order-chip'+(got>=wanted?' done':'');el.textContent=p.emoji+' '+p.name+' '+Math.min(got,wanted)+'/'+wanted;list.append(el);}
  torso.material=customerClothes[customerIndex%customerClothes.length];
}
function refresh(){
  $('money').textContent='Store cash: '+money(cash);$('sales').textContent=String(sales);
  $('basket').textContent=basket.length?'Basket: '+basket.length+' item(s)':'Basket: empty';
  $('undo').disabled=!basket.length||!!challenge;
  updateOrder();monitor('ITEMS: '+basket.length,validOrder()?'READY TO PAY':'COLLECT ORDER');
}
function clearBelt(){for(const child of beltRoot.getChildren())child.dispose();}
function clearHeld(){for(const child of carried.getChildren())child.dispose();}
function showHeld(p){clearHeld();if(p)productModel(p,carried,.58);grabTime=.28;}
function isBlocked(x,z){const r=.31;if(x< -7.55||x>7.55||z< -7.05||z>7.05)return true;for(const o of obstacles){const cx=Math.max(o.minX,Math.min(x,o.maxX)),cz=Math.max(o.minZ,Math.min(z,o.maxZ));if((x-cx)**2+(z-cz)**2<r*r)return true;}return false;}
function move(dx,dz){const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.10));for(let i=0;i<steps;i++){const nx=cam.position.x+dx/steps,nz=cam.position.z+dz/steps;if(!isBlocked(nx,cam.position.z))cam.position.x=nx;if(!isBlocked(cam.position.x,nz))cam.position.z=nz;}}
function nearest(){
  let best=null,bestScore=Infinity;const yaw=cam.rotation.y,fx=Math.sin(yaw),fz=Math.cos(yaw);
  for(const item of items){
    if(!item.mesh.isEnabled())continue;
    const x=item.mesh.position.x,z=item.mesh.position.z,dx=x-cam.position.x,dz=z-cam.position.z,d=Math.hypot(dx,dz);
    if(d>1.75||item.side*(cam.position.x-item.shelfX)<.15)continue;
    const facing=d>.01?(dx*fx+dz*fz)/d:1;
    // Facing and eye level help select a visible product, with a generous nearby fallback.
    const score=d+(1-facing)*.32+Math.abs(item.mesh.position.y-(cam.position.y-Math.tan(cam.rotation.x)*d))*.08;
    if(score<bestScore){bestScore=score;best=item;}
  }
  return best;
}
function atCheckout(){return Math.hypot(cam.position.x-checkout.x,cam.position.z-checkout.z)<2.6;}
function hint(message,ready=false){if($('hint').textContent!==message)$('hint').textContent=message;$('cross').classList.toggle('ready',ready);$('action').classList.toggle('ready',ready);}
function toast(message){feedbackUntil=performance.now()+1300;hint(message);}
function undo(){if(!basket.length||!$('panel').hidden)return;const item=basket.pop();item.mesh.setEnabled(true);showHeld(basket.at(-1)?.p);refresh();toast('Returned '+item.p.name+' to its shelf.');tone();}
$('undo').onclick=undo;
function interact(){
  if(!$('panel').hidden)return;
  if(atCheckout()&&basket.length){
    if(!validOrder()){toast('Check the customer order. Undo extra items or collect what is missing.');tone(false);return;}
    openCheckout();return;
  }
  const item=nearest();
  if(item){
    if(basket.length>=10){toast('Your basket is full. Use Undo to put something back.');return;}
    const wanted=count(currentOrder().items.map(i=>products[i]),item.p);
    if(count(basket.map(x=>x.p),item.p)>=wanted){toast('This customer does not need more '+item.p.name+'.');tone(false);return;}
    basket.push(item);item.mesh.setEnabled(false);showHeld(item.p);refresh();tone();toast('Added '+item.p.name+' • '+money(item.p.price));
    return;
  }
  if(atCheckout()){toast('Collect the customer order from the shelves first.');return;}
  toast('Move closer to a grocery shelf or the checkout.');
}
function openCheckout(){
  const total=basket.reduce((s,i)=>s+i.p.price,0);const card=Math.random()<.5;const paid=Math.ceil((total+1)/500)*500;
  challenge={total,expected:card?total:paid-total,card,paid};activeCheckout=true;
  $('receipt').replaceChildren();for(const item of basket){const row=document.createElement('div');row.className='receipt-line';const label=document.createElement('span');label.textContent=item.p.emoji+' '+item.p.name;const price=document.createElement('strong');price.textContent=money(item.p.price);row.append(label,price);$('receipt').append(row);}
  $('details').textContent=card?'Customer pays by card.':'Customer gives you '+money(paid)+'.';
  $('question').textContent=card?'Enter the correct total ($):':'How much change should you give ($)?';
  $('answer').value='';$('feedback').textContent='';$('feedback').classList.remove('good');$('submit').disabled=false;$('close').disabled=false;
  clearBelt();basket.slice(0,6).forEach((item,i)=>{const slot=node('belt item',4.43+(i%3)*.48,1.19,-4.12+Math.floor(i/3)*.42,beltRoot);productModel(item.p,slot,.80);});
  monitor(card?'CARD PAYMENT':'CASH PAYMENT',card?'ENTER TOTAL':'PAID '+money(paid));
  $('panel').hidden=false;clearInput();$('undo').disabled=true;
  if(!matchMedia('(pointer: coarse)').matches)$('answer').focus({preventScroll:true});
}
function close(){
  if(successTimer){clearTimeout(successTimer);successTimer=null;}
  $('panel').hidden=true;challenge=null;activeCheckout=false;clearBelt();clearInput();refresh();if(!touchMode.matches)canvas.focus({preventScroll:true});
}
$('close').onclick=close;
function submit(){
  if(!challenge)return;
  const a=$('answer').value.trim();const valid=/^\d+(?:[.,]\d{0,2})?$/.test(a)||/^[.,]\d{1,2}$/.test(a);
  if(!valid||Math.round(Number(a.replace(',','.'))*100)!==challenge.expected){$('feedback').textContent='Not quite! Check the prices and try again.';$('feedback').classList.remove('good');tone(false);return;}
  const total=challenge.total;cash+=total;sales++;customerIndex++;basket.forEach(i=>i.mesh.setEnabled(true));basket=[];clearHeld();clearBelt();
  $('feedback').textContent='Correct! Sale complete. Your store earned '+money(total)+'.';$('feedback').classList.add('good');challenge=null;
  $('submit').disabled=true;$('close').disabled=true;refresh();monitor('SALE COMPLETE',money(total));tone();
  successTimer=setTimeout(()=>{successTimer=null;close();toast('Next customer! Find their order.');},1500);
}
$('submit').onclick=submit;
$('answer').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
document.querySelectorAll('[data-digit]').forEach(b=>b.addEventListener('click',()=>{
  if(!challenge)return;const digit=b.dataset.digit,a=$('answer');if(digit==='back')a.value=a.value.slice(0,-1);else if(a.value.length<7&&(digit!=='.'||!/[.,]/.test(a.value)))a.value+=digit;
}));
function resetStick(){
  const old=joystick;joystick=null;joyX=0;joyY=0;
  stickBase.classList.remove('active');stickBase.style.transform='';knob.style.transform='translate(-50%,-50%)';
  if(old&&stick.hasPointerCapture(old.id))stick.releasePointerCapture(old.id);
}
function clearInput(){keys.clear();pressedPointers.clear();const old=look;look=null;if(old&&canvas.hasPointerCapture(old.id))canvas.releasePointerCapture(old.id);resetStick();vx=0;vz=0;document.querySelectorAll('[data-key]').forEach(b=>b.classList.remove('active'));}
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
  if(joystick||!$('panel').hidden||e.button!==0)return;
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
  const k=e.key.toLowerCase();if(!$('panel').hidden){if(k==='escape'&&!$('close').disabled)close();return;}
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e','shift'].includes(k))e.preventDefault();
  if(k==='e'&&!e.repeat){interact();return;}keys.add(k);
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
for(const b of document.querySelectorAll('[data-key]')){
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);pressedPointers.set(e.pointerId,b.dataset.key);b.classList.add('active');});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{pressedPointers.delete(e.pointerId);b.classList.remove('active');});
}
canvas.addEventListener('pointerdown',e=>{if(!$('panel').hidden||look||e.button!==0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);look={id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType==='mouse')canvas.focus({preventScroll:true});});
canvas.addEventListener('pointermove',e=>{
  if(!look||look.id!==e.pointerId)return;
  const sensitivity=e.pointerType==='touch'?(.0048*lookScales[lookSpeed]):.0038;
  cam.rotation.y+=(e.clientX-look.x)*sensitivity;cam.rotation.x=Math.max(-1.18,Math.min(1.38,cam.rotation.x+(e.clientY-look.y)*sensitivity));look.x=e.clientX;look.y=e.clientY;
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(look?.id===e.pointerId)look=null;});
$('action').addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&$('panel').hidden)e.preventDefault();});
// Handle touch release directly to avoid delayed or suppressed click events while walking.
$('action').addEventListener('pointerup',e=>{if(e.pointerType==='touch'){e.preventDefault();lastTouchAction=performance.now();interact();}});
$('action').onclick=e=>{if(e.pointerType!=='touch'&&(e.detail===0||performance.now()-lastTouchAction>500))interact();};
function held(k){return keys.has(k)||[...pressedPointers.values()].includes(k);}
function tick(){
  const dt=Math.min(engine.getDeltaTime()/1000,.10);clock+=dt;
  if(!activeCheckout){
    const f=Number(held('w')||held('arrowup'))-Number(held('s')||held('arrowdown'))+joyY;
    const r=Number(held('d')||held('arrowright'))-Number(held('a')||held('arrowleft'))+joyX;
    const norm=Math.max(1,Math.hypot(f,r)),speed=held('shift')?4.2:(touchMode.matches?3.1:2.9),t=cam.rotation.y;
    const tx=(Math.sin(t)*f+Math.cos(t)*r)*speed/norm,tz=(Math.cos(t)*f-Math.sin(t)*r)*speed/norm;
    const ease=1-Math.exp(-dt*(touchMode.matches?30:18));vx+=(tx-vx)*ease;vz+=(tz-vz)*ease;
    if(!f&&!r&&Math.hypot(vx,vz)<.015){vx=0;vz=0;}
    move(vx*dt,vz*dt);
    const moving=Math.min(1,Math.hypot(vx,vz)/2.9);
    cam.position.y=1.65+(reduceMotion||touchMode.matches?0:Math.sin(clock*10)*.013*moving);
    avatarShoes.position.set(cam.position.x,0,cam.position.z);avatarShoes.rotation.y=t;
    for(let i=0;i<feet.length;i++)feet[i].position.z=reduceMotion?0:Math.sin(clock*10+i*Math.PI)*.09*moving;
    grabTime=Math.max(0,grabTime-dt);
    hand.position.y=-.30+(reduceMotion?0:Math.sin(clock*10+.7)*.012*moving)+grabTime*.38;
    hand.position.z=.54+grabTime*.40;hand.rotation.x=-grabTime*.35;
    target=nearest();
    const checking=atCheckout()&&basket.length>0;
    reticle.setEnabled(!!target&&!checking);
    if(target&&!checking){reticle.position.set(target.mesh.position.x,target.mesh.position.y+.015,target.mesh.position.z);}
    if(performance.now()>feedbackUntil||(checking&&validOrder())){
      if(checking){hint(validOrder()?'Checkout ready! Interact to pay.':'Order incomplete · collect the missing items',validOrder());$('action-text').textContent='Checkout';}
      else if(target){hint(target.p.name+' · '+money(target.p.price)+' · Interact to collect',true);$('action-text').textContent='Pick up';}
      else if(validOrder()){hint('Order complete! Head to the checkout near the front.');$('action-text').textContent='Interact';}
      else{hint('Find the items on the customer order · drag to look');$('action-text').textContent='Interact';}
    }
  }
  customer.position.y=reduceMotion?0:Math.sin(clock*1.8)*.008;
}
function resize(){const dpr=touchMode.matches?1:Math.max(1,Math.min(1.4,window.devicePixelRatio||1));engine.setHardwareScalingLevel(1/dpr);engine.resize();cam.fov=canvas.clientWidth<canvas.clientHeight?(touchMode.matches?1.48:1.24):1.12;}
window.addEventListener('resize',resize);resize();refresh();
scene.onBeforeRenderObservable.add(tick);
scene.executeWhenReady(()=>{$('loading').hidden=true;});
engine.runRenderLoop(()=>scene.render());
canvas.addEventListener('webglcontextlost',()=>fail('Graphics paused. Reload the page to reopen the shop.'));
})();