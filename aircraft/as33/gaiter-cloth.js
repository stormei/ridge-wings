import {DataTexture, DynamicDrawUsage, LinearFilter, LinearMipmapLinearFilter, Matrix4,
 MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, Vector3} from 'three';

function gaiterFinish(source,leather){
 const material=new MeshPhysicalMaterial();
 MeshStandardMaterial.prototype.copy.call(material,source);
 material.defines={STANDARD:'',PHYSICAL:''};
 if(leather){
  material.name='AS 33 Me | charcoal leather gaiter';
  material.roughness=.68;material.metalness=0;material.specularIntensity=.43;
  material.sheen=.08;material.sheenColor.setHex(0x69615b);material.sheenRoughness=.8;
  return material;
 }
 material.name='AS 33 | woven charcoal stick gaiter';
 material.roughness=.96;material.metalness=0;material.specularIntensity=.22;
 material.sheen=.17;material.sheenColor.setHex(0x686461);material.sheenRoughness=.94;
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
 const bump=new DataTexture(pixels,size,size);
 bump.wrapS=bump.wrapT=RepeatWrapping;bump.channel=source.normalMap?.channel??1;
 bump.repeat.set(24,24);bump.generateMipmaps=true;bump.minFilter=LinearMipmapLinearFilter;
 bump.magFilter=LinearFilter;bump.needsUpdate=true;material.bumpMap=bump;material.bumpScale=.00009;
 return material;
}

export function bindAS33Gaiter(model){
 const boot=model.getObjectByName('Stick_|_gathered_red_leather_gaiter'),stick=model.getObjectByName('Stick_roll_pivot');
 const leather=Boolean(model.getObjectByName('Stick_|_fixed_gaiter_mounting_tunnel'));
 boot.material=gaiterFinish(boot.material,leather);
 boot.updateWorldMatrix(true,false);stick.updateWorldMatrix(true,false);
 const bind=stick.matrixWorld.clone().invert().multiply(boot.matrixWorld),motion=new Matrix4();
 const damping=leather ? .28:.955,shapeRetention=leather ? .17:.018;
 const geometry=boot.geometry,pos=geometry.attributes.position,normal=geometry.attributes.normal;
 pos.setUsage(DynamicDrawUsage);normal.setUsage(DynamicDrawUsage);
 geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.085;
 const {min,max}=geometry.boundingBox,rest=[],current=[],previous=[],free=[],renderToParticle=[],lookup=new Map();
 const hem=new Vector3(),collar=new Vector3();let hemCount=0,collarCount=0;
 // Weld UV and shading splits for the solver only. The rendered mesh keeps its AO and UVs.
 for(let i=0;i<pos.count;i++){
  const p=new Vector3().fromBufferAttribute(pos,i),key=p.toArray().map(v=>Math.round(v*1e6)).join(',');
  if(!lookup.has(key)){
   lookup.set(key,rest.length);rest.push(p);current.push(p.clone());previous.push(p.clone());
   const low=p.y<min.y+.0001,high=p.y>max.y-.0001;free.push(!low&&!high);
   if(low){hem.add(p);hemCount++;}if(high){collar.add(p);collarCount++;}
  }
  renderToParticle.push(lookup.get(key));
 }
 hem.divideScalar(hemCount);collar.divideScalar(collarCount);
 const upper=rest.map(p=>p.y>max.y-.0001),links=[],edges=new Map(),triangles=[];
 function link(a,b,stiffness,slack){
  if(a===b||(!free[a]&&!free[b]))return;
  links.push({a,b,length:rest[a].distanceTo(rest[b])*slack,stiffness});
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
  for(let i=0;i<rest.length;i++)if(upper[i])current[i].copy(rest[i]).applyMatrix4(motion);
 }
 function step(){
  for(let i=0;i<current.length;i++)if(free[i]){
   const p=current[i];delta.subVectors(p,previous[i]).multiplyScalar(damping);
   previous[i].copy(p);p.add(delta);p.y-=9.81*h*h;
   // The sewn boot retains its tapered cut under gravity while the free
   // panels settle around the moving shaft.
   formed.copy(rest[i]).applyMatrix4(motion).lerp(rest[i],1-support[i]);
   p.lerp(formed,shapeRetention);
  }
  for(let pass=0;pass<5;pass++){
   for(const {a,b,length,stiffness} of links){
    delta.subVectors(current[b],current[a]);const distance=delta.length();
    if(distance<1e-8)continue;
    // A woven panel resists stretching more than compression. Slack can buckle
    // on the inside of a turn while the opposite side carries tension.
    const response=distance<length?stiffness*(leather ? .72:.32):stiffness;
    delta.multiplyScalar(response*(distance-length)/(distance*(Number(free[a])+Number(free[b]))));
    if(free[a])current[a].add(delta);if(free[b])current[b].sub(delta);
   }
   // Keep the fabric outside the shaft and above the socket lip.
   for(let i=0;i<current.length;i++)if(free[i]){
    const p=current[i];p.y=Math.max(p.y,min.y+.00035);
    radial.subVectors(p,hem);radial.addScaledVector(axis,-radial.dot(axis));
    const r=radial.length();if(r>1e-7&&r<.013)p.addScaledVector(radial,(.013-r)/r);
   }
  }
 }
 function display(){
  for(const n of particleNormals)n.set(0,0,0);
  for(let i=0;i<triangles.length;i+=3){
   const a=triangles[i],b=triangles[i+1],c=triangles[i+2];
   cross.subVectors(current[b],current[a]).cross(delta.subVectors(current[c],current[a]));
   particleNormals[a].add(cross);particleNormals[b].add(cross);particleNormals[c].add(cross);
  }
  for(const n of particleNormals)n.normalize();
  for(let i=0;i<pos.count;i++){
   const j=renderToParticle[i],p=current[j],n=particleNormals[j];pos.setXYZ(i,p.x,p.y,p.z);normal.setXYZ(i,n.x,n.y,n.z);
  }
  pos.needsUpdate=normal.needsUpdate=true;
 }
 return function update(dt){
  boot.updateWorldMatrix(true,false);stick.updateWorldMatrix(true,false);
  motion.copy(boot.matrixWorld).invert().multiply(stick.matrixWorld).multiply(bind);
  newCollar.copy(collar).applyMatrix4(motion);axis.subVectors(newCollar,hem).normalize();
  if(!initialized||dt===undefined){
   for(let i=0;i<current.length;i++){
    const t=(rest[i].y-min.y)/(max.y-min.y);
    current[i].copy(rest[i]).lerp(delta.copy(rest[i]).applyMatrix4(motion),t);
    previous[i].copy(current[i]);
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
