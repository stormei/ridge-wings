import * as THREE from 'three';
import {applyLs8ExteriorFinish} from '../aircraft-exterior.js';
import {applyAsk21PanelFinish} from '../ask21/ask21-panel-finish.js';
import {createAsk21VinylTexture} from '../ask21/ask21-vinyl-texture.js';

// Reuse the established glider finishes, classified by authored material names.
// Never feed this asset through the generic mesh/normal/UV replacement pass.
export function finishDiscus2b(model,{reflection,instrumentGlass,compositedGlass=true}={}){
 const vinyl=createAsk21VinylTexture(),seen=new Set();
 const counts={gelcoat:0,panel:0,coaming:0,dials:0,lenses:0};
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const list=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if(list.some(m=>/^Instrument cover \|/.test(m?.name)||m?.userData.discusInstrumentLens)){
   // The adapter treats these low-opacity covers as opaque casters. That
   // can obscure the dials with solid shadows. Match the other gliders:
   // transparent lenses reflect light, but never cast or receive solid shadows.
   mesh.userData.foregroundCastsShadow=false;mesh.castShadow=false;
   mesh.receiveShadow=false;mesh.renderOrder=4;
  }
  if(list.some(m=>/^Dial artwork \|/.test(m?.name))||/NEEDLE/.test(mesh.name)){
   // These artwork planes sit only 0.15 mm above the solid front plate.
   // A 2k cockpit shadow map cannot resolve that gap: it can produce unstable
   // self-shadowing on the dial. Keep housing/contact shadows on the bezel.
   mesh.userData.foregroundCastsShadow=false;mesh.castShadow=false;mesh.receiveShadow=false;
  }
  for(const m of list){
   if(!m||seen.has(m))continue;seen.add(m);
   const name=m.name;
   if(/^(Exterior \| polished gelcoat|Gelcoat \| porcelain white|Control gaps \| white seal film)/.test(name)){
    applyLs8ExteriorFinish(m);m.envMap=reflection;counts.gelcoat++;
   }else if(/^Panel \| graphite/.test(name)){
    applyAsk21PanelFinish(m,{vinylTexture:vinyl,albedo:[.10,.092,.079]});
    m.aoMapIntensity=.6;m.metalness=.018;counts.panel++;
   }else if(/^Coaming \|/.test(name)){
    applyAsk21PanelFinish(m,{rim:true,vinylTexture:vinyl,albedo:[.055,.049,.041]});
    counts.coaming++;
   }else if(/^Dial artwork \|/.test(name)){
    m.roughness=.78;m.envMapIntensity=.12;
    m.emissive.set(0xffffff);m.emissiveMap=m.map;m.emissiveIntensity=.16;
    counts.dials++;
   }else if(/^Instrument cover \|/.test(name)&&instrumentGlass){
    // Apply exactly the lens PBR material used by LS8/ASK 21, in place so
    // the supplied adapter retains ownership and disposes it only once.
    m.copy(instrumentGlass);m.alphaToCoverage=false;m.name=name;m.userData.discusInstrumentLens=true;
    counts.lenses++;
   }else if(/^Canopy \|/.test(name)){
    m.color.set(0xffffff);m.envMap=reflection;m.envMapIntensity=.65;
    // The foreground transmission image already contains the scene's AgX
    // result. Tone-mapping it twice creates a milky veil over the cockpit.
    m.toneMapped=!compositedGlass;
   }else if(/^(Cockpit \| flocked|Cockpit precision \| pocket|Seat \|)/.test(name)){
    m.aoMapIntensity=.65;m.envMapIntensity=.28;
   }else if(/stainless|black oxide|machined brass/.test(name)){
    m.envMap=reflection;m.envMapIntensity=.75;
   }
   m.needsUpdate=true;
  }
 });
 // Smooth retaining lips cover the coarse polygonal housing rims. All seven
 // share one instanced mesh/material; original faces, UVs and artwork stay put.
 model.updateWorldMatrix(true,true);
 const names=['ASI_DIAL','ALTIMETER_DIAL','VARIO_DIAL','BACKUP_VARIO_DIAL','NAV_DIAL','RADIO_DIAL','COMPASS_DIAL'];
 const dials=names.map(name=>model.getObjectByName(name)).filter(Boolean);
 const geometry=new THREE.TorusGeometry(1,.085,8,64);
 const metal=new THREE.MeshPhysicalMaterial({color:0x242729,metalness:.32,roughness:.34,clearcoat:.2,clearcoatRoughness:.24,envMap:reflection,envMapIntensity:.65});
 const bezels=new THREE.InstancedMesh(geometry,metal,dials.length);bezels.name='DISCUS_ROUNDED_BEZEL_LIPS';
 bezels.userData.foregroundCastsShadow=true;bezels.receiveShadow=true;bezels.layers.set(1);
 const inverse=model.matrixWorld.clone().invert(),matrix=new THREE.Matrix4();
 for(const [i,dial] of dials.entries()){
  const relative=new THREE.Matrix4().multiplyMatrices(inverse,dial.matrixWorld);
  dial.geometry.computeBoundingBox();const box=dial.geometry.boundingBox.clone().applyMatrix4(relative);
  const centre=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
  const radius=Math.min(size.x,size.y)*.5/.915;
  const normal=new THREE.Vector3().fromBufferAttribute(dial.geometry.attributes.normal,0).transformDirection(relative);
  centre.addScaledVector(normal,.0062);
  matrix.compose(centre,new THREE.Quaternion(),new THREE.Vector3(radius,radius,radius));bezels.setMatrixAt(i,matrix);
 }
 bezels.instanceMatrix.needsUpdate=true;model.add(bezels);
 counts.bezels=dials.length;counts.detailTriangles=geometry.index.count/3*dials.length;
 return {counts,dispose(){vinyl.dispose();bezels.removeFromParent();geometry.dispose();metal.dispose();}};
}
