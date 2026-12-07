// Outside the shop (art pass): sand all round, the sea, a boardwalk, palms, grass and a sea haze.
export function buildOutside(ctx) {
const { B, scene, rnd, material, M, mesh, box, sphere, cylinder, node, texMaterial } = ctx;
const C = B.Color3;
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
}
