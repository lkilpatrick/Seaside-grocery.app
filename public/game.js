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
box('ceiling',0,3.75,0,16,.16,15,material('ceiling','#FFFDF6',{emissive:'#9DB2AE'}));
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
 {name:'T-shirt',price:1000,emoji:'👕',type:'shirt',theme:'#326e71'},
 {name:'Ice cream',price:225,emoji:'🍦',type:'icecream',theme:'#b0577d',locked:true}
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
    case 'icecream': {const cone=cylinder('cone',0,.13,0,.17,.02,.26,M.bread,o,10);cone.rotation.x=0;sphere('scoop',0,.29,0,.19,.17,.19,M.pink,o);sphere('scoop top',0,.38,0,.14,.13,.14,M.mint,o);sphere('cherry',0,.46,0,.05,.05,.05,M.red,o);}break;
  }
  return o;
}
const items=[];
for(const [i,x] of [-5,-1,3].entries())for(const z of [0,3.6]){
  const p=products[i*2+(z?1:0)];
  shadow(x,z,1.95,2.85);obstacle(x,z,1.8,2.8);
  box('shelf plinth',x,.12,z,1.8,.24,2.8,M.deep);
  // Shelves sit below eye level so shoppers can see over the aisles.
  box('shelf back',x,1.0,z,.15,1.84,2.75,M.wall);
  for(const end of [-1,1]){box('shelf upright',x,1.0,z+end*1.35,1.78,1.88,.09,M.teal);}
  for(const y of [.46,.94,1.42]){
    box('wood shelf',x,y,z,1.8,.10,2.8,M.wood);
    for(const side of [-1,1]){
      box('shelf lip',x+side*.87,y+.03,z,.07,.10,2.75,M.edge);
      for(let j=0;j<3;j++){
        const root=node(p.name,x+side*.52,y+.06,z-.9+j*.9);
        root.rotation.y=side===1?-Math.PI/2:Math.PI/2;productModel(p,root);
        items.push({mesh:root,p,shelfX:x,side,z,axis:'x'});
      }
    }
  }
  box('shelf top',x,1.93,z,1.86,.12,2.86,M.teal);
  sign('label '+p.name+' A',p.name.toUpperCase(),money(p.price)+' EACH',x+.12,2.24,z,2.68,.5,-Math.PI/2,p.theme);
  sign('label '+p.name+' B',p.name.toUpperCase(),money(p.price)+' EACH',x-.12,2.24,z,2.68,.5,Math.PI/2,p.theme);
  box('sign post',x,2.24,z,.2,.5,2.6,M.deep);
  sign('end label '+p.name,p.name.toUpperCase(),money(p.price),x,1.2,z-1.411,1.62,.53,0,p.theme);
}
// Front doors: customers come in from the boardwalk through sliding glass doors.
const outside=texMaterial('boardwalk',512,512,(ctx,W,H)=>{
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#9fd6e6');g.addColorStop(.55,'#e4f3ee');g.addColorStop(.56,'#c9a979');g.addColorStop(1,'#a8845a');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#8f6c45';for(let y=300;y<H;y+=26)ctx.fillRect(0,y,W,3);
  ctx.fillStyle='#fff3c4';ctx.beginPath();ctx.arc(390,90,30,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e96b5d';ctx.fillRect(40,170,10,116);ctx.fillStyle='#f9df94';ctx.beginPath();ctx.moveTo(45,140);ctx.lineTo(120,185);ctx.lineTo(-30,185);ctx.fill();
},true);
panel('door opening',0,1.1,-7.39,2.2,2.2,outside.material,Math.PI);
box('door frame top',0,2.26,-7.36,2.5,.14,.16,M.wood);
for(const s of [-1,1])box('door frame side',s*1.18,1.1,-7.36,.14,2.2,.16,M.wood);
const doors=[-1,1].map(s=>{const d=box('sliding door',s*.55,1.1,-7.3,1.08,2.16,.04,M.glass);d.material=material('door glass','#CBEFF0',{alpha:.32});box('door handle',-s*.42,0,-.03,.04,.5,.04,M.metal,d);return {mesh:d,side:s,open:0};});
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
// Seaside touches: life rings, animated waves in every window and a whale mobile.
const lifeRing=material('life ring','#FFF6EC');
for(const z of [-1.6,2.9]){
  const ring=mesh('life ring','CreateTorus',{diameter:.62,thickness:.15,tessellation:24},-7.86,2.35,z,lifeRing);ring.rotation.z=Math.PI/2;
  for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;box('life ring band',-7.84,2.35+Math.sin(a)*.31,z+Math.cos(a)*.31,.17,.13,.13,M.red).rotation.x=-a;}
}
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
// Customers walk in from the boardwalk, wait at the register, then wave goodbye.
const SKINS=[M.skin,M.skin2,material('skin deep','#8D5A3B'),material('skin warm','#B5774F')];
const HAIRS=[M.hair,material('hair black','#2B2A2E'),material('hair blond','#D9B46A'),material('hair red','#B4583A'),material('hair grey','#B9BCB8')];
const SHIRTS=[M.coral,M.blue,M.green,M.gold,M.pink,M.mint,material('lilac','#B79BDA'),material('stripe navy','#3E5C8A')];
const PANTS=[M.pants,material('khaki','#C9AE7C'),material('shorts teal','#2F7F7A'),material('plum','#6B4C6E')];
const HATS=['none','sun','captain','bucket','none','sun'];
const pick=list=>list[Math.floor(Math.random()*list.length)];
function randomLook(){return {skin:pick(SKINS),hair:pick(HAIRS),shirt:pick(SHIRTS),pants:pick(PANTS),hat:pick(HATS)};}
const DOOR={x:0,z:-7.05},COUNTER={x:5.4,z:-5.32};
const PATH=[{x:0,z:-7.7},{x:0,z:-6.6},{x:1.8,z:-5.9},{x:4.3,z:-5.45},COUNTER];
// Leaving shoppers keep to the shelf side, so they pass the next shopper instead of bumping into them.
const LEAVE=[COUNTER,{x:3.9,z:-4.95},{x:1.6,z:-5.1},{x:.55,z:-6.5},{x:.55,z:-7.7}];
function makeCustomer(look){
  const root=node('customer',PATH[0].x,0,PATH[0].z);
  const body=node('customer body',0,0,0,root);
  box('customer shirt',0,1.03,0,.48,.59,.31,look.shirt,body);
  sphere('customer head',0,1.55,0,.41,.44,.39,look.skin,body);
  sphere('customer hair',0,1.73,-.015,.43,.21,.41,look.hair,body);
  sphere('customer smile',0,1.48,.187,.09,.023,.02,M.hair,body);
  const legs=[],armsList=[];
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
  const bubbleTex=new B.DynamicTexture('speech bubble',{width:512,height:200},scene,false);bubbleTex.hasAlpha=true;
  const bubbleMat=new B.StandardMaterial('speech bubble mat',scene);bubbleMat.diffuseTexture=bubbleTex;bubbleMat.useAlphaFromDiffuseTexture=true;bubbleMat.emissiveColor=C.White();bubbleMat.disableLighting=true;
  const bubble=mesh('speech bubble','CreatePlane',{width:1.15,height:.45},0,2.32,0,bubbleMat,root);bubble.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
  const ground=shadow(0,0,.75,.55);ground.parent=root;ground.position.y=.016;
  return {root,body,legs,arms:armsList,bubbleTex,bubbleMat,bubble,path:0,state:'enter',x:PATH[0].x,z:PATH[0].z,wave:0};
}
function say(c,text){
  if(!c)return;const t=c.bubbleTex,ctx=t.getContext();ctx.clearRect(0,0,512,200);
  if(!text){c.bubble.setEnabled(false);return;}c.bubble.setEnabled(true);
  ctx.fillStyle='#fffaeb';ctx.strokeStyle='#226d70';ctx.lineWidth=8;
  ctx.beginPath();ctx.roundRect(8,8,496,140,40);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(230,146);ctx.lineTo(256,192);ctx.lineTo(282,146);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#fffaeb';ctx.fillRect(226,138,60,14);
  ctx.fillStyle='#163d46';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+(text.length>16?44:58)+'px sans-serif';ctx.fillText(text,256,80);t.update();
}
function disposeCustomer(c){if(!c)return;c.bubbleTex.dispose();c.bubbleMat.dispose();c.root.dispose(false,false);}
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
  for(const c of cols){const group=flags.filter(f=>f.material===c);const m=B.Mesh.MergeMeshes(group,true,true);if(m){m.isPickable=false;m.freezeWorldMatrix();}}
  const lights=B.Mesh.MergeMeshes(bulbs,true,true);if(lights)lights.freezeWorldMatrix();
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
  box('freezer body',x,.42,z,2.4,.84,.9,M.white);box('freezer trim',x,.84,z,2.46,.06,.96,M.pink);
  box('freezer inside',x,.81,z,2.2,.04,.72,material('frost','#D9F3F6'));
  sign('freezer sign','ICE CREAM',money(225)+' EACH',x,1.35,z+.38,2.2,.5,0,'#b0577d');
  const p=products[6];
  for(let j=0;j<4;j++)for(const row of [0,1]){
    const root=node(p.name,x-.84+j*.56,.84,z-.2+row*.3);productModel(p,root);items.push({mesh:root,p,shelfZ:z,side:-1,axis:'z'});
  }
  p.locked=false;decor.freezer=true;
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
const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let vx=0,vz=0,look=null,audio=null,successTimer=null;
const touchMode=matchMedia('(pointer: coarse)');
const stick=$('mobile-move'),stickBase=$('stick-base'),knob=$('stick-knob');
let joystick=null,joyX=0,joyY=0,lookSpeed=1,lastTouchAction=-Infinity;
const lookScales=[.65,1,1.45],lookNames=['slow','normal','fast'];
$('look-speed').onclick=()=>{lookSpeed=(lookSpeed+1)%lookScales.length;$('look-speed').textContent='Look: '+lookNames[lookSpeed];};
// ---- Shop progress: days, goals, tips, streaks and upgrades ----
const SAVE_KEY='seaside-groceries-save-v1';
const UPGRADES=[
 {id:'bell',emoji:'🔔',name:'Shop bell',cost:1000,desc:'A cheerful ding whenever a customer walks in.'},
 {id:'bunting',emoji:'🎏',name:'Bunting & fairy lights',cost:2500,desc:'A happy shop. Customers wait 30% longer.'},
 {id:'sneakers',emoji:'👟',name:'Speedy sneakers',cost:3000,desc:'Walk 30% faster around the store.'},
 {id:'aquarium',emoji:'🐠',name:'Fish tank',cost:6000,desc:'Customers love it. Tips are 25% bigger.'},
 {id:'freezer',emoji:'🍦',name:'Ice cream freezer',cost:8000,desc:'Sell ice cream for $2.25. Find it by the back wall.'}
];
const NAMES=['Alex','Sam','Jordan','Taylor','Casey','Riley','Morgan','Jamie','Avery','Quinn','Rowan','Skyler','Marina','Coral','Finn','Pearl','Kai','Shelly','Ollie','Luna','Max','Ruby','Theo','Ivy'];
function loadSave(){try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(s&&typeof s.day==='number'&&typeof s.cash==='number')return s;}catch(_){}return null;}
function writeSave(){try{localStorage.setItem(SAVE_KEY,JSON.stringify({day,cash,owned:[...owned],served:lifetime,best:bestStreak}));}catch(_){}}
const saved=loadSave();
let day=saved?.day||1,cash=saved?.cash??10000,lifetime=saved?.served||0,bestStreak=saved?.best||0;
const owned=new Set(saved?.owned||[]);
let basket=[],sales=0,challenge=null,target=null,soundOn=true,grabTime=0,clock=0,activeCheckout=false,feedbackUntil=0;
let order=null,orderCount=0,cust=null,leavers=[],nextSpawn=-1,tipJar=0,dayTips=0,dayEarn=0,firstTry=0,streak=0,dayBest=0,attempts=0,paused=false,dayDone=false;
function dayGoal(){return Math.min(3+day,8);}
function applyUpgrades(){if(owned.has('bunting'))buildBunting();if(owned.has('aquarium'))buildAquarium();if(owned.has('freezer'))buildFreezer();if(owned.has('bell'))buildBell();}
function unlocked(){return products.map((p,i)=>i).filter(i=>!products[i].locked);}
function newOrder(){
  orderCount++;
  // The first two customers of a brand-new shop are always the same, as a gentle tutorial.
  if(day===1&&orderCount===1)return {name:'Alex',items:[2]};
  if(day===1&&orderCount===2)return {name:'Sam',items:[0,1]};
  const pool=unlocked(),min=day<3?1:day<6?2:3,max=Math.min(5,1+Math.ceil(day/1.5));
  const n=min+Math.floor(Math.random()*(max-min+1)),list=[];
  for(let i=0;i<n;i++){let p=pick(pool);if(day<3)while(list.includes(p)&&list.length<pool.length)p=pick(pool);list.push(p);}
  // New items show up more often right after they are unlocked.
  if(owned.has('freezer')&&Math.random()<.35&&!list.includes(6))list[0]=6;
  list.sort((a,b)=>a-b);
  let name=pick(NAMES);if(name===order?.name)name=pick(NAMES);
  return {name,items:list};
}
function patienceFor(o){return (38+13*o.items.length)*(owned.has('bunting')?1.3:1);}
function tone(ok=true){if(!soundOn)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio ||=new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(ok?620:190,audio.currentTime);o.frequency.exponentialRampToValueAtTime(ok?900:130,audio.currentTime+.1);g.gain.setValueAtTime(.045,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.14);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.16);}catch(_){}}
function chime(notes,type='triangle',len=.13){if(!soundOn)return;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio ||=new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});
  notes.forEach((f,i)=>{const t=audio.currentTime+i*len*.85,o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.06,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+len*1.6);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+len*1.7);});}catch(_){}}
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').setAttribute('aria-pressed',String(soundOn));$('sound').textContent=soundOn?'♪':'×';if(soundOn)tone();};
function currentOrder(){return order;}
function count(list,p){return list.filter(x=>x===p).length;}
function validOrder(){if(!order)return false;const wanted=order.items.map(i=>products[i]);return basket.length===wanted.length&&products.every(p=>count(basket.map(x=>x.p),p)===count(wanted,p));}
function updateOrder(){
  const list=$('order-list');list.replaceChildren();
  if(!order){$('customer-name').textContent=dayDone?'Shop closed':'Next customer…';return;}
  $('customer-name').textContent=order.name+"'s order";
  for(const p of products){const wanted=count(order.items.map(i=>products[i]),p);if(!wanted)continue;const got=count(basket.map(x=>x.p),p);const el=document.createElement('span');el.className='order-chip'+(got>=wanted?' done':'');el.textContent=p.emoji+' '+p.name+' '+Math.min(got,wanted)+'/'+wanted;list.append(el);}
}
function moodFace(f){return f>.6?'😀':f>.3?'🙂':f>0?'😐':'😴';}
function updateMood(){
  const f=order?Math.max(0,order.patience/order.maxPatience):1;
  $('mood').textContent=order?moodFace(f):'';
  const bar=$('patience-bar');bar.style.transform='scaleX('+f.toFixed(3)+')';bar.className=f>.6?'':f>.3?'mid':'low';
  $('streak').hidden=streak<2;$('streak').textContent='🔥 '+streak+' in a row';
}
function refresh(){
  $('money').textContent=money(cash);$('sales').textContent=String(sales);$('day').textContent=String(day);$('goal').textContent=String(dayGoal());$('tips').textContent=money(tipJar);
  $('basket').textContent=basket.length?'Basket: '+basket.length+' item(s)':'Basket: empty';
  $('undo').disabled=!basket.length||!!challenge;
  updateOrder();updateMood();monitor('ITEMS: '+basket.length,validOrder()?'READY TO PAY':order?'COLLECT ORDER':'NEXT CUSTOMER');
}
function clearBelt(){for(const child of beltRoot.getChildren())child.dispose();}
function clearHeld(){for(const child of carried.getChildren())child.dispose();}
function showHeld(p){clearHeld();if(p)productModel(p,carried,.58);grabTime=.28;}
const dynamicBlockers=()=>cust&&cust.state!=='gone'?[{x:cust.x,z:cust.z,r:.62}]:[];
function isBlocked(x,z){const r=.31;if(x< -7.55||x>7.55||z< -7.05||z>7.05)return true;for(const o of obstacles){const cx=Math.max(o.minX,Math.min(x,o.maxX)),cz=Math.max(o.minZ,Math.min(z,o.maxZ));if((x-cx)**2+(z-cz)**2<r*r)return true;}for(const d of dynamicBlockers())if((x-d.x)**2+(z-d.z)**2<d.r*d.r)return true;return false;}
function move(dx,dz){const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.10));for(let i=0;i<steps;i++){const nx=cam.position.x+dx/steps,nz=cam.position.z+dz/steps;if(!isBlocked(nx,cam.position.z))cam.position.x=nx;if(!isBlocked(cam.position.x,nz))cam.position.z=nz;}}
function nearest(){
  let best=null,bestScore=Infinity;const yaw=cam.rotation.y,fx=Math.sin(yaw),fz=Math.cos(yaw);
  for(const item of items){
    if(!item.mesh.isEnabled())continue;
    const x=item.mesh.position.x,z=item.mesh.position.z,dx=x-cam.position.x,dz=z-cam.position.z,d=Math.hypot(dx,dz);
    const front=item.axis==='z'?item.side*(cam.position.z-item.shelfZ):item.side*(cam.position.x-item.shelfX);
    if(d>1.75||front<.15)continue;
    const facing=d>.01?(dx*fx+dz*fz)/d:1;
    if(facing<-.3)continue; // Never offer something that is behind you.
    const score=d+(1-facing)*.75+Math.abs(item.mesh.position.y-(cam.position.y-Math.tan(cam.rotation.x)*d))*.08;
    if(score<bestScore){bestScore=score;best=item;}
  }
  return best;
}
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
function undo(){if(!basket.length||modalOpen())return;const item=basket.pop();item.mesh.setEnabled(true);showHeld(basket.at(-1)?.p);refresh();toast('Returned '+item.p.name+' to its shelf.');tone();}
$('undo').onclick=undo;
function interact(){
  if(modalOpen())return;
  if(!order){toast(dayDone?'The shop is closed for today.':'Your next customer is on the way!');return;}
  if(atCheckout()&&basket.length){
    if(!validOrder()){toast('Check the customer order. Undo extra items or collect what is missing.');tone(false);return;}
    openCheckout();return;
  }
  const item=nearest();
  if(item){
    if(basket.length>=10){toast('Your basket is full. Use Undo to put something back.');return;}
    const wanted=count(order.items.map(i=>products[i]),item.p);
    if(count(basket.map(x=>x.p),item.p)>=wanted){toast('This customer does not need more '+item.p.name+'.');tone(false);return;}
    basket.push(item);item.mesh.setEnabled(false);showHeld(item.p);refresh();tone();toast('Added '+item.p.name+' • '+money(item.p.price));
    if(validOrder()){chime([660,880],'sine',.1);toast('Order complete! Head to the checkout.',1800);}
    return;
  }
  if(atCheckout()){toast('Collect the customer order from the shelves first.');return;}
  toast('Move closer to a grocery shelf or the checkout.');
}
function openCheckout(){
  const total=basket.reduce((s,i)=>s+i.p.price,0);const card=Math.random()<.5;
  // Early days use the next $5 note; later days sometimes hand over a bigger note.
  let note=500;if(day>=3){const r=Math.random();note=r<.55?500:r<.85?1000:2000;}
  const paid=Math.ceil((total+1)/note)*note;
  challenge={total,expected:card?total:paid-total,card,paid};activeCheckout=true;attempts=0;
  $('receipt').replaceChildren();for(const item of basket){const row=document.createElement('div');row.className='receipt-line';const label=document.createElement('span');label.textContent=item.p.emoji+' '+item.p.name;const price=document.createElement('strong');price.textContent=money(item.p.price);row.append(label,price);$('receipt').append(row);}
  $('details').textContent=card?'Customer pays by card.':'Customer gives you '+money(paid)+'.';
  $('question').textContent=card?'Enter the correct total ($):':'How much change should you give ($)?';
  $('answer').value='';$('feedback').textContent='';$('feedback').classList.remove('good');$('submit').disabled=false;$('close').disabled=false;
  clearBelt();basket.slice(0,6).forEach((item,i)=>{const slot=node('belt item',4.43+(i%3)*.48,1.19,-4.12+Math.floor(i/3)*.42,beltRoot);productModel(item.p,slot,.80);});
  monitor(card?'CARD PAYMENT':'CASH PAYMENT',card?'ENTER TOTAL':'PAID '+money(paid));
  if(cust&&cust.state==='enter'){cust.state='wait';cust.x=COUNTER.x;cust.z=COUNTER.z;cust.root.position.set(cust.x,0,cust.z);cust.root.rotation.y=0;}
  say(cust,card?'💳 Card, please!':'💵 Here you go!');
  $('panel').hidden=false;clearInput();$('undo').disabled=true;
  if(!matchMedia('(pointer: coarse)').matches)$('answer').focus({preventScroll:true});
}
function close(){
  if(successTimer){clearTimeout(successTimer);successTimer=null;}
  const wasOpen=!!challenge;
  $('panel').hidden=true;challenge=null;activeCheckout=false;clearBelt();clearInput();refresh();if(!touchMode.matches)canvas.focus({preventScroll:true});
  if(wasOpen&&order)say(cust,orderBubble(order));
}
$('close').onclick=close;
function submit(){
  if(!challenge)return;
  const a=$('answer').value.trim();const valid=/^\d+(?:[.,]\d{0,2})?$/.test(a)||/^[.,]\d{1,2}$/.test(a);
  if(!valid||Math.round(Number(a.replace(',','.'))*100)!==challenge.expected){attempts++;streak=0;updateMood();$('feedback').textContent=attempts>=2?hintFor(challenge):'Not quite! Check the prices and try again.';$('feedback').classList.remove('good');tone(false);return;}
  const total=challenge.total,first=attempts===0;
  // Tips reward speed and getting it right first time. They go in the tip jar until closing time.
  const frac=Math.max(0,order.patience/order.maxPatience);
  let tip=(25+25*order.items.length)*frac*(first?1:.5);if(first&&streak+1>=3)tip*=1.5;if(owned.has('aquarium'))tip*=1.25;
  tip=Math.round(tip/25)*25;
  if(first){firstTry++;streak++;dayBest=Math.max(dayBest,streak);bestStreak=Math.max(bestStreak,streak);}
  cash+=total;sales++;lifetime++;dayEarn+=total;tipJar+=tip;dayTips+=tip;
  basket.forEach(i=>i.mesh.setEnabled(true));basket=[];clearHeld();clearBelt();
  $('feedback').textContent='Correct! Sale complete. Your store earned '+money(total)+'.'+(tip?' Tip: '+money(tip)+' 🪙':'');$('feedback').classList.add('good');challenge=null;
  $('submit').disabled=true;$('close').disabled=true;
  const leaving=order;order=null;refresh();monitor('SALE COMPLETE',money(total));chime([523,659,784,1047]);confetti();floatText('+'+money(total),'money');if(tip)setTimeout(()=>floatText('+'+money(tip)+' tip','tips'),350);
  if(cust){cust.state='leave';cust.target=1;cust.wave=1.2;say(cust,(streak>=3?'🔥 ':'')+'Thanks! 💛');leavers.push(cust);cust=null;}
  successTimer=setTimeout(()=>{successTimer=null;close();if(sales>=dayGoal()){dayDone=true;refresh();toast('That was the last customer today!',2200);setTimeout(endDay,1600);}else{spawnCustomer();toast(streak>=3?'🔥 '+streak+' in a row! Next customer coming.':'Next customer! Find their order.');}},1500);
}
function hintFor(c){
  if(c.card)return 'Try adding one price at a time. Write each running total on the receipt in your head!';
  return 'Count up from '+money(c.total)+' to '+money(c.paid)+'. How much did you add?';
}
$('submit').onclick=submit;
$('answer').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();submit();}});
document.querySelectorAll('[data-digit]').forEach(b=>b.addEventListener('click',()=>{
  if(!challenge)return;const digit=b.dataset.digit,a=$('answer');if(digit==='back')a.value=a.value.slice(0,-1);else if(a.value.length<7&&(digit!=='.'||!/[.,]/.test(a.value)))a.value+=digit;
}));
function orderBubble(o){return o.items.length>3?'🛒 '+o.items.length+' things, please!':o.items.map(i=>products[i].emoji).join(' ')+' please!';}
function spawnCustomer(){
  if(cust)disposeCustomer(cust);order=newOrder();order.maxPatience=patienceFor(order);order.patience=order.maxPatience;
  cust=makeCustomer(orderCount===1&&day===1?{skin:M.skin2,hair:M.hair,shirt:M.coral,pants:M.pants,hat:'sun'}:randomLook());
  say(cust,orderBubble(order));if(owned.has('bell'))chime([1319,1568],'sine',.18);
  refresh();
}
// ---- End of day: stars, the tip jar and the upgrade shop ----
function stars(){const r=sales?firstTry/sales:0;return r>=.9?3:r>=.6?2:1;}
function endDay(){
  if(!$('day-panel').hidden)return;
  paused=true;clearInput();cash+=tipJar;const tipsToday=tipJar;tipJar=0;
  const s=stars();$('day-title').textContent='Day '+day+' complete!';
  $('day-stars').textContent='★'.repeat(s)+'☆'.repeat(3-s);$('day-stars').setAttribute('aria-label',s+' out of 3 stars');
  $('day-stats').replaceChildren();
  for(const [k,v] of [['Customers served',String(sales)],['Sales',money(dayEarn)],['Tips from the jar',money(tipsToday)],['Right first time',firstTry+' of '+sales],['Best streak',String(dayBest)],['Store money',money(cash)]]){const row=document.createElement('div');row.className='receipt-line';const a=document.createElement('span');a.textContent=k;const b=document.createElement('strong');b.textContent=v;row.append(a,b);$('day-stats').append(row);}
  day++;writeSave();renderShop();$('next-day').textContent='Open Day '+day+' ▶';
  $('day-panel').hidden=false;chime([523,659,784,659,1047],'triangle',.16);confetti(80);refresh();
}
function renderShop(){
  const list=$('shop-list');list.replaceChildren();
  for(const u of UPGRADES){
    const row=document.createElement('div');row.className='shop-item'+(owned.has(u.id)?' owned':'');
    const icon=document.createElement('span');icon.className='shop-icon';icon.textContent=u.emoji;
    const text=document.createElement('div');const t=document.createElement('strong');t.textContent=u.name;const d=document.createElement('small');d.textContent=u.desc;text.append(t,d);
    const b=document.createElement('button');b.type='button';
    if(owned.has(u.id)){b.textContent='Owned ✓';b.disabled=true;}
    else{b.textContent='Buy '+money(u.cost);b.disabled=cash<u.cost;b.onclick=()=>buy(u);}
    row.append(icon,text,b);list.append(row);
  }
  $('shop-cash').textContent=money(cash);
}
function buy(u){if(owned.has(u.id)||cash<u.cost)return;cash-=u.cost;owned.add(u.id);applyUpgrades();writeSave();chime([784,988,1175]);renderShop();refresh();}
function startDay(){
  $('day-panel').hidden=true;paused=false;dayDone=false;sales=0;dayEarn=0;dayTips=0;firstTry=0;dayBest=0;streak=0;orderCount=Math.max(orderCount,2);
  disposeCustomer(cust);cust=null;for(const l of leavers)disposeCustomer(l);leavers=[];order=null;nextSpawn=clock+.6;cam.position.set(1,EYE,-5.8);cam.rotation.set(0,0,0);refresh();
  toast('Day '+day+': serve '+dayGoal()+' customers!',2200);if(!touchMode.matches)canvas.focus({preventScroll:true});
}
$('next-day').onclick=startDay;
function modalOpen(){return !$('panel').hidden||!$('day-panel').hidden;}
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
  const k=e.key.toLowerCase();if(modalOpen()){if(k==='escape'&&!$('panel').hidden&&!$('close').disabled)close();return;}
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
canvas.addEventListener('pointerdown',e=>{if(modalOpen()||look||e.button!==0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);look={id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType==='mouse')canvas.focus({preventScroll:true});});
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
function held(k){return keys.has(k)||[...pressedPointers.values()].includes(k);}
function animCustomer(c,dt){
  let walking=false;
  if(c.state==='enter'||c.state==='leave'){
    if(c.target===undefined)c.target=1;
    const route=c.state==='enter'?PATH:LEAVE,t=route[c.target],dx=t.x-c.x,dz=t.z-c.z,d=Math.hypot(dx,dz),step=1.55*dt;
    if(d<=step){c.x=t.x;c.z=t.z;
      c.target++;if(c.target>=route.length)c.state=c.state==='enter'?'wait':'gone';
    }else{c.x+=dx/d*step;c.z+=dz/d*step;walking=true;const want=Math.atan2(dx,dz);let diff=want-c.root.rotation.y;diff=Math.atan2(Math.sin(diff),Math.cos(diff));c.root.rotation.y+=diff*Math.min(1,dt*9);}
    c.root.position.set(c.x,0,c.z);
  }
  if(c.state==='wait'){let diff=-c.root.rotation.y;diff=Math.atan2(Math.sin(diff),Math.cos(diff));c.root.rotation.y+=diff*Math.min(1,dt*6);}
  c.phase=(c.phase||0)+dt*(walking?9:1.8);
  const swing=walking&&!reduceMotion?Math.sin(c.phase)*.55:0;
  c.legs[0].rotation.x=swing;c.legs[1].rotation.x=-swing;
  c.arms[0].rotation.x=-swing*.8;c.arms[1].rotation.x=swing*.8;
  c.body.position.y=reduceMotion?0:walking?Math.abs(Math.sin(c.phase))*.04:Math.sin(c.phase)*.012;
  if(c.wave>0){c.wave-=dt;c.arms[1].rotation.z=2.5+Math.sin(clock*14)*.35;}else c.arms[1].rotation.z=.15;
}
let moodTimer=0,sleepy=false;
function tick(){
  const dt=Math.min(engine.getDeltaTime()/1000,.10);clock+=dt;
  // Customers, doors and decorations keep moving even while a panel is open.
  if(cust)animCustomer(cust,dt);
  for(const l of leavers)animCustomer(l,dt);
  for(const l of leavers.filter(l=>l.state==='gone')){disposeCustomer(l);}
  leavers=leavers.filter(l=>l.state!=='gone');
  const near=[cust,...leavers].some(c=>c&&Math.hypot(c.x-DOOR.x,c.z-DOOR.z)<1.5)||(cam.position.z<-5.9&&Math.abs(cam.position.x)<1.6);
  for(const d of doors){d.open+=((near?1:0)-d.open)*Math.min(1,dt*6);d.mesh.position.x=d.side*(.55+.98*d.open);}
  if(!reduceMotion){
    whale.rotation.y+=dt*.16;whale.position.y=3.05+Math.sin(clock*.8)*.05;whale.rotation.z=Math.sin(clock*.6)*.05;
    waveTex.uOffset=(waveTex.uOffset+dt*.03)%1;
    if(decor.aquarium)for(const f of decor.aquarium.fish){const a=clock*f.speed+f.phase;f.node.position.set(decor.aquarium.x+Math.sin(a*1.3)*.22,f.h+Math.sin(a*2)*.05,decor.aquarium.z+Math.cos(a)*.72);f.node.rotation.y=Math.atan2(Math.sin(a)*.72,Math.cos(a*1.3)*.286);}
    if(decor.bunting){const k=.75+Math.sin(clock*3)*.25;decor.bunting.bulbMat.emissiveColor.set(k,k*.88,k*.45);}
  }
  if(decor.bell){decor.bell.rotation.z=near&&!reduceMotion?Math.sin(clock*18)*.3:decor.bell.rotation.z*.9;}
  if(paused)return;
  if(nextSpawn>=0&&clock>=nextSpawn){nextSpawn=-1;spawnCustomer();}
  if(order&&cust&&cust.state==='wait'&&!activeCheckout){
    order.patience=Math.max(0,order.patience-dt);
    if(order.patience===0&&!sleepy){sleepy=true;say(cust,'😴 I can wait…');}
  }
  if(order&&order.patience>0)sleepy=false;
  moodTimer-=dt;if(moodTimer<=0){moodTimer=.25;updateMood();}
  if(!activeCheckout){
    const f=Number(held('w')||held('arrowup'))-Number(held('s')||held('arrowdown'))+joyY;
    const r=Number(held('d')||held('arrowright'))-Number(held('a')||held('arrowleft'))+joyX;
    const boost=owned.has('sneakers')?1.3:1;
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
    const checking=atCheckout()&&basket.length>0;
    reticle.setEnabled(!!target&&!checking);
    if(target&&!checking){reticle.position.set(target.mesh.position.x,target.mesh.position.y+.015,target.mesh.position.z);reticle.scaling.setAll(1+Math.sin(clock*6)*.08);}
    if(performance.now()>feedbackUntil||(checking&&validOrder())){
      if(!order){hint(dayDone?'Shop closed! Great work today.':'Your next customer is on the way…');$('action-text').textContent='Interact';}
      else if(checking){hint(validOrder()?'Checkout ready! Interact to pay.':'Order incomplete · collect the missing items',validOrder());$('action-text').textContent='Checkout';}
      else if(target){hint(target.p.name+' · '+money(target.p.price)+' · Interact to collect',true);$('action-text').textContent='Pick up';}
      else if(validOrder()){hint('Order complete! Head to the checkout near the front.');$('action-text').textContent='Interact';}
      else{hint('Find the items on '+order.name+"'s order · drag to look");$('action-text').textContent='Interact';}
    }
  }
}
function resize(){const dpr=touchMode.matches?1:Math.max(1,Math.min(1.4,window.devicePixelRatio||1));engine.setHardwareScalingLevel(1/dpr);engine.resize();cam.fov=canvas.clientWidth<canvas.clientHeight?(touchMode.matches?1.48:1.24):1.12;}
window.addEventListener('resize',resize);resize();
applyUpgrades();spawnCustomer();refresh();
if(day>1)toast('Welcome back! Day '+day+': serve '+dayGoal()+' customers.',2600);
scene.onBeforeRenderObservable.add(tick);
scene.executeWhenReady(()=>{$('loading').hidden=true;});
engine.runRenderLoop(()=>scene.render());
canvas.addEventListener('webglcontextlost',()=>fail('Graphics paused. Reload the page to reopen the shop.'));
})();
