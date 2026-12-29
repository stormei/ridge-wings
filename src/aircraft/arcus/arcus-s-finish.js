import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {applyArcusPlacardSurface} from './arcus-placard-surface.js';
import {applyArcusPanelSurface} from './arcus-panel-surface.js';
import {createAsk21VinylTexture} from '../ask21/ask21-vinyl-texture.js';
import {applyArcusHardwareSurface} from './arcus-hardware-surface.js';

import {applyArcusSidewallSurface} from './arcus-sidewall-surface.js';
import {createArcusInteriorTile} from './arcus-interior-tile.js';
import {createArcusAsiPaint} from './arcus-asi-paint.js';
import {createArcusCarbonPanel} from './arcus-carbon-panel.js';

// Reuse the accepted ASK21 tile with Arcus-specific physical surface finishes.
// Arcus geometry, gauge artwork, placards and instrument bindings stay intact.
export function createArcusCockpitFinish({instrumentGlass=null}={}){
 const vinyl=createAsk21VinylTexture();
 let referencePaint=null,interiorTile=null;const detailTile=()=>interiorTile??=createArcusInteriorTile();
 const counts={panels:0,coamings:0,bezels:0,knobs:0,fasteners:0,lenses:0,interior:0};
 return {counts,apply(material){
  const name=material.name;
  if(material.userData.arcusSidewall){
   applyArcusSidewallSurface(material,detailTile());counts.interior++;
  }else if(/^Panel \| graphite/.test(name)){
   const reference=material.userData.arcusAsiRole==='panel'||material.userData.arcusInstrumentRole==='panel';
   if(reference)referencePaint??=material.userData.arcusInstrumentRole==='panel'?createArcusCarbonPanel():createArcusAsiPaint();
   applyArcusPanelSurface(material,{vinylTexture:vinyl,referencePaint:reference?referencePaint:null,instrumentLayout:material.userData.arcusInstrumentRole==='panel'?material.userData.arcusInstrumentLayout:null});counts.panels++;
  }else if(/^Coaming \| padded charcoal wrap/.test(name)){
   applyArcusPanelSurface(material,{rim:true,vinylTexture:vinyl});counts.coamings++;
  }else if(/^Panel hardware \| rolled black bezel/.test(name)){
   material.color.set(.025,.027,.029);material.metalness=.2;
   material.roughness=.38;material.clearcoat=0;material.clearcoatRoughness=.3;
   material.specularIntensity=.7;material.envMapIntensity=.65;
   applyArcusHardwareSurface(material,detailTile(),'bezel');counts.bezels++;
  }else if(/^Panel hardware \| moulded knob/.test(name)){
   material.color.set(.030,.028,.024);material.roughness=.62;
   material.normalScale.set(.5,.5);material.specularIntensity=.5;
   material.envMapIntensity=.4;applyArcusHardwareSurface(material,detailTile(),'knob');counts.knobs++;
  }else if(/^Panel hardware \| countersunk steel/.test(name)){
   material.metalness=.8;material.roughness=.3;material.envMapIntensity=.75;applyArcusHardwareSurface(material,detailTile(),'steel');counts.fasteners++;
  }else if(/^Instrument cover \| optical glass/.test(name)){
   if(instrumentGlass){material.copyFrom(instrumentGlass);material.name=name;}
   else{material.color.copyFrom(Color3.FromHexString('#050708').toLinearSpace(true));material.opacity=.1;material.transparent=true;material.depthWrite=false;material.metalness=0;material.roughness=.045;material.clearcoat=.45;material.clearcoatRoughness=.035;material.specularIntensity=.92;material.ior=1.49;material.envMapIntensity=.35;}
   material.alphaToCoverage=false;material.forceSinglePass=true;
   // Keep diffuse transmission clear while retaining physical reflections.
   // One composited cover surface, with the two air/glass interfaces of an
   // uncoated thin lens. No added clearcoat reflection lobe or white overlay.
   material.color.set(0,0,0);material.opacity=1;material.roughness=.045;
   material.clearcoat=0;material.ior=1.52;material.specularIntensity=1;
   material.envMapIntensity=.85;
   const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
   material.onBeforeCompile=shader=>{
    previous.call(material,shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
     float lensCos=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
     float lensF=.04258+(1.-.04258)*pow(1.-lensCos,5.);
     float lensSheetF=2.*lensF/(1.+lensF);
     diffuseColor.a=min(.75,lensSheetF);
     // Source-over removes Fresnel transmission once; physical specular
     // already contains F, so unpremultiply it exactly once for blending.
     outgoingLight=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*(2./(1.+lensF))/max(diffuseColor.a,.001);
     #include <opaque_fragment>
    `);
   };
   material.customProgramCacheKey=()=>`${key}-arcus-dielectric-lens-v3`;
   counts.lenses++;
  }else if(/^Dial artwork \|/.test(name)){
   material.roughness=.78;material.envMapIntensity=.10;
   // Explicit mipmapped filtering: the same 1024px atlas serves both seats.
   if(material.map){material.map.generateMipmaps=true;material.map.samplingMode=Constants.TEXTURE_TRILINEAR_SAMPLINGMODE;}
  }else if(material.userData.arcusPlacardFinish){
   applyArcusPlacardSurface(material);
  }else if(/^Lighting29 \| pointer \| Instrument \| ivory/.test(name)){
   material.color.set(.83,.85,.77);material.metalness=0;material.roughness=.48;material.envMapIntensity=.28;
  }else if(/^(Seat \| charcoal blue woven|Harness \| slate blue webbing|Cockpit precision \| pocket woven cloth)/.test(name)){
   material.metalness=0;material.roughness=material.roughnessMap?1:.86;
   material.normalScale.set(.20,.20);material.aoMapIntensity=.8;material.envMapIntensity=.42;
   if('sheen'in material){material.sheen=.18;material.sheenColor.copyFrom(Color3.FromHexString('#aeb6bf').toLinearSpace(true));material.sheenRoughness=.85;}
   applyArcusHardwareSurface(material,detailTile(),'cloth');counts.interior++;
  }else if(/^(Dashboard \| matte composite shroud|Cockpit \| flocked composite)/.test(name)){
   material.metalness=0;material.normalScale.set(.30,.30);
   material.roughness=material.roughnessMap?1:.88;material.aoMapIntensity=.8;
   material.envMapIntensity=.5;material.specularIntensity=.5;counts.interior++;
  }else if(/^(Systems23 \| satin hardware|Controls17 \| satin metal|Cockpit precision \| satin stainless|Cockpit review \| satin steel|Seat review \| satin metal)/.test(name)){
   material.color.set(.50,.49,.46);material.metalness=.9;material.roughness=material.roughnessMap?1:.30;material.envMapIntensity=.85;material.aoMapIntensity=.8;
   applyArcusHardwareSurface(material,detailTile(),'steel');counts.interior++;
  }else if(/^(Systems23 \| touch finish \| Systems23 \| red latch|Controls17 \| ivory switch tip|Controls17 \| dark PTT cap|Seat review \| trim green)/.test(name)){
   material.metalness=0;material.roughness=.48;material.envMapIntensity=.55;material.clearcoat=.06;material.clearcoatRoughness=.38;
   applyArcusHardwareSurface(material,detailTile(),'paint');counts.interior++;
  }else if(/^(Cockpit precision \| dense EPDM|Footwell \| ribbed rubber|Cockpit review \| microphone rubber|Cockpit finish \| rotary buckle polymer|Seat review \| buckle polymer)/.test(name)){
   material.metalness=0;material.roughness=material.roughnessMap?1:.78;material.envMapIntensity=.42;material.aoMapIntensity=.8;
   applyArcusHardwareSurface(material,detailTile(),'rubber');counts.interior++;
  }else if(/^(Cockpit finish \| blackened fasteners|Cockpit precision \| black oxide hardware)/.test(name)){
   material.metalness=.75;material.roughness=material.roughnessMap?1:.42;material.envMapIntensity=.65;material.aoMapIntensity=.8;
   applyArcusHardwareSurface(material,detailTile(),'bezel');counts.interior++;
  }else if(/^(Hardware \| brushed aluminium|Footwell \| brushed light alloy|Cockpit finish \| anodized alloy|Hand controls \| nickel plated hardware)/.test(name)){
   material.metalness=.92;material.roughness=material.roughnessMap?.85:.32;
   material.normalScale.set(.18,.18);material.envMapIntensity=.88;material.aoMapIntensity=.8;
   applyArcusHardwareSurface(material,detailTile(),'alloy');counts.interior++;
  }else if(/^(Controls17 \| (moulded grip|rubber bellows)|Hand controls \| black phenolic|Systems23 \| (moulded black|touch finish \| Systems23 \| moulded black)|Rubber \| satin)/.test(name)){
   material.metalness=0;material.roughness=material.roughnessMap?1:.76;
   material.normalScale.set(.22,.22);material.envMapIntensity=.5;
   material.specularIntensity=.65;material.aoMapIntensity=.8;applyArcusHardwareSurface(material,detailTile(),/^Controls17 \| rubber bellows/.test(name)?'bellows':'knob');counts.interior++;
  }else return false;
  material.needsUpdate=true;return true;
 },dispose(){vinyl.dispose();referencePaint?.dispose();interiorTile?.dispose();}};
}
