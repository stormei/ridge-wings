import {isFlightPBR} from '../../src/rendering/babylon/flight-surface.js';
function tint(c,...rgb){if(c.copyFrom)c.set(...rgb);else c.setRGB(...rgb);}
// Retain the authored upholstery maps and UV channels, tinting their neutral
// weave to the blue charcoal fabric visible in the cockpit reference.
export function applyAS33MeQualityUpholstery(model){
 const cache=new Map();
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const finish=source=>{
   if(source.userData.as33UpholsteryFinished||!/^(Reclined seat back|Seat cushion) \| (centre textile|charcoal bolster)/.test(source.name))return source;
   if(cache.has(source))return cache.get(source);
   const material=source.clone(),textile=source.name.includes('centre textile');
   tint(material.color,...(textile?[.055,.075,.11]:[.025,.031,.038]));
   material.roughness=textile?.84:.62;material.metalness=0;
   if(material.normalMap)material.normalScale.scaleInPlace?.(.65)??material.normalScale.multiplyScalar(.65);
   material.name=source.name+' · reference finish';
   material.userData.as33UpholsteryFinished=true;
   cache.set(source,material);return material;
  };
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material);
 });
 // Shared source materials can still be used elsewhere on the aircraft.
 const active=new Set();model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))active.add(m);});
 for(const source of cache.keys())if(!active.has(source))source.dispose();
 return cache.size;
}

// Keep a broad resin reflection on carbon, a muted response on anodised
// fittings, and crisp Fresnel reflections exclusively on the optical covers.
export function applyAS33MeQualitySurfaceResponse(model){
 const done=new Set();
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  for(const material of [].concat(mesh.material)){
   if(done.has(material)||!isFlightPBR(material)||material.userData.instrumentGlass||material.transmission>0)continue;
   done.add(material);
   if(/AS33 quality \|/.test(material.name)){
    material.envMapIntensity=/woven fascia/.test(material.name)?.42:.55;
    if(/woven fascia/.test(material.name)&&material.normalMap)material.normalScale.set(.065,.065);
   }
   if(material.name==='D-KLME | photograph-traced woven fascia'){
    tint(material.color,1.24,1.24,1.24);
    material.roughness=.37;
    material.envMapIntensity=.62;
    if(material.isMeshPhysicalMaterial||material.surface==='coated')material.clearcoat=.23;
   }
  }
 });
}

// Remaining upholstered console returns share source maps with hard fittings.
// Isolate them so the cushion surround cannot inherit a polished metal lobe.
export function applyAS33MeInteriorSurfaceResponse(model){
 const cache=new Map();
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const finish=source=>{
   if(source.userData.as33InteriorFinish)return source;
   if(source.name==='RB | Satin black'){source.envMapIntensity=1;return source;}
   if(!/Console \| charcoal grained upholstery|Stick surround \| graphite upholstered return/.test(source.name)){
    if(/^AS33 interior \|/.test(source.name)&&isFlightPBR(source)){
     source.envMapIntensity=.8;
     if(source.name.includes('satin moulded graphite panel'))source.aoMapIntensity=.0;
     if(source.name.includes('satin printed film')){
      // MSAA coverage softens the mask edge at oblique inspection angles.
      source.alphaToCoverage=source.alphaTest>0;
      source.polygonOffset=true;source.polygonOffsetFactor=-1;source.polygonOffsetUnits=-1;
     }
    }
    return source;
   }
   if(cache.has(source))return cache.get(source);
   const m=source.clone();m.metalness=0;m.roughness=.88;m.roughnessMap=null;m.envMapIntensity=.45;m.normalScale.scaleInPlace?.(.35)??m.normalScale.multiplyScalar(.35);tint(m.color,.16,.17,.165);m.userData.as33InteriorFinish=true;
   cache.set(source,m);return m;
  };
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(finish):finish(mesh.material);
 });
 const active=new Set();model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))active.add(m);});
 for(const m of cache.keys())if(!active.has(m))m.dispose();
}
