import {BaseTexture} from '@babylonjs/core/Materials/Textures/baseTexture.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {createSceneryLoader,SceneryMap} from './scenery-textures.js';
import {createTerrainAtlas} from './terrain-atlas.js';
import {PixelField} from './pixel-field.js';

// Numeric tags on existing CPU asset descriptors. Decode only at the
// import boundary. All GPU resources use Babylon formats and samplers.
const RepeatWrapping=1000,MirroredRepeatWrapping=1002,NearestFilter=1003;
const FloatType=1015,HalfFloatType=1016,RedFormat=1028,RGFormat=1030;
const SRGBColorSpace='srgb';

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

export function textureLibrary(scene) {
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
  const sceneryLoader = createSceneryLoader(scene);
  const fields=new Map();
  function releaseField(field){
    const entry=fields.get(field);
    field.onDisposeObservable.remove(entry.observer);
    entry.texture.dispose();
    fields.delete(field);
  }
  function fieldTexture(field){
    let entry=fields.get(field);
    if(!entry){
      entry={texture:field.create(scene),version:field.version,observer:field.onDisposeObservable.add(releaseField)};
      fields.set(field,entry);
    }else if(entry.version!==field.version){
      if(field.canvas)scene.getEngine().updateDynamicTexture(entry.texture.getInternalTexture(),field.image.data,field.flipY??true);
      else entry.texture.update(field.image.data);
      entry.version=field.version;
    }
    field.syncUV?.(entry.texture);
    return entry.texture;
  }
  function get(source) {
    if (!source || source.isRenderTargetTexture || source.isCubeTexture) return null;
    if(source instanceof BaseTexture)return source;
    if(source instanceof PixelField)return fieldTexture(source);
    if(source instanceof SceneryMap){
      return source.texture?bindUV(configure(source.texture,source),source):null;
    }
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

    return bindUV(entry.texture,source);
  }
  function bindUV(t,source){
    // Compass cards scroll without a new bitmap. UV changes must not force a
    // re-upload. The CPU texture rotates about its centre before scaling.
    t.wrapU = source.tile===true?Texture.WRAP_ADDRESSMODE:wrap(source.wrapS);
    t.wrapV = source.tile===true?Texture.WRAP_ADDRESSMODE:wrap(source.wrapT);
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
    for(const field of fields.keys())releaseField(field);
    sceneryLoader.dispose();
    terrain.dispose();
  }};
}
