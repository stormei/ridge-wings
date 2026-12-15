import * as THREE from 'three';

export function createInstrumentLensGeometry(radius){
 const segments=64,rings=4,positions=[0,0,.001],uv=[.5,.5],indices=[];
 for(let ring=1;ring<=rings;ring++)for(let i=0;i<segments;i++){
  const r=radius*ring/rings,a=i/segments*Math.PI*2,x=Math.cos(a)*r,y=Math.sin(a)*r;
  positions.push(x,y,.001*(1-(r/radius)**2));uv.push(.5+x/(radius*2),.5+y/(radius*2));
 }
 for(let i=0;i<segments;i++)indices.push(0,1+i,1+(i+1)%segments);
 for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
  const a=1+(ring-1)*segments+i,b=1+(ring-1)*segments+(i+1)%segments,c=1+ring*segments+i,d=1+ring*segments+(i+1)%segments;
  indices.push(a,c,d,a,d,b);
 }
 const geometry=new THREE.BufferGeometry();geometry.parameters={radius};geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

// Lenses follow the authored gauge mounts, not a screen overlay. Slightly
// domed surfaces give view-dependent reflections without refractive passes.
export function addAsk21InstrumentGlass(panel,material){
 const owned=[];
 if(!material)return()=>{};
 const sealMaterial=new THREE.MeshStandardMaterial({name:'ASK21 lens retaining seal',color:0x17191b,roughness:.46,metalness:.12});
 for(const [unit,face]of [['asi','backplane'],['alt','alt-face'],['vario','Face'],['vario2','face'],['gmeter','Face'],['turnslip','background']]){
  const group=panel.getObjectByName(`ASK21_NATIVE_front_${unit}`);if(!group)continue;
  let dial;group.traverse(o=>{if(o.isMesh&&o.userData.sourceObject===face)dial=o});if(!dial)continue;
  dial.geometry.computeBoundingBox();const box=dial.geometry.boundingBox;
  const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
  const radius=Math.min(size.x,size.y)*.49;if(radius<.01)continue;
  group.updateWorldMatrix(true,true);
  const inverse=group.matrixWorld.clone().invert();let front=box.max.z;
  group.traverse(o=>{
   if(!o.isMesh||!/needle|^(gCtr|MinCtr|MaxCtr|ball|tc\.scala|Face2)$/i.test(o.userData.sourceObject||''))return;
   o.geometry.computeBoundingBox();
   const relative=new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld);
   front=Math.max(front,o.geometry.boundingBox.clone().applyMatrix4(relative).max.z);
  });
  const geometry=createInstrumentLensGeometry(radius);
  const lens=new THREE.Mesh(geometry,material);lens.name=`ASK21_NATIVE_front_${unit}_glass`;
  lens.position.set(center.x,center.y,front+.0012);group.add(lens);
  lens.userData.ask21Native=true;lens.userData.instrumentLens=true;lens.userData.foregroundCastsShadow=false;lens.renderOrder=4;
  // A real retaining lip, not a painted rectangle: the rounded section gives
  // the lens a contact edge and shallow recess under changing skylight.
  const sealGeometry=new THREE.TorusGeometry(radius+.0003,.0007,8,64);
  const seal=new THREE.Mesh(sealGeometry,sealMaterial);
  seal.name=`ASK21_NATIVE_front_${unit}_lens_seal`;
  seal.position.copy(lens.position);seal.position.z+=.00015;
  seal.userData.ask21Native=true;seal.userData.foregroundCastsShadow=false;
  group.add(seal);owned.push(sealGeometry);
  // Replace the old flat export lens where one exists.
  group.traverse(o=>{if(o!==lens&&o.isMesh&&o.userData.sourceObject==='vitre')o.visible=false});
  owned.push(geometry);
 }
 return()=>{owned.forEach(g=>g.dispose());sealMaterial.dispose();};
}

export function ensureAsk21CanopyUv(geometry){
 const uv=geometry.attributes.uv;
 let min=Infinity,max=-Infinity;
 if(uv)for(let i=0;i<uv.count;i++){min=Math.min(min,uv.getX(i));max=Math.max(max,uv.getX(i))}
 if(max-min>.01)return;
 geometry.computeBoundingBox();const b=geometry.boundingBox,center=b.getCenter(new THREE.Vector3()),span=b.max.z-b.min.z;
 const positions=geometry.attributes.position,result=new Float32Array(positions.count*2);
 for(let i=0;i<positions.count;i++){
  result[i*2]=.5+Math.atan2(positions.getX(i)-center.x,Math.max(.0001,positions.getY(i)-b.min.y))/Math.PI;
  result[i*2+1]=(positions.getZ(i)-b.min.z)/Math.max(span,.0001);
 }
 geometry.setAttribute('uv',new THREE.BufferAttribute(result,2));
}
