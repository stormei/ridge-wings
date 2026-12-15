import * as THREE from 'three';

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
  const panel=new THREE.MeshStandardMaterial({
   name:'LS8_GreyPanelFace',color:0x737970,roughness:.84,metalness:0,
   normalMap:compositeNormal,normalScale:new THREE.Vector2(.12,.12),envMapIntensity:.22,
   side:THREE.DoubleSide,depthTest:true,depthWrite:true,
  });
  panel.userData.cockpitFinish='grey-panel-face';
  return panel;
 }
 // Keep the authored atlas and instrument faces intact. Only large structural
 // surfaces change to a matte physical finish; no extra lights or render pass.
 const name=meshName.toLowerCase().replaceAll('.','');
 if(['panel2','canopyframeint','noseint','interior','interior2'].includes(name)){
  const material=new THREE.MeshStandardMaterial({
   name:`LS8_MatteInterior_${name}`,color:source.color?.clone()??new THREE.Color(1,1,1),
   map:source.map??null,roughness:name==='panel2'?.88:.72,metalness:0,
   envMapIntensity:.24,side:THREE.DoubleSide,
   normalMap:compositeNormal,normalScale:new THREE.Vector2(.07,.07),
  });
  material.userData.cockpitFinish='matte-structural-interior';return material;
 }
 const material=new THREE.MeshPhongMaterial({
  name:`FlightGearOriginal_${source.name}`,
  color:source.color?.clone()??new THREE.Color(1,1,1),
  map:source.map??null,
  specular:new THREE.Color(.5,.5,.5),shininess:64,
  emissive:0x000000,side:THREE.DoubleSide,
  transparent:false,opacity:1,depthTest:true,depthWrite:true,
 });
 material.userData.cockpitFinish='original-flightgear';
 return material;
}
