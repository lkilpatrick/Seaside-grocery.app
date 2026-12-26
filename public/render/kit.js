// The shop's building blocks: shared materials and helpers that make boxes, signs, painted
// textures and plants. Every scene module draws with these, so the look stays consistent.
export function createKit(B, scene) {
const C = B.Color3;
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
  cream:material('cream','#FFF1D2'),white:material('white','#FFFDF6'),wall:material('wall','#BDE8E2'),
  teal:material('teal','#2BB3A8'),deep:material('deep teal','#1B7F86'),wood:material('birch','#E2AC6E'),
  edge:material('wood edge','#C98850'),dark:material('charcoal','#3D4B70'),metal:material('metal','#B4C6DC'),
  red:material('apple red','#F2503F'),green:material('leaf','#62BE5A'),yellow:material('banana','#FFD24A'),
  bread:material('bread','#D88B47'),breadLight:material('bread crumb','#FFE0A1'),blue:material('milk blue','#56C7E8'),
  gold:material('warm gold','#FFCF5C'),skin:material('skin','#C88D64'),skin2:material('skin light','#E8B88F'),
  hair:material('hair','#604B3E'),pants:material('denim','#476878'),shoe:material('sneakers','#F3F4E9'),
  coral:material('coral','#FF7F6B'),plant:material('plant','#4FAE5B'),lamp:material('lamp','#FFF5D7',{emissive:'#BBAF89'}),
  pink:material('strawberry','#FF9DBE'),mint:material('mint','#A8E6CF'),navy:material('navy','#2E4A7A'),straw:material('straw hat','#E9C98B'),
  glass:material('glass','#A7D5DA',{alpha:.23}),shadow:material('contact shadow','#485C55',{alpha:.14,unlit:true})
};
function mesh(name,shape,options,x,y,z,m,parent=null){
  const o=B.MeshBuilder[shape](name,options,scene); if(parent)o.parent=parent;o.position.set(x,y,z);o.material=m;
  o.isPickable=false;return o;
}
function box(n,x,y,z,w,h,d,m,p=null){return mesh(n,'CreateBox',{width:w,height:h,depth:d},x,y,z,m,p);}
// A wall: the painted wallpaper stands upright on every side (plain boxes turn it on the end faces).
function wallBox(n,x,y,z,w,h,d,m){return mesh(n,'CreateBox',{width:w,height:h,depth:d,wrap:true},x,y,z,m);}
// Small round things need fewer facets to look round.
function sphere(n,x,y,z,sx,sy,sz,m,p=null){const big=Math.max(sx,sy,sz),o=mesh(n,'CreateSphere',{diameter:1,segments:big<.3?5:big<.8?7:10},x,y,z,m,p);o.scaling.set(sx,sy,sz);return o;}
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
  const draw=(ctx,W,H)=>{
    ctx.fillStyle=theme;ctx.fillRect(0,0,W,H);ctx.strokeStyle='#f9df94';ctx.lineWidth=5;ctx.strokeRect(9,9,W-18,H-18);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff9e9';
    fitText(ctx,label,W/2,sub?76:96,W-60,sub?100:150,58,30);
    if(sub){ctx.fillStyle='#f9df94';fitText(ctx,sub,W/2,136,W-60,40,30,20,{lines:1});}
  };
  const {texture,material}=texMaterial(n,768,192,draw,true);
  const plane=panel(n,x,y,z,w,h,material,rotation,parent);
  // Shelf meshes are merged. Repaint the existing texture without rebuilding
  // the shelf or adding new materials every time a price button is pressed.
  plane.setSubtitle=value=>{sub=value;draw(texture.getContext(),768,192);texture.update();};
  return plane;
}
// A plant's leaves are one mesh, so they are drawn in one go.
function plant(x,z){const leaves=[];const p=node('potted plant',x,0,z);cylinder('pot',0,.24,0,.48,.33,.48,M.coral,p);cylinder('soil',0,.49,0,.40,.40,.025,M.edge,p);for(let i=0;i<6;i++){const a=i*Math.PI/3;const o=sphere('leaf',Math.cos(a)*.19,.75+(i%2)*.14,Math.sin(a)*.19,.19,.64,.12,M.plant,p);o.rotation.z=Math.cos(a)*.5;o.rotation.x=Math.sin(a)*.5;leaves.push(o);}
  for(const o of leaves)o.computeWorldMatrix(true);const all=B.Mesh.MergeMeshes(leaves,true,true);all.name='leaf';all.isPickable=false;all.setParent(p);shadow(x,z,.65,.65);obstacle(x,z,.45,.45);return p;}
return { material, materials, M, mesh, box, wallBox, sphere, cylinder, node, obstacle, shadow, texMaterial, artMaterial, fitText, panel, sign, plant };
}
