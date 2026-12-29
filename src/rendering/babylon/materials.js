import {MultiMaterial} from '@babylonjs/core/Materials/multiMaterial.js';
import {ImageProcessingConfiguration} from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {textureLibrary} from './texture-library.js';
import {createForestShader, createFlightShader, installSurfaceEffects} from './flight-shaders.js';

// CPU material blending is a source enum, distinct from Babylon alpha modes.
const sourceAdditiveBlending=2;

// Eye adaptation changes every frame. Babylon binds the current exposure
// as a uniform. Only crossing neutral changes the EXPOSURE shader define.
class FlightProcessing extends ImageProcessingConfiguration {
  get exposure() { return this.eyeExposure ?? 1; }
  set exposure(value) {
    const neutral = this.exposure === 1;
    this.eyeExposure = value;
    if (neutral !== (value === 1)) this._updateParameters();
  }
}

function fillMode(source, object) {
  if (object?.fillMode !== undefined) return object.fillMode;
  if (object?.isPoints) return Material.PointListDrawMode;
  if (object?.isLineSegments) return Material.LineListDrawMode;
  if (object?.isLine) return Material.LineStripDrawMode;
  return source.wireframe ? Material.WireFrameFillMode : Material.TriangleFillMode;
}

function glazing(source, object) {
  const data = source.userData;
  if (data.instrumentGlass || data.discusInstrumentLens || data.eurofoxInstrumentLens ||
      object?.userData?.arcusInstrumentLens || object?.userData?.instrumentGlass) return 'lens';
  if (source.transmission > 0 || data.discusCanopy || data.eurofoxGlazing || object?.userData?.as33Glass ||
      object?.userData?.arcusAuthoredGlass || data.meVent ||
      /R237 thin optical/i.test(source.name) || ((source.transparent || source.opacity<1) && /Acrylic|polycarbonate guide/i.test(source.name))) return 'canopy';
  return null;
}

function createSurface(scene, source, object, getTexture, processing) {
  // Keep viewer-only shaders out of the flight bundle.
  if (source.userData.createBabylonMaterial) return source.userData.createBabylonMaterial(scene, getTexture);
  if (source.forestLevel !== undefined) return createForestShader(scene, source, getTexture);
  const glass = glazing(source, object);
  if (source.isShaderMaterial && !glass) return createFlightShader(scene, source, object, getTexture);

  const material = new PBRMaterial(source.name || object?.name || source.type, scene);
  material.imageProcessingConfiguration = processing;
  // Unlit PBR uses the same linear vertex colours and sRGB texture decoding
  // as the lit assets, including when the terrain switches to its far ring.
  material.unlit = !!(source.unlit || source.isMeshBasicMaterial || source.isLineBasicMaterial || source.isPointsMaterial || source.isSpriteMaterial);
  material.useRoughnessFromMetallicTextureAlpha = false;
  material.useRoughnessFromMetallicTextureGreen = true;
  material.useMetallnessFromMetallicTextureBlue = true;
  material.useAmbientInGrayScale = true;
  material.useLinearAlphaFresnel = !!glass;
  material.useSpecularOverAlpha = !!glass;
  material.useRadianceOverAlpha = !!glass;
  material.enableSpecularAntiAliasing = !material.unlit;
  installSurfaceEffects(material, source, object, getTexture);

  function update() {
    const {color, emissive, map, normalMap, alphaTest} = source;
    // The slope sampler lives on the terrain plugin. Refresh its existing
    // raw texture when a retained mesh is re-centered.
    if (source.userData.elevationNormals) getTexture(source.userData.elevationNormals.texture);
    const blend = source.transparent || !!glass;
    if (material.pluginManager?.getPlugin('MeOptics')) {
      material.albedoColor.set(color.r,color.g,color.b);
      // Direct GGX glints use the same dielectric as the reflection probe.
      material.subSurface.indexOfRefraction=source.ior;
      material.alpha=1;
    } else if (glass) {
      // The source optical layers used a separate compositing pass. Use
      // Fresnel coverage so the gauge and the landscape remain visible.
      material.albedoColor.set(.12, .19, .24);
      material.alpha = glass === 'lens' ? .035 : .063;
    } else {
      material.albedoColor.set(color.r, color.g, color.b);
      material.alpha = source.opacity;
    }
    if (emissive) material.emissiveColor.set(emissive.r, emissive.g, emissive.b);
    material.emissiveIntensity = source.emissiveIntensity ?? 1;
    material.roughness = source.roughness ?? (glass ? .07 : .9);
    // With no image-based environment, leave a diffuse contribution on metal
    // so the hemispheric light can still reveal switches and fasteners.
    material.metallic = (source.metalness ?? 0) * (scene.environmentTexture || material.pluginManager?.getPlugin('MeCapture') ? 1 : .68);
    if(source.clearcoat>0){
      material.clearCoat.isEnabled=true;
      material.clearCoat.intensity=source.clearcoat;
      material.clearCoat.roughness=source.clearcoatRoughness;
      material.clearCoat.bumpTexture=getTexture(source.clearcoatNormalMap);
      if(source.userData.exteriorFinish&&source.clearcoatRoughnessMap){
        // Me polish tile has white R (intensity) and linear G (roughness).
        // The clear coat and the paint below it use independent UV sets.
        material.clearCoat.texture=getTexture(source.clearcoatRoughnessMap);
        material.clearCoat.useRoughnessFromMainTexture=true;
      }
      if(material.clearCoat.bumpTexture&&source.userData.exteriorFinish){
        material.clearCoat.bumpTexture.level=Math.abs(source.clearcoatNormalScale.x);
      }
    }
    // The scanned surface has biome-specific roughness. The distant
    // terrain uses the original, uniform specular response.
    const terrain=source.userData.clipMin || source.userData.runway;
    material.specularIntensity = source.userData.groundTextures ? .45 :
      terrain ? .36 : source.specularIntensity ?? 1;
    material.twoSidedLighting = source.side === Mesh.DOUBLESIDE;
    material.albedoTexture = getTexture(map);
    // Both terms use the identical linear photo on streamed rings. Sample
    // it once so the parent blend stays within 16 fragment texture bindings.
    material.emissiveTexture = source.userData.terrainBlend ? null : getTexture(source.emissiveMap);
    material.ambientTexture = getTexture(source.aoMap);
    material.ambientTextureStrength = source.aoMapIntensity ?? 1;
    // Opt in for baked interiors where a hemispheric light supplies sky fill.
    if (source.userData.analyticalLightAO != null) {
      material.ambientTextureImpactOnAnalyticalLights = source.userData.analyticalLightAO;
    }
    material.metallicTexture = getTexture(source.roughnessMap ?? source.metalnessMap);
    material.bumpTexture = getTexture(normalMap);
    if (material.bumpTexture && source.normalScale) {
      material.bumpTexture.level = Math.abs(source.normalScale.x);
      material.invertNormalMapX = source.normalScale.x < 0;
      material.invertNormalMapY = source.normalScale.y > 0;
    }
    material.useAlphaFromAlbedoTexture = blend || alphaTest > 0;
    if (material.albedoTexture && material.useAlphaFromAlbedoTexture) material.albedoTexture.hasAlpha = true;
    material.alphaCutOff = alphaTest;
    material.transparencyMode = blend ?
      (alphaTest ? Material.MATERIAL_ALPHATESTANDBLEND : Material.MATERIAL_ALPHABLEND) :
      (alphaTest ? Material.MATERIAL_ALPHATEST : Material.MATERIAL_OPAQUE);
    material.disableDepthWrite = !!glass || !source.depthWrite;
    material.forceDepthWrite = blend && !material.disableDepthWrite;
  }
  return {material, update};
}

// One PBR translation for both initial aircraft import and general scene updates.
export function updateSurface(entry,source,object) {
  const {material}=entry;
  material.fillMode = fillMode(source, object);
  material.backFaceCulling = source.side !== Mesh.DOUBLESIDE;
  material.cullBackFaces = source.side !== Mesh.BACKSIDE;
  material.disableDepthWrite = !source.depthWrite;
  material.disableColorWrite = !source.colorWrite;
  material.depthFunction = source.depthTest ? 0 : Constants.ALWAYS;
  material.alphaMode = source.blending === sourceAdditiveBlending ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
  // Bjorli applies its original exponential fog in the linear terrain grade.
  material.fogEnabled = source.fog && !source.userData.groundTextures;
  // Babylon reverses the sign of both offsets for a reversed Z buffer.
  material.zOffset = source.polygonOffset ? source.polygonOffsetFactor : 0;
  material.zOffsetUnits = source.polygonOffset ? Math.round(source.polygonOffsetUnits) : 0;
  entry.update();
}

// Preserve authored submesh slot numbers but resolve each distinct source
// once per submission. Cache only the layout, never a resolved binding:
// overrides, animated textures, disposal and lamp state remain live.
export function bindMaterialSlots(scene,entry,object,resolve){
  const sources=object.material;
  if(!Array.isArray(sources)){
    if(entry.multi){
      entry.multi.dispose();
      entry.multi=entry.layout=null;
    }
    return resolve(sources,object);
  }
  const multi=entry.multi??=new MultiMaterial(object.name,scene);
  let layout=entry.layout;
  if(!layout||layout.sources.length!==sources.length||!sameSlots(layout.sources,sources)){
    const first=new Map();
    const slots=Array.from(sources,(source,i)=>{
      if(!first.has(source))first.set(source,i);
      return first.get(source);
    });
    entry.layout=layout={sources:sources.slice(),slots};
  }
  const list=multi.subMaterials;
  for(let i=0;i<sources.length;i++){
    const slot=layout.slots[i];
    const next=slot===i?resolve(sources[i],object):list[slot];
    if(list[i]!==next)list[i]=next;
  }
  if(list.length!==sources.length)list.length=sources.length;
  return multi;
}

function sameSlots(a,b){
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
  return true;
}

// Materials and textures have independent lifetimes. Terrain replaces tiles
// while flying and multiple cockpit materials can share the same atlas.
export function createMaterialLibrary(scene) {
  const processing = new FlightProcessing();
  const textures = textureLibrary(scene);
  const entries = new Map();
  function release({target}) {
    target.removeEventListener('dispose', release);
    entries.get(target)?.material.dispose();
    entries.delete(target);
  }
  function get(source, object) {
    if (!source || source.visible === false) return null;
    if (source instanceof Material) return source; // Borrow native scene resources.
    let entry = entries.get(source);
    if (entry === undefined) {
      entry = createSurface(scene, source, object, textures.get, processing);
      entries.set(source, entry);
      source.addEventListener('dispose', release);
    }
    if (!entry) return null;
    const {material} = entry;
    if (scene.residentProps && object?.residentProp && entry.version === source.version &&
        entry.environment === scene.environmentTexture && entry.resident) return material;
    if (!scene.getFrameId() || entry.lastFrame !== scene.getFrameId() || entry.version !== source.version) {
      entry.lastFrame = scene.getFrameId();
      entry.version = source.version;
      updateSurface(entry,source,object);
      entry.resident = !!(scene.residentProps && object?.residentProp);
      if (entry.resident) entry.environment = scene.environmentTexture;
    }
    return material;
  }
  const importSurface=(source,object)=>createSurface(scene,source,object,textures.get,processing);
  return {get, processing, importSurface, texture:textures.get, terrain:textures.terrain, sceneryLoader:textures.sceneryLoader, dispose() {
    for (const target of entries.keys()) release({target});
    textures.dispose();
  }};
}
