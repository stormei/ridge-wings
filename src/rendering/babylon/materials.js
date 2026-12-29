import {ImageProcessingConfiguration} from '@babylonjs/core/Materials/imageProcessingConfiguration.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {
  AdditiveBlending, BackSide, DoubleSide, FloatType, HalfFloatType, MirroredRepeatWrapping,
  NearestFilter, RedFormat, RepeatWrapping, RGFormat, SRGBColorSpace
} from 'three';
import {createSceneryLoader} from './scenery-textures.js';
import {createTerrainAtlas} from './terrain-atlas.js';
import {createFlightShader, installSurfaceEffects} from './flight-shaders.js';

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

function wrap(mode) {
  if (mode === RepeatWrapping) return Texture.WRAP_ADDRESSMODE;
  if (mode === MirroredRepeatWrapping) return Texture.MIRROR_ADDRESSMODE;
  return Texture.CLAMP_ADDRESSMODE;
}

// Upload the image already decoded by the CPU asset loader. A GLB can contain
// blob URLs which have been revoked by the time the first frame is drawn.
function upload(scene, source, image) {
  const mip = source.generateMipmaps;
  const sampling = source.magFilter === NearestFilter ? Texture.NEAREST_SAMPLINGMODE :
    mip ? Texture.TRILINEAR_SAMPLINGMODE : Texture.BILINEAR_SAMPLINGMODE;
  const {width, height} = image;
  let texture;
  if (source.isDataTexture) {
    const format = source.format === RedFormat ? Constants.TEXTUREFORMAT_RED :
      source.format === RGFormat ? Constants.TEXTUREFORMAT_RG : Constants.TEXTUREFORMAT_RGBA;
    const type = source.type === FloatType ? Constants.TEXTURETYPE_FLOAT :
      source.type === HalfFloatType ? Constants.TEXTURETYPE_HALF_FLOAT : Constants.TEXTURETYPE_UNSIGNED_BYTE;
    texture = new RawTexture(image.data, width, height, format, scene, mip, source.flipY, sampling, type);
  } else if (source.colorSpace===SRGBColorSpace && scene.getEngine().isWebGPU) {
    // glTF albedo, aerial photos and cockpit canvas texels must be decoded before filtering.
    // Give the dynamic upload an sRGB attachment so mip generation is linear.
    texture=new RawTexture(null,width,height,Constants.TEXTUREFORMAT_RGBA,scene,mip,source.flipY,sampling,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,0,true);
    scene.getEngine().updateDynamicTexture(texture.getInternalTexture(),image,source.flipY);
  } else if (source.isCanvasTexture) {
    texture = new DynamicTexture(source.name, image, scene, mip, sampling, Constants.TEXTUREFORMAT_RGBA, source.flipY);
    texture.update(source.flipY);
  } else {
    const engine = scene.getEngine();
    const internalTexture = engine.createDynamicTexture(width, height, mip, sampling);
    engine.updateDynamicTexture(internalTexture, image, source.flipY);
    texture = new Texture(null, scene, {internalTexture, noMipmap: !mip, invertY: source.flipY, samplingMode: sampling});
  }
  texture.name = source.name || image.src || source.uuid;
  return texture;
}

function configure(texture, source) {
  texture.gammaSpace = source.colorSpace === SRGBColorSpace;
  texture.anisotropicFilteringLevel = Math.min(16, source.anisotropy);
  texture.coordinatesIndex = source.channel;
  texture.homogeneousRotationInUVTransform = true;
  return texture;
}

function textureLibrary(scene) {
  const entries = new Map();
  const terrain = createTerrainAtlas(scene.getEngine());
  function release({target}) {
    target.removeEventListener('dispose', release);
    const entry = entries.get(target);
    terrain.release(entry);
    entry.texture.dispose();
    entries.delete(target);
  }
  function register(source, texture) {
    const {image, version} = source;
    const entry = {image, width:image.width, height:image.height, version, texture:configure(texture, source)};
    if (source.userData?.terrainAtlas && source.isCanvasTexture && source.colorSpace === SRGBColorSpace &&
        scene.getEngine().isWebGPU) terrain.record(entry, source);
    entries.set(source, entry);
    source.addEventListener('dispose', release);
    return entry;
  }
  const sceneryLoader = createSceneryLoader(scene, register);
  function get(source) {
    if (!source || source.isRenderTargetTexture || source.isCubeTexture) return null;
    const image = source.image;
    if (!image?.width || !image.height) return null;
    let entry = entries.get(source);
    if (entry?.atlas && source.userData.terrainAtlas && entry.width === image.width && entry.height === image.height) {
      terrain.consume(entry);
      if (image !== entry.image || source.version !== entry.version) {
        if (scene.flightProfile) scene.flightProfile.measure('terrainUpload',()=>terrain.update(entry,source));
        else terrain.update(entry,source);
      }
    } else if (!entry || image !== entry.image || entry.width !== image.width || entry.height !== image.height) {
      if (entry) {
        terrain.release(entry);
        entry.texture.dispose();
      }
      const texture = source.userData?.terrainAtlas && scene.flightProfile
        ? scene.flightProfile.measure('terrainUpload',()=>upload(scene,source,image))
        : upload(scene,source,image);
      entry = register(source,texture);
    } else if (source.version !== entry.version) {
      if (source.isDataTexture) entry.texture.update(image.data);
      else if (entry.texture instanceof DynamicTexture) entry.texture.update(source.flipY);
      else scene.getEngine().updateDynamicTexture(entry.texture.getInternalTexture(), image, source.flipY);
      entry.version = source.version;
    }

    // Compass cards scroll without a new bitmap. UV changes must not force a
    // re-upload. The CPU texture rotates about its centre before scaling.
    const t = entry.texture;
    t.wrapU = wrap(source.wrapS);
    t.wrapV = wrap(source.wrapT);
    t.uRotationCenter = source.center.x;
    t.vRotationCenter = source.center.y;
    t.wAng = -source.rotation;
    t.uScale = source.repeat.x;
    t.vScale = source.repeat.y;
    t.uOffset = source.offset.x + source.center.x * (1 - source.repeat.x);
    t.vOffset = source.offset.y + source.center.y * (1 - source.repeat.y);
    return t;
  }
  return {get, terrain, sceneryLoader, dispose() {
    for (const target of entries.keys()) release({target});
    terrain.dispose();
  }};
}

function fillMode(source, object) {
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
  const glass = glazing(source, object);
  if (source.isShaderMaterial && !glass) return createFlightShader(scene, source, object, getTexture);

  const material = new PBRMaterial(source.name || object?.name || source.type, scene);
  material.imageProcessingConfiguration = processing;
  // Unlit PBR uses the same linear vertex colours and sRGB texture decoding
  // as the lit assets, including when the terrain switches to its far ring.
  material.unlit = !!(source.isMeshBasicMaterial || source.isLineBasicMaterial || source.isPointsMaterial || source.isSpriteMaterial);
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
    material.twoSidedLighting = source.side === DoubleSide;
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
  material.backFaceCulling = source.side !== DoubleSide;
  material.cullBackFaces = source.side !== BackSide;
  material.disableDepthWrite = !source.depthWrite;
  material.disableColorWrite = !source.colorWrite;
  material.depthFunction = source.depthTest ? 0 : Constants.ALWAYS;
  material.alphaMode = source.blending === AdditiveBlending ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
  // Bjorli applies its original exponential fog in the linear terrain grade.
  material.fogEnabled = source.fog && !source.userData.groundTextures;
  // Babylon reverses the sign of both offsets for a reversed Z buffer.
  material.zOffset = source.polygonOffset ? source.polygonOffsetFactor : 0;
  material.zOffsetUnits = source.polygonOffset ? Math.round(source.polygonOffsetUnits) : 0;
  entry.update();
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
