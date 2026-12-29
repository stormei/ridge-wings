import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {PixelField} from '../../src/rendering/babylon/pixel-field.js';

class Weave extends PixelField {
 create(scene){
  const {data,width,height}=this.image;
  const map=new RawTexture(data,width,height,this.format,scene,true,false,Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
  map.gammaSpace=false;
  map.coordinatesIndex=this.channel;
  map.wrapU=map.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;
  map.uScale=map.vScale=24;
  return map;
 }
}

function gaiterFinish(source,leather){
 const material=source.clone();
 material.sheenColor=new Color3();
 if(leather){
  material.name='AS 33 Me | charcoal leather gaiter';
  material.roughness=.68;material.metalness=0;material.specularIntensity=.43;
  material.sheen=.08;material.sheenColor=Color3.FromInts(105,97,91).toLinearSpace(true);material.sheenRoughness=.8;
  return material;
 }
 material.name='AS 33 | woven charcoal stick gaiter';
 material.roughness=.96;material.metalness=0;material.specularIntensity=.22;
 material.sheen=.17;material.sheenColor=Color3.FromInts(104,100,97).toLinearSpace(true);material.sheenRoughness=.94;
 if(source.normalMap && source.map)return material;
 // The authored trim UV spans 65 mm per repeat. Tile a small woven swatch,
 // with mipmaps so individual threads disappear smoothly at pilot distance.
 const size=32,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const warp=Math.cos(x*Math.PI/4),weft=Math.cos(y*Math.PI/4);
  const cross=(Math.floor(x/8)+Math.floor(y/8))%2;
  const h=Math.round(128+50*(cross?warp:weft)+16*(cross?weft:warp));
  pixels.set([h,h,h,255],4*(y*size+x));
 }
 const bump=new Weave(pixels,size,size,Constants.TEXTUREFORMAT_RGBA);
 bump.channel=source.normalMap?.channel??1;
 material.bumpMap=bump;material.bumpScale=.00009;
 return material;
}

export function bindAS33Gaiter(model){
 const boot=model.getObjectByName('Stick_|_gathered_red_leather_gaiter'),stick=model.getObjectByName('Stick_roll_pivot');
 const leather=Boolean(model.getObjectByName('Stick_|_fixed_gaiter_mounting_tunnel'));
 boot.material=gaiterFinish(boot.material,leather);
 boot.updateWorldMatrix(true,false);stick.updateWorldMatrix(true,false);
 const bind=Matrix.FromArray(boot.matrixWorld.elements).multiply(Matrix.FromArray(stick.matrixWorld.elements).invert());
 const motion=Matrix.Identity(),base=Matrix.Identity(),shaft=Matrix.Identity();
 const damping=leather ? .28:.955,shapeRetention=leather ? .17:.018;
 const geometry=boot.geometry,pos=geometry.attributes.position,normal=geometry.attributes.normal;
 geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.085;
 const {min,max}=geometry.boundingBox,rest=[],current=[],previous=[],free=[],renderToParticle=[],lookup=new Map();
 const hem=new Vector3(),collar=new Vector3();let hemCount=0,collarCount=0;
 // Weld UV and shading splits for the solver only. The rendered mesh keeps its AO and UVs.
 for(let i=0;i<pos.count;i++){
  const p=new Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)),key=p.asArray().map(v=>Math.round(v*1e6)).join(',');
  if(!lookup.has(key)){
   lookup.set(key,rest.length);rest.push(p);current.push(p.clone());previous.push(p.clone());
   const low=p.y<min.y+.0001,high=p.y>max.y-.0001;free.push(!low&&!high);
   if(low){hem.addInPlace(p);hemCount++;}if(high){collar.addInPlace(p);collarCount++;}
  }
  renderToParticle.push(lookup.get(key));
 }
 hem.scaleInPlace(1/hemCount);collar.scaleInPlace(1/collarCount);
 const upper=rest.map(p=>p.y>max.y-.0001),links=[],edges=new Map(),triangles=[];
 function link(a,b,stiffness,slack){
  if(a===b||(!free[a]&&!free[b]))return;
  links.push({a,b,length:Vector3.Distance(rest[a],rest[b])*slack,stiffness});
 }
 function edge(a,b,opposite){
  const key=Math.min(a,b)*rest.length+Math.max(a,b);
  if(edges.has(key)){
   // A soft constraint across the shared edge resists sharp bending.
   link(edges.get(key),opposite,leather ? .58:.22,1);return;
  }
  edges.set(key,opposite);
  const along=Math.abs(rest[a].y-rest[b].y)>.0025;
  link(a,b,.87,along?1.018:1.006);
 }
 const indices=geometry.index.array;
 for(let i=0;i<indices.length;i+=3){
  const a=renderToParticle[indices[i]],b=renderToParticle[indices[i+1]],c=renderToParticle[indices[i+2]];
  triangles.push(a,b,c);edge(a,b,c);edge(b,c,a);edge(c,a,b);
 }
 const delta=new Vector3(),newCollar=new Vector3(),axis=new Vector3(),radial=new Vector3(),cross=new Vector3();
 const particleNormals=rest.map(()=>new Vector3());
 const support=rest.map(p=>(p.y-min.y)/(max.y-min.y));
 const formed=new Vector3();
 const h=1/120;let remainder=0,initialized=false;
 function pins(){
  for(let i=0;i<rest.length;i++)if(upper[i])Vector3.TransformCoordinatesToRef(rest[i],motion,current[i]);
 }
 function step(){
  for(let i=0;i<current.length;i++)if(free[i]){
   const p=current[i];p.subtractToRef(previous[i],delta).scaleInPlace(damping);
   previous[i].copyFrom(p);p.addInPlace(delta);p.y-=9.81*h*h;
   // The sewn boot retains its tapered cut under gravity while the free
   // panels settle around the moving shaft.
   Vector3.TransformCoordinatesToRef(rest[i],motion,formed);
   Vector3.LerpToRef(formed,rest[i],1-support[i],formed);
   Vector3.LerpToRef(p,formed,shapeRetention,p);
  }
  for(let pass=0;pass<5;pass++){
   for(const {a,b,length,stiffness} of links){
    current[b].subtractToRef(current[a],delta);const distance=delta.length();
    if(distance<1e-8)continue;
    // A woven panel resists stretching more than compression. Slack can buckle
    // on the inside of a turn while the opposite side carries tension.
    const response=distance<length?stiffness*(leather ? .72:.32):stiffness;
    delta.scaleInPlace(response*(distance-length)/(distance*(Number(free[a])+Number(free[b]))));
    if(free[a])current[a].addInPlace(delta);if(free[b])current[b].subtractInPlace(delta);
   }
   // Keep the fabric outside the shaft and above the socket lip.
   for(let i=0;i<current.length;i++)if(free[i]){
    const p=current[i];p.y=Math.max(p.y,min.y+.00035);
    p.subtractToRef(hem,radial);axis.scaleAndAddToRef(-radial.dot(axis),radial);
    const r=radial.length();if(r>1e-7&&r<.013)radial.scaleAndAddToRef((.013-r)/r,p);
   }
  }
 }
 function display(){
  for(const n of particleNormals)n.set(0,0,0);
  for(let i=0;i<triangles.length;i+=3){
   const a=triangles[i],b=triangles[i+1],c=triangles[i+2];
   current[b].subtractToRef(current[a],cross);current[c].subtractToRef(current[a],delta);
   Vector3.CrossToRef(cross,delta,cross);
   particleNormals[a].addInPlace(cross);particleNormals[b].addInPlace(cross);particleNormals[c].addInPlace(cross);
  }
  for(const n of particleNormals)n.normalize();
  for(let i=0;i<pos.count;i++){
   const j=renderToParticle[i],p=current[j],n=particleNormals[j];pos.setXYZ(i,p.x,p.y,p.z);normal.setXYZ(i,n.x,n.y,n.z);
  }
  pos.needsUpdate=normal.needsUpdate=true;
 }
 return function update(dt){
  boot.updateWorldMatrix(true,false);stick.updateWorldMatrix(true,false);
  Matrix.FromArrayToRef(boot.matrixWorld.elements,0,base);base.invert();
  Matrix.FromArrayToRef(stick.matrixWorld.elements,0,shaft);
  bind.multiplyToRef(shaft,motion);motion.multiplyToRef(base,motion);
  Vector3.TransformCoordinatesToRef(collar,motion,newCollar);newCollar.subtractToRef(hem,axis).normalize();
  if(!initialized||dt===undefined){
   for(let i=0;i<current.length;i++){
    const t=(rest[i].y-min.y)/(max.y-min.y);
    Vector3.TransformCoordinatesToRef(rest[i],motion,delta);
    Vector3.LerpToRef(rest[i],delta,t,current[i]);
    previous[i].copyFrom(current[i]);
   }
   pins();for(let i=0;i<16;i++)step();
   initialized=true;remainder=0;
  }else{
   pins();remainder+=Math.max(0,Math.min(dt,.1));
   const count=Math.floor((remainder+1e-10)/h);remainder=Math.max(0,remainder-count*h);
   for(let i=0;i<count;i++)step();
  }
  display();
 };
}
