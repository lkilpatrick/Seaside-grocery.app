// Shop dressing: modelled props, painted pictures, the produce stand, the wall clock and the
// decor of each bought room. Scene-only: footprints that block walking live in sim/layout.js.
// ctx.S and ctx.assets are read when used (the state and the model loader arrive later).
export function createDecor(ctx) {
const { B, M, mesh, box, sphere, cylinder, node, texMaterial, fitText, panel, plant, wallGroups, baseWalls, BASE_WALL, DECOR, decorShown, fixtureRect, dayGoal, updateCutaway, syncPlots, PAPERS, wallpaper, lifeRing } = ctx;
// ---- Shop dressing (art pass): modelled props, painted pictures, a clock and a surfboard ----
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
  if(!ctx.assets.instantiate('decor.'+id,o,id)){o.dispose();return null;}return o;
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
  // Palms on the beach: the modelled ones take the place of the simple drawn ones.
  {const r=node('decor palms');const got=(ctx.palms||[]).map(p=>decorModel('palm',r,p.x,0,p.z,p.turn,p.h/4.6)).some(Boolean);
   if(got){for(const m of [...ctx.scene.meshes])if(/^outside (palm|coconut)/.test(m.name))m.dispose();bakeDecor(r,null,{base:false});}else r.dispose();}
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
  if(!ctx.S)return;const shown=new Set(decorShown(ctx.S.layout).map(d=>d.id));
  for(const [id,g] of decorFloor)g.setEnabled(shown.has(id));
  if(decorRug){const r={minX:-3.75,maxX:-2.25,minZ:.68,maxZ:2.92};decorRug.setEnabled(!ctx.S.layout.fixtures.some(f=>{const o=fixtureRect(f);return o.minX<r.maxX&&o.maxX>r.minX&&o.minZ<r.maxZ&&o.maxZ>r.minZ;}));}
}
function loadDecor(){
  const ids=Object.values(ctx.assets.manifest.decor||{});if(!ids.length)return;
  ctx.assets.preload(ids,20000).then(()=>{try{placeDecor();}catch(e){console.warn('Shop decor skipped: '+(e?.message||e));}});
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
  if(at!=null)ctx.plotParts.push(pivot);
  return set;
}
function dayHour(){
  if(!ctx.S)return 9;const goal=dayGoal(ctx.S)||1,t=ctx.S.today||{};
  const p=ctx.S.dayDone?1:Math.min(1,Math.max((t.sales||0)/goal,(t.visits?.length||0)/(2*goal)));
  return 9+8*p;
}
function updateClock(dt){
  const want=dayHour();clockShown+=(want-clockShown)*Math.min(1,dt*1.5);if(want<clockShown-1)clockShown=want; // a new day jumps back to 9
  if(!clockHands.length)return;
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
  for(const m of bakeDecor(root,side,{base:false,at:sg.at}))ctx.plotParts.push(m);
}
function roomFloor(id,build){
  const root=node('decor '+id);build(root);
  const g=node('decor '+id,0,0,0);g.metadata={shared:true};for(const m of bakeDecor(root,null,{base:false})){m.parent=g;}
  decorFloor.set(id,g);ctx.plotParts.push(g);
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
  const owned=ctx.S.layout.plots;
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
return { syncDecor, loadDecor, dressRooms, paperFor, updateClock, dayHour,
  get ready() { return decorReady; }, get clockShown() { return clockShown; }, clockHands, decorFloor };
}
