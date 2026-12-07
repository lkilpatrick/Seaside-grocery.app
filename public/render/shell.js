// The shop itself: the painted floor, plank-and-wallpaper walls, ceiling, windows with a
// sea view and the main sign.
export function buildShell(ctx) {
const { B, material, M, mesh, box, texMaterial, panel, sign } = ctx;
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
return { rnd, drawTiles, floor, wallpaper, PAPERS, seaPaper, creamPaper, view };
}
