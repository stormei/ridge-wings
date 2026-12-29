import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {FlightMaterial} from './gltf-materials.js';

export function isAircraftCanopyGlass(meshName=''){
 const name=meshName.toLowerCase().replaceAll('.','');
 // Window screws and the canopy frame are opaque hardware, not glazing.
 return name.includes('glass')||/^canopywindow(?:small_window)?(?:int)?$/.test(name);
}

// Match the bake targets, including GLTFLoader's dot-stripped node names.
const interiorAoNames=new Set([
 'armrest_cushion','backrest','battery.switch.base.e','battery.switch.base.sc',
 'battery.switch.e','battery.switch.sc','button','button.radio','button.vario',
 'button.xpdr','canopy.frame.int','gear.lever','headrest','interior','interior2',
 'nose.int','pushbuttons','seatcushion','speedbrake.lever','stick_stick_mesh',
 'trim.lever','ventilation_lever',
].map(name=>name.replaceAll('.','')));

export function applyLs8BakedAo(material,meshName,geometry,{panel,interior}){
 if(!geometry?.getAttribute('uv1'))return material;
 const name=meshName.toLowerCase().replaceAll('.','');
 if(/^panel[12]$/.test(name)){
  material.aoMap=panel;material.aoMapIntensity=.56;
 }else if(interiorAoNames.has(name)){
  material.aoMap=interior;
  material.aoMapIntensity=name==='canopyframeint'?.42:
   /seat|cushion|backrest|headrest/.test(name)?.62:
   /stick/.test(name)?.68:/lever/.test(name)?.66:.7;
 }
 return material;
}

export function isOriginalLs8Interior(source,meshName=''){
 return /^LS8_(interior|placards)_/i.test(source?.name??'')||/^nose\.?int$/i.test(meshName);
}

// LS8 AC3D interior/placard materials: white base, specular .5, shininess 64.
// The atlas supplies the actual colours. Do not replace it with semantic
// guesses such as “all knobs are black” or a procedural fabric palette.
export function createOriginalLs8Interior(source,meshName='',{compositeNormal=null}={}){
 // panel.1 is the instrument face; panel.2 includes the upper coaming.
 // Scope the grey finish to the face, never to instruments or the shared atlas.
 if(/^panel\.?1$/i.test(meshName)){
  const panel=new FlightMaterial({
   name:'LS8_GreyPanelFace',color:Color3.FromHexString('#737970').toLinearSpace(true),roughness:.84,metalness:0,
   normalMap:compositeNormal,normalScale:new Vector2(.12,.12),envMapIntensity:.22,
   side:Mesh.DOUBLESIDE,depthTest:true,depthWrite:true,
  });
  panel.userData.cockpitFinish='grey-panel-face';
  return panel;
 }
 // Keep the authored atlas and instrument faces intact. Only large structural
 // surfaces change to a matte physical finish; no extra lights or render pass.
 const name=meshName.toLowerCase().replaceAll('.','');
 if(['panel2','canopyframeint','noseint','interior','interior2'].includes(name)){
  const material=new FlightMaterial({
   name:`LS8_MatteInterior_${name}`,color:source.color?new Color3(source.color.r,source.color.g,source.color.b):Color3.White(),
   map:source.map??null,roughness:name==='panel2'?.88:.72,metalness:0,
   envMapIntensity:.24,side:Mesh.DOUBLESIDE,
   normalMap:compositeNormal,normalScale:new Vector2(.07,.07),
  });
  material.userData.cockpitFinish='matte-structural-interior';return material;
 }
 const material=new FlightMaterial({
  surface:'phong',roughness:.9,
  name:`FlightGearOriginal_${source.name}`,
  color:source.color?new Color3(source.color.r,source.color.g,source.color.b):Color3.White(),
  map:source.map??null,
  specular:new Color3(.5,.5,.5),shininess:64,
  emissive:Color3.Black(),side:Mesh.DOUBLESIDE,
  transparent:false,opacity:1,depthTest:true,depthWrite:true,
 });
 material.userData.cockpitFinish='original-flightgear';
 return material;
}
