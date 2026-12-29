import {BoundingBox} from '@babylonjs/core/Culling/boundingBox.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightPart} from '../flight-part.js';
import {FlightGeometry,FlightStream} from '../flight-geometry.js';
import {FlightMaterial} from '../gltf-materials.js';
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
    m.emissive.set(1,1,1);m.emissiveMap=m.map;m.emissiveIntensity=.16;
    counts.dials++;
   }else if(/^Instrument cover \|/.test(name)&&instrumentGlass){
    // Apply exactly the lens PBR material used by LS8/ASK 21, in place so
    // the supplied adapter retains ownership and disposes it only once.
    for(const key of ['opacity','transparent','depthWrite','roughness','metalness','ior','envMap','envMapIntensity','clearcoat','clearcoatRoughness','side']){
     if(instrumentGlass[key]!==undefined)m[key]=instrumentGlass[key];
    }
    if(instrumentGlass.color){const {r,g,b}=instrumentGlass.color;m.color.set(r,g,b);}
    m.transmission=0;m.alphaToCoverage=false;m.userData.discusInstrumentLens=true;
    counts.lenses++;
   }else if(/^Canopy \|/.test(name)){
    m.color.set(1,1,1);m.envMap=reflection;m.envMapIntensity=.65;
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
 const geometry=bezelGeometry();
 const metal=new FlightMaterial({surface:'coated',color:Color3.FromHexString('#242729').toLinearSpace(true),metalness:.32,roughness:.34,clearcoat:.2,clearcoatRoughness:.24,envMap:reflection,envMapIntensity:.65});
 const bezels=new FlightPart(model.node.getScene(),'DISCUS_ROUNDED_BEZEL_LIPS',geometry,metal);
 bezels.userData.foregroundCastsShadow=true;bezels.receiveShadow=true;bezels.layers.mask=2;
 bezels.isInstancedMesh=true;bezels.count=dials.length;
 bezels.instanceMatrix=new FlightStream(new Float32Array(dials.length*16),16);
 const inverse=Matrix.Invert(model.node.getWorldMatrix());
 for(const [i,dial] of dials.entries()){
  const relative=dial.node.getWorldMatrix().multiply(inverse);
  dial.geometry.computeBoundingBox();
  const {min,max}=dial.geometry.boundingBox;
  const box=new BoundingBox(min,max,relative);
  const size=box.maximumWorld.subtract(box.minimumWorld);
  const radius=Math.min(size.x,size.y)*.5/.915;
  const n=dial.geometry.attributes.normal;
  const normal=Vector3.TransformNormal(new Vector3(n.getX(0),n.getY(0),n.getZ(0)),relative).normalize();
  const centre=box.centerWorld.add(normal.scale(.0062));
  const matrix=Matrix.Scaling(radius,radius,radius);
  matrix.setTranslation(centre);matrix.copyToArray(bezels.instanceMatrix.array,16*i);
 }
 model.attach(bezels);
 counts.bezels=dials.length;counts.detailTriangles=geometry.index.count/3*dials.length;
 return {counts,dispose(){vinyl.dispose();bezels.dispose();geometry.dispose();metal.dispose();}};
}

// Retain the original 64 circumferential segments and 8 radial segments.
function bezelGeometry(){
 const p=[],n=[],uv=[],indices=[];
 for(let j=0;j<=8;j++)for(let i=0;i<=64;i++){
  const u=i*Math.PI/32,v=j*Math.PI/4,c=Math.cos(u),s=Math.sin(u),r=1+.085*Math.cos(v);
  p.push(r*c,r*s,.085*Math.sin(v));n.push(c*Math.cos(v),s*Math.cos(v),Math.sin(v));uv.push(i/64,j/8);
  if(i&&j){const k=j*65+i;indices.push(k-1,k-66,k-65,k-65,k,k-1);}
 }
 const stream=(array,width)=>new FlightStream(Float32Array.from(array),width);
 return new FlightGeometry({position:stream(p,3),normal:stream(n,3),uv:stream(uv,2)},new FlightStream(Uint16Array.from(indices),1));
}
