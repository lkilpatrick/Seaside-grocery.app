// People: one shared model per body shape, with a face, hair and clothes painted for each person
// (render/paint.js), and their speech bubble. Shoppers and staff both come from makeCustomer.
import { SIZE, paintPicture } from './paint.js';
export function createPeople(ctx) {
const { B, scene, material, M, mesh, box, sphere, cylinder, node, shadow, fitText, DOOR, BUBBLE_LAYER, pickProxy } = ctx;
const C = B.Color3;
// Customers walk in from the boardwalk, wait at the register, then wave goodbye.
// More variety (v0.34): a wider range of skin tones, hair (a couple of fun dyes), beachy shirts and
// shorts, hats and sunglasses, everyone a slightly different height, and kids who tag along.
const SKINS=[M.skin,M.skin2,material('skin deep','#8D5A3B'),material('skin warm','#B5774F'),material('skin rich','#6B4129'),material('skin fair','#F1CBA8'),material('skin olive','#C49A6C')];
const HAIRS=[M.hair,material('hair black','#2B2A2E'),material('hair blond','#D9B46A'),material('hair red','#B4583A'),material('hair grey','#B9BCB8'),material('hair dark brown','#3E2A20'),material('hair auburn','#8A3B26'),material('hair sea dye','#3C9C9A'),material('hair pink dye','#E58CB0')];
const SHIRTS=[M.coral,M.blue,M.green,M.gold,M.pink,M.mint,material('lilac','#B79BDA'),material('stripe navy','#3E5C8A'),material('sunny yellow','#F7D44C'),material('aqua','#45C1C4'),material('tomato','#E2553F'),material('crisp white','#F4F1EA'),material('lime','#A6CF4F'),material('sky','#8CC8F0')];
const PANTS=[M.pants,material('khaki','#C9AE7C'),material('shorts teal','#2F7F7A'),material('plum','#6B4C6E'),material('white shorts','#E9E4D8'),material('light denim','#7E9DB4'),material('olive','#6E7748'),material('coral shorts','#E07A62')];
const HATS=['none','sun','captain','bucket','none','sun','cap','none'];
const CAPS=[M.coral,M.navy,M.teal,M.gold,material('cap red','#D84A3A')];
// People share one model per body shape and get their own small painted texture (face, hair,
// clothes). Same look = same material, so a busy shop still draws each person in one call.
// Each picture is about 700 KB on the graphics card, so it is freed when its last wearer leaves.
const painted=new Map(); // look -> {mat, tex, users}
const hexOf=m=>(m?.diffuseColor||m)?.toHexString?.()??null;
function paintPerson(model,assetId,colors,eyes=0){
  const a=ctx.assets.manifest.assets[assetId],meshes=model.root.getChildMeshes(),mesh=meshes.find(m=>m.material?.diffuseTexture);
  if(!a?.palette||!mesh)return;
  const keep=a.art?.keep||[],slots=a.palette.map(([name,hex])=>[name,(!keep.includes(name)&&colors[name])||hex]),key=[assetId,eyes,...slots.map(([,hex])=>hex)].join('|');
  let look=painted.get(key);
  if(!look){
    const mat=mesh.material.clone(assetId+' look '+key);
    const tex=new B.DynamicTexture('person picture',{width:SIZE.w,height:SIZE.h},scene,true);
    paintPicture(tex.getContext(),slots,{...a.art,eyes});tex.update(false);
    tex.wrapU=tex.wrapV=B.Texture.CLAMP_ADDRESSMODE;tex.anisotropicFilteringLevel=4;
    mat.diffuseTexture=tex;look={key,mat,tex,users:0};painted.set(key,look);
  }
  look.users++;model.look=look;
  const old=mesh.material;for(const m of meshes)if(m.material===old)m.material=look.mat;
}
function unpaint(model){
  const look=model?.look;if(!look)return;
  model.look=null;if(--look.users>0)return;
  painted.delete(look.key);look.tex.dispose();look.mat.dispose();
}
function lookColors(look,role){
  const c={Skin:hexOf(look.skin),Hair:hexOf(look.hair),Pants:hexOf(look.pants)};
  if(role){const vest=role==='cashier'?hexOf(M.teal):hexOf(CLERK_APRON);c.Vest=vest;c.Hat=vest;}
  else{c.Shirt=hexOf(look.shirt);c.Vest=c.Shirt;}
  for(const k in c)if(!c[k])delete c[k];
  return c;
}
// Hats and sunglasses: built on the person's root and moved to the Head bone's spot every frame
// (followHead), so they bob with the head. (Parenting them to the bone itself put them in the wrong
// place: the rig's bone space is mirrored.) Sizes are in metres for a full-size person, measured
// from the Head bone (the bottom of the skull) of the people made by tools/blender/people.py.
function headOf(model){return model.root.getChildTransformNodes(false).find(n=>/(^|[ .:_])Head$/.test(n.name))||null;}
const HAT={y:.325,r:.232}; // where a hat sits, and the size of a head with its hair
const lathe=(n,shape,m,p)=>mesh(n,'CreateLathe',{shape:shape.map(([r,y])=>new B.Vector3(r,y,0)),tessellation:28,closed:true,sideOrientation:B.Mesh.DOUBLESIDE},0,0,0,m,p);
function accessorize(model,look,body){
  const art=ctx.assets.manifest.assets[model.assetId]?.art||{},hatKind=art.hats===false?'none':look.hat;
  const head=headOf(model),wears=['sun','cap','bucket'].includes(hatKind);if(!head||(!wears&&!look.glasses))return null;
  const root=body.parent,acc=node('accessories',0,0,0,root),s=body.scaling.y;acc.scaling.setAll(s);
  const hat=node('hat',0,HAT.y,-.012,acc),r=HAT.r,ribbon=look.capColor||M.coral;hat.scaling.z=1.04;
  if(hatKind==='sun'){
    lathe('sun hat',[[r-.01,-.005],[.31,-.028],[.4,-.03],[.405,-.018],[.31,-.008],[r+.004,.012],[r-.004,.09],[r-.025,.16],[r-.075,.2],[.07,.212],[0,.213]],M.straw,hat);
    lathe('hat ribbon',[[r+.01,.006],[r+.012,.055],[r-.01,.06]],ribbon,hat);hat.rotation.x=-.08;
  }else if(hatKind==='cap'){
    lathe('cap crown',[[r-.02,-.03],[r+.006,-.028],[r+.006,.04],[r-.02,.115],[r-.075,.175],[r-.16,.207],[0,.214]],ribbon,hat);
    sphere('cap button',0,.216,0,.035,.02,.035,M.white,hat);
    const peak=sphere('cap peak',0,-.018,.24,.32,.024,.27,ribbon,hat);peak.rotation.x=.12;
  }else if(hatKind==='bucket'){
    lathe('bucket hat',[[r+.085,-.055],[r+.09,-.045],[r+.012,.035],[r-.012,.15],[r-.05,.185],[0,.192]],look.capColor||M.gold,hat);
    lathe('bucket hat band',[[r+.012,.035],[r+.014,.06],[r,.064]],M.white,hat);
  }
  // Sunglasses rest on top of the hair (or the hat), so everyone's eyes stay in view.
  if(look.glasses){
    const g=node('sunglasses',0,wears?.41:.375,wears?.232:.205,acc);g.rotation.x=wears?-.12:-.5;
    for(const x of [-.075,.075]){const l=cylinder('sunglass lens',x,0,0,.115,.115,.02,M.dark,g,18);l.rotation.x=Math.PI/2;const f=mesh('sunglass rim','CreateTorus',{diameter:.118,thickness:.018,tessellation:18},x,0,0,ribbon,g);f.rotation.x=Math.PI/2;}
    box('sunglass bridge',0,.012,0,.04,.014,.016,ribbon,g);
  }
  return {acc,head,root,s};
}
const tmpV=new B.Vector3();
function followHead(a){
  if(!a)return;
  // The head's position in the person's own space (they only ever turn about the vertical axis).
  const hp=a.head.getAbsolutePosition(),r=a.root,dx=hp.x-r.position.x,dz=hp.z-r.position.z,c=Math.cos(-r.rotation.y),sn=Math.sin(-r.rotation.y);
  tmpV.set(dx*c+dz*sn,hp.y-r.position.y,-dx*sn+dz*c);a.acc.position.copyFrom(tmpV);
}
function setupClips(model,assetId,name){
  const clips={};
  const names=ctx.assets.manifest.assets[assetId].animations;
  for(const group of model.animations){
    const role=Object.keys(names).find(key=>group.name===name+' '+names[key]);
    if(!role){group.dispose();continue;}
    for(const t of group.targetedAnimations){const n=t.target;if(t.animation.targetProperty==='rotationQuaternion'&&n&&!n.rotationQuaternion)n.rotationQuaternion=B.Quaternion.FromEulerVector(n.rotation||B.Vector3.Zero());}
    group.enableBlending=!ctx.reduceMotion;group.blendingSpeed=.16;clips[role]=group;
  }
  model.animations=Object.values(clips);
  return clips;
}
// A kid who tags along behind a shopper: only looks, never in the simulation. They follow the
// grown-up's footsteps (a short trail), so they go round shelves the same way.
const KID_SCALE=.6;
function makeKid(look,assetId){
  const root=node('kid',DOOR.x,0,-8.4),body=node('kid body',0,0,0,root);body.scaling.setAll(KID_SCALE);
  const name='kid '+root.uniqueId,model=ctx.assets.instantiate(assetId,body,name);
  if(!model){root.dispose();return null;}
  const clips=setupClips(model,assetId,name);
  model.assetId=assetId;paintPerson(model,assetId,lookColors(look.kidLook),look.kidLook.eyes);
  const acc=look.kidLook.hat==='cap'?accessorize(model,look.kidLook,body):null;
  const ground=shadow(0,0,.45,.35);ground.parent=root;ground.position.y=.016;
  return {root,body,model,clips,clip:null,x:DOOR.x,z:-8.4,acc};
}
function updateKid(c,dt,pace,play,stride){
  followHead(c.acc);
  const k=c.kid;if(!k)return;
  const t=c.trail||(c.trail=[{x:c.x,z:c.z}]),last=t[t.length-1];
  if(Math.hypot(c.x-last.x,c.z-last.z)>.06){t.push({x:c.x,z:c.z});if(t.length>60)t.shift();}
  // The spot about 0.8 m back along the grown-up's footsteps.
  let need=.8,tx=t[0].x,tz=t[0].z;
  for(let i=t.length-1;i>0;i--){const a=t[i],b=t[i-1],seg=Math.hypot(a.x-b.x,a.z-b.z);if(seg>=need){tx=a.x+(b.x-a.x)*need/seg;tz=a.z+(b.z-a.z)*need/seg;need=0;break;}need-=seg;}
  if(need>0&&t.length===1){tx=c.x;tz=c.z-.8;}
  const dx=tx-k.x,dz=tz-k.z,d=Math.hypot(dx,dz),max=(pace*1.3+Math.max(0,d-.2)*4)*dt+(d>4?d:0);
  if(d>max){k.x+=dx/d*max;k.z+=dz/d*max;}else{k.x=tx;k.z=tz;}
  k.root.position.set(k.x,0,k.z);
  const moving=d>.04;
  if(moving){let diff=Math.atan2(dx,dz)-k.root.rotation.y;diff=Math.atan2(Math.sin(diff),Math.cos(diff));k.root.rotation.y+=diff*Math.min(1,dt*9);}
  else{let diff=Math.atan2(c.x-k.x,c.z-k.z)-k.root.rotation.y;diff=Math.atan2(Math.sin(diff),Math.cos(diff));k.root.rotation.y+=diff*Math.min(1,dt*4);}
  play(k,moving?'walk':'idle',moving?stride/KID_SCALE:1);
  followHead(k.acc);
}
function makeCustomer(look,assetId,role){
  const root=node('customer',DOOR.x,0,-7.7);
  const body=node('customer body',0,0,0,root);
  const name='person '+root.uniqueId;
  const model=ctx.assets.instantiate(assetId,body,name);
  const clips={};let acc=null;
  if(model){
    const names=ctx.assets.manifest.assets[assetId].animations;
    for(const group of model.animations){
      const role=Object.keys(names).find(key=>group.name===name+' '+names[key]);
      if(!role){group.dispose();continue;}
      // Blending copies each bone's current value first; a bone with no rotation quaternion yet
      // (some converted rigs) made Safari throw "null is not an object (s.clone)". Give them one.
      for(const t of group.targetedAnimations){const n=t.target;if(t.animation.targetProperty==='rotationQuaternion'&&n&&!n.rotationQuaternion)n.rotationQuaternion=B.Quaternion.FromEulerVector(n.rotation||B.Vector3.Zero());}
      group.enableBlending=!ctx.reduceMotion;
      group.blendingSpeed=.16;
      clips[role]=group;
    }
    model.animations=Object.values(clips);
    model.assetId=assetId;paintPerson(model,assetId,lookColors(look,role),look.eyes);
    if(!role){body.scaling.setAll(look.scale||1);acc=accessorize(model,look,body);}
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
  const kid=!role&&model&&look.kidLook?makeKid(look,look.kidAsset||assetId):null;
  return {root,body,model,clips,legs,arms:armsList,bubbleTex,bubbleMat,bubble,state:'active',x:DOOR.x,z:-7.7,wave:0,kid,acc};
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
  unpaint(c.model);unpaint(c.kid?.model);
  for(const group of c.model?.animations||[])group.dispose();
  c.bubbleTex.dispose();c.bubbleMat.dispose();c.root.dispose(false,false);
  for(const skeleton of c.model?.skeletons||[])skeleton.dispose();
  if(c.kid){for(const g of c.kid.model.animations||[])g.dispose();c.kid.root.dispose(false,false);for(const s of c.kid.model.skeletons||[])s.dispose();c.kid=null;}
}
// Turns a shopper's look number into an outfit, so the same customer always looks the same.
// Bits: skin 0-3, hair 4-7, shirt 8-11, pants 12-15, hat 16-18, glasses 19-21, height 22-24,
// cap colour 25-27, kid 28-31 (about one shopper in four brings a kid).
function lookFor(o,shoppers=[]){
  if(o.tutorial&&o.name==='Alex')return {skin:M.skin2,hair:M.hair,shirt:M.coral,pants:M.pants,hat:'sun',scale:1,eyes:1};
  const n=o.look>>>0,at=(list,shift,bits=4)=>list[((n>>>shift)&((1<<bits)-1))%list.length];
  const look={skin:at(SKINS,0),hair:at(HAIRS,4),shirt:at(SHIRTS,8),pants:at(PANTS,12),hat:at(HATS,16,3),glasses:((n>>>19)&7)<2,
    scale:.92+((n>>>22)&7)*.023,capColor:at(CAPS,25,3),eyes:(Math.imul(n,40503)>>>7)%7};
  if(((n>>>28)&15)<4&&!o.tutorial){
    const k=Math.imul(n,2654435761)>>>0,kat=(list,shift)=>list[((k>>>shift)&15)%list.length];
    look.kidLook={skin:look.skin,hair:(k&1)?look.hair:kat(HAIRS,4),shirt:kat(SHIRTS,8),pants:kat(PANTS,12),hat:(k>>>16)&1?'cap':'none',capColor:kat(CAPS,20),eyes:(k>>>9)%7};
    if(shoppers.length)look.kidAsset=shoppers[(k>>>24)%shoppers.length];
  }
  return look;
}
const CLERK_APRON=material('clerk apron','#EB8A44');
return { SKINS, HAIRS, SHIRTS, PANTS, HATS, CLERK_APRON, paintPerson, lookColors, makeCustomer, say, disposeCustomer, lookFor, updateKid };
}
