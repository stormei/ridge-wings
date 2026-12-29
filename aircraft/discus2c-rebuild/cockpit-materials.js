import {PixelField} from '../../src/rendering/babylon/pixel-field.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {createDiscusInstrumentGlass,createDiscusPanelLamp,createDiscusCanopyGlass} from './cockpit-optics.js';
export function filterImportedDiscusMaps(material,anisotropy=4){
 const amount=Math.max(1,Math.min(16,anisotropy));
 for(const slot of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap']){
  const texture=material[slot];if(!(texture instanceof PixelField))continue;
  if(texture.anisotropy!==amount){texture.anisotropy=amount;texture.needsUpdate=true;}
 }
}
export async function prepareImportedDiscusMaterials(gltf,{displays,anisotropy=4}={}){const pending=[],glassObjects=[],tipLights=[],litMaterials=new Map(),materialDefaults=new Map();const json=gltf.json;gltf.scene.traverse(o=>{if(!o.isMesh)return;o.userData.discusInterior=gltf.json.materials.length===35;const row=json.nodes[o.gltfNode],primitives=json.meshes[row.mesh].primitives,prim=primitives[primitives.length===1?0:o.parent.children.indexOf(o)];const definition=prim?json.materials[prim.material]:null;const ext=definition?.extensions??{},name=definition?.name??o.material.name;
 const invisible=/WINDSHIELD_BLUE/.test(name)||ext.ASOBO_material_invisible||ext.ASOBO_material_environment_occluder||/COLLISION|INVISIBLE|ENVOCC|FROST|BLUR|PITOT_COVER|WHEEL_CHOCKS|CANOPY_GLASS_BLUE/i.test(o.name+' '+name);
 if(invisible){o.visible=false;return;}
 // Pick the clear canopy, metric instruments, and no optional EFB/launch overlay.
 if(/IMPERIAL|LX_EFB_SCREEN|LX_LAUNCH_SCREEN|INT_BALIS_HOUSING_OPEN_DECAL|CANOPY_FRAME_EXT/i.test(o.name)){o.visible=false;return;}
 const m=o.material;m.side=Mesh.FRONTSIDE;m.userData.sourceDefinition=definition;m.userData.sourceTextures=json.images?.map(i=>i.name??i.uri);m.userData.textureBindings=json.textures?.map(t=>t.source);o.userData.sourceNode=o.name;if(m.emissiveMap&&!definition?.emissiveFactor)m.emissive.set(1,1,1);if(m.emissiveMap)litMaterials.set(m,{role:gltf.json.materials.length===35?'cockpit':'exterior',intensity:m.emissiveIntensity});if(/^WING_(LEFT|RIGHT)_(LIGHT|GLASS)$/.test(o.name))tipLights.push(o);const screenName={'$LX_NAV':'nav','$LX_VARIO':'vario','$COM':'radio','$XMTR':'xpdr','$FLARM':'traffic','$REG':'registration'}[name];if(screenName){o.visible=true;o.material=displays.material(screenName);o.userData.screenName=screenName;return;}if(name.startsWith('$REG_')){o.visible=true;o.material=displays.material('registrationExterior',{lit:true,transparent:true});o.material.polygonOffset=true;o.material.polygonOffsetFactor=-1;o.material.polygonOffsetUnits=-1;o.renderOrder=100;o.userData.exteriorRegistration=true;o.userData.foregroundCastsShadow=false;return;}
 const isGlass=/WINDSHIELD|GLASS_INT_GAUGE|GLASS_INT_SCREEN/i.test(name);
 if(/GLASS_INT/.test(name)){const p=o.material=createDiscusInstrumentGlass(m,definition,{navigation:o.name==='LX_NAV_GLASS',display:o.name==='LX_VARIO_GLASS'?'vario':o.name==='GAUGE_GLASS_MASTER.001'?'radio':null});o.userData.instrumentGlass=true;
 const detail=ext.ASOBO_material_detail_map;if(detail?.detailColorTexture)pending.push(Promise.resolve(gltf.texture(detail.detailColorTexture.index)).then(texture=>{const map=texture.clone();map.gammaSpace=false;map.repeat.set(detail.UVScale??1,detail.UVScale??1);map.wrapU=map.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;p.roughnessMap=map;p.needsUpdate=true;}));}
 else if(isGlass){const p=createDiscusCanopyGlass(m,definition);o.material=p;glassObjects.push(o);
 const detail=ext.ASOBO_material_detail_map;if(detail?.detailNormalTexture)pending.push(Promise.resolve(gltf.texture(detail.detailNormalTexture.index)).then(texture=>{const map=texture.clone();map.repeat.set(detail.UVScale??1,detail.UVScale??1);map.wrapU=map.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;p.normalMap=map;p.normalScale.set(.015,.015);p.needsUpdate=true;}));
 const smudgeImage=json.images.findIndex(image=>/GF_GLASS_SMUDGE_2020_DET/i.test(image.uri??image.name));const smudge=json.textures.findIndex(texture=>texture.source===smudgeImage);
 if(smudgeImage>=0&&smudge>=0)pending.push(Promise.resolve(gltf.texture(smudge)).then(texture=>{const map=texture.clone();map.gammaSpace=false;map.repeat.set(2,2);map.wrapU=map.wrapV=Constants.TEXTURE_WRAP_ADDRESSMODE;p.roughnessMap=map;p.needsUpdate=true;}));else p.roughness=.012;
 }
 else if(definition?.alphaMode==='BLEND'||ext.ASOBO_material_blend_gbuffer){m.transparent=true;m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;}
 filterImportedDiscusMaps(o.material,anisotropy);o.castShadow=false;o.receiveShadow=!isGlass;o.userData.foregroundCastsShadow=!isGlass&&!o.material.transparent;o.userData.discus2cImported=true;
 o.renderOrder=ext.ASOBO_material_draw_order?.drawOrderOffset??0;if(!materialDefaults.has(o.material))materialDefaults.set(o.material,{roughness:o.material.roughness,metalness:o.material.metalness});
 });await Promise.all(pending);gltf.scene.traverse(o=>{if(o.isMesh)filterImportedDiscusMaps(o.material,anisotropy);});return{glassObjects,tipLights,litMaterials,materialDefaults,panelLamp:createDiscusPanelLamp(gltf.scene)};}
