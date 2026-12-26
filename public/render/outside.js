// Outside the shop (art pass): sand all round, the sea, a boardwalk, palms, grass and a sea haze.
import { paintBeach } from './scenery.js';
import { FLOOR } from '../sim/index.js';
export function buildOutside(ctx) {
const { B, scene, rnd, material, M, mesh, box, sphere, cylinder, node, texMaterial, groundLight } = ctx;
const C = B.Color3;
function sandAround(ground,holes,size){
  const line=(a,b)=>[...new Set([-size/2,...holes.flatMap(h=>[h[a],h[b]]),size/2])].sort((p,q)=>p-q),xs=line(0,1),zs=line(2,3);
  const positions=[],normals=[],uvs=[],indices=[];
  for(const z of zs)for(const x of xs){positions.push(x,0,z);normals.push(0,1,0);uvs.push(x/size+.5,z/size+.5);}
  for(let j=0;j+1<zs.length;j++)for(let i=0;i+1<xs.length;i++){
    const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2;if(holes.some(h=>x>h[0]&&x<h[1]&&z>h[2]&&z<h[3]))continue;
    const a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;indices.push(b,d,c,a,b,c);}
  Object.assign(new B.VertexData(),{positions,normals,uvs,indices}).applyToMesh(ground);
}
// Outside (art pass: the shop floated in an empty teal void). Sand all round, the sea to the south and
// west with foam where the waves land, a boardwalk from the front door, dune grass and a few palms.
// One 120 m ground plane, painted at about 8 px a metre; it sits just under the floors and plots.
// These simple palms are swapped for the modelled ones once the decor has loaded (see decor.js).
const palms=[];
{
  const before=new Set(scene.meshes);
  const SIZE=120,CX=3,CZ=3;
  const ground=texMaterial('beach',1024,1024,(ctx,W,H)=>{
    const px=W/SIZE;paintBeach(ctx,W,H,x=>(x-CX+SIZE/2)*px,z=>(z-CZ+SIZE/2)*px,rnd);
  });
  const beach=mesh('beach','CreateGround',{width:SIZE,height:SIZE},CX,-.03,CZ,groundLight.add(ground.material));beach.isPickable=false;beach.receiveShadows=false;
  // No sand is drawn under the shop: its floor always covers it. (The gap stops half a metre inside
  // the walls, so nothing shows from the side.)
  sandAround(beach,[[FLOOR.minX+.5-CX,FLOOR.maxX-.5-CX,FLOOR.minZ+.5-CZ,FLOOR.maxZ-.5-CZ]],SIZE);
  // The boardwalk from the front door down to the beach.
  const planks=texMaterial('boardwalk planks',128,512,(ctx,W,H)=>{ctx.fillStyle='#A8683C';ctx.fillRect(0,0,W,H);for(let y=0;y<H;y+=32){ctx.fillStyle=`rgb(${222+rnd()*16},${166+rnd()*14},${108+rnd()*12})`;ctx.fillRect(0,y+2,W,28);ctx.fillStyle='#9A5F3C';ctx.fillRect(10,y+14,3,3);ctx.fillRect(W-13,y+14,3,3);}});
  planks.texture.vScale=2.5;planks.texture.wrapV=B.Texture.WRAP_ADDRESSMODE;
  const walk=mesh('boardwalk','CreateGround',{width:3.2,height:8},0,.02,-11.6,groundLight.add(planks.material));walk.isPickable=false;
  for(const sx of [-1.7,1.7])for(let z=-8;z>=-15;z-=1.75){cylinder('boardwalk post',sx,.35,z,.16,.18,.7,M.edge);}
  for(const sx of [-1.7,1.7])box('boardwalk rail',sx,.66,-11.5,.08,.08,7,M.wood);
  // Palms and dune grass outside the plots for sale.
  const trunk=material('palm trunk','#C98850'),frond=material('palm frond','#4FAE5B'),frond2=material('palm frond light','#7FCB62'),grass=material('dune grass','#8CCB62');
  const palm=(x,z,h,lean)=>{const r=node('palm',x,0,z);r.rotation.y=rnd()*Math.PI*2;palms.push({x,z,h,turn:r.rotation.y});let y=0,dx=0;
    for(let i=0;i<6;i++){const seg=cylinder('palm trunk',dx,y+h/12,0,.26-i*.02,.3-i*.02,h/6+.04,trunk,r,10);seg.rotation.z=-lean*.5;dx+=lean*h/12;y+=h/6;}
    for(let i=0;i<7;i++){const piv=node('frond pivot',dx,y,0,r);piv.rotation.y=i/7*Math.PI*2;piv.rotation.z=-.38-rnd()*.15;sphere('palm frond',.95,0,0,1.9,.07,.45,i%2?frond:frond2,piv);}
    sphere('coconuts',dx,y-.12,0,.32,.22,.32,material('coconut','#8F5A3E'),r);return r;};
  palm(-11,-9.5,4.6,.18);palm(-12.5,-3,5.2,-.12);palm(-11.5,6,4.4,.15);palm(17.5,-9,4.8,-.16);palm(18.5,4,5,.1);palm(5.5,-11.5,4.2,.2);palm(-5.5,-12,4.6,-.18);
  // Dune grass: little tufts of thin blades.
  for(let k=0;k<40;k++){const a=rnd()*Math.PI*2,rr=12+rnd()*7,x=3+Math.cos(a)*rr*1.1,z=3+Math.sin(a)*rr;if(z<-12.5||x<-12)continue;const t=node('dune grass',x,0,z);for(let b=0;b<5;b++){const c=cylinder('grass blade',0,.26,0,0,.2,.55+rnd()*.35,grass,t,5);c.rotation.z=(rnd()-.5)*.9;c.rotation.x=(rnd()-.5)*.9;c.position.x=(rnd()-.5)*.36;c.position.z=(rnd()-.5)*.36;}}
  // Merge the outdoor pieces by material (palms and grass are many small parts) so phones draw them in a few calls.
  const byMat=new Map();for(const m of scene.meshes)if(!before.has(m)&&m.material&&m.getTotalVertices()>0&&m.name!=='beach'){if(!byMat.has(m.material))byMat.set(m.material,[]);byMat.get(m.material).push(m);}
  for(const list of byMat.values())if(list.length>1){for(const m of list)m.computeWorldMatrix(true);const merged=B.Mesh.MergeMeshes(list,true,true);if(merged){merged.isPickable=false;merged.freezeWorldMatrix();merged.name='outside '+merged.material.name;}}
}
// A light sea haze in the distance, the colour of the sky.
scene.fogMode=B.Scene.FOGMODE_LINEAR;scene.fogStart=38;scene.fogEnd=85;scene.fogColor=new C(.66,.87,.95);
return palms;
}
