import {alpineRock} from '../../scenery/bjorli/alpine-rock.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {KhronosTextureContainer2} from '@babylonjs/core/Misc/khronosTextureContainer2.js';
import {AutoReleaseWorkerPool} from '@babylonjs/core/Misc/workerPool.js';
import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {scenery20} from './bjorli-ground.js';
import {bjorliScans, compressedScan, enlbSurface} from '../../scenery/bjorli/bjorli-scans.js';

export function scanFormat(caps) {
  // Match the decoder's UASTC priority. Avoid a second lossy re-encode
  // to ETC1 for packed channels on ETC2-only devices.
  if (caps.astc) return Constants.TEXTUREFORMAT_COMPRESSED_RGBA_ASTC_4x4;
  if (caps.bptc) return Constants.TEXTUREFORMAT_COMPRESSED_RGBA_BPTC_UNORM;
  return null;
}

function installWorkerPool() {
  KhronosTextureContainer2.WorkerPool ??= new AutoReleaseWorkerPool(2, async () => {
    const worker = new Worker(new URL('./ktx2-worker.js', import.meta.url), {type:'module'});
    // Messages are ordered. Queue init before the first decode. Babylon
    // handles errors and releases idle workers after the departure loads.
    worker.postMessage({action:'init'});
    return worker;
  });
}

export const trollWall='/textures/terrain/bjorli/troll-wall.ktx2';
export const cliffScan='/textures/terrain/bjorli/cliff-normal.ktx2';

export function packCliffPixels(normal, cliff, size) {
  const data = new Uint8Array(size*size*4);
  for (let y=0; y<size; y++) {
    for (let x=0; x<size; x++) {
      const i=(y*size+x)*4, j=((size-y-1)*size+x)*4;
      data[j]=normal?.[i] ?? 128;
      data[j+1]=normal?.[i+1] ?? 128;
      data[j+2]=cliff?.[i] ?? 128;
      data[j+3]=cliff?.[i+3] ?? 128;
    }
  }
  return data;
}

// The terrain and runway builders set UVs synchronously after load().
// Keep those controls separate from the Babylon texture while it decodes.
export class SceneryMap {
  isTexture=true;
  repeat=Vector2.One();
  center=Vector2.Zero();
  offset=Vector2.Zero();
  rotation=0;
  channel=0;
  anisotropy=1;
  colorSpace='';
  texture=null;
  pending=null;
  #owner;
  constructor(owner){this.#owner=owner;}
  dispose(){
    if(!this.#owner?.delete(this))return;
    this.#owner=null;
    this.pending?.dispose();
    this.texture?.dispose();
    this.pending=this.texture=null;
  }
}

// Match the linear KTX2 channel layout and flipped rows on other adapters.
async function unpackedCliff(url,scene,active) {
  const size=1024;
  async function pixels(path) {
    try {
      const image=new Image();
      image.crossOrigin='anonymous';
      image.src=path;
      await image.decode();
      if(!active())return;
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,size,size);
      return ctx.getImageData(0,0,size,size).data;
    } catch (error) {
      if(active())console.warn('Using neutral terrain channels for',path,error);
    }
  }
  const [normal,cliff]=await Promise.all([pixels(url),pixels('/terrain/trollveggen/cliff-surface.png')]);
  if(!active())return;
  return new RawTexture(packCliffPixels(normal,cliff,size),size,size,Constants.TEXTUREFORMAT_RGBA,
    scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
}

export function createSceneryLoader(scene) {
  const engine=scene.getEngine();
  const dataset=engine.getRenderingCanvas()?.dataset;
  const enabled=engine.isWebGPU&&typeof Worker!=='undefined'&&
    new URLSearchParams(globalThis.location?.search).get('ktx2')!=='0';
  const format=enabled&&scanFormat(engine.getCaps());
  if(!format&&dataset)dataset.ktx2Format='off';
  const loaded=new Set(),maps=new Set();
  function load(url,onLoad,onFailure){
    const source=new SceneryMap(maps);
    maps.add(source);
    const active=()=>maps.has(source)&&!scene.isDisposed;
    const usage=url===enlbSurface?'linear':bjorliScans.get(url);
    const packed=scenery20&&usage==='normal';
    function publish(texture){
      if(!active()){texture?.dispose();return;}
      source.pending=null;
      source.texture=texture;
      onLoad?.(source);
    }
    function original(){
      if(!active())return;
      if(url===enlbSurface){
        source.dispose();
        onFailure?.('Compressed surface pages unavailable');
        return;
      }
      if(packed){
        unpackedCliff(url,scene,active).then(publish);
        return;
      }
      // Read colorSpace after the caller configures the map. The JPEG
      // needs a vertical flip, whereas prepacked KTX2 rows are ready.
      const srgb=source.colorSpace==='srgb';
      const texture=source.pending=new Texture(url,scene,{
        invertY:true,gammaSpace:srgb,useSRGBBuffer:srgb,
        samplingMode:Texture.TRILINEAR_SAMPLINGMODE,
        onLoad(){if(source.pending===texture)publish(texture);},
        onError(message){
          if(!active())return;
          source.dispose();
          if(onFailure)onFailure(message);
          else console.warn('Scenery image unavailable',url,message);
        }
      });
    }
    if(!usage||!format){
      queueMicrotask(original);
      return source;
    }
    installWorkerPool();
    const srgb=usage==='srgb';
    function recover(){
      if(!active()||source.pending!==texture)return;
      source.pending=null;
      texture.dispose();
      original();
    }
    const texture=source.pending=new Texture(packed?(alpineRock?trollWall:cliffScan):compressedScan(url),scene,{
      invertY:false,gammaSpace:srgb,useSRGBBuffer:srgb,onError:recover,
      onLoad(){
        if(!active()||source.pending!==texture)return;
        const internal=texture.getInternalTexture();
        if(internal.format!==format||!internal.generateMipMaps)return recover();
        loaded.add(url);
        if(dataset){
          if(packed)dataset.wallResolution=String(texture.getSize().width);
          dataset.ktx2Format=format===Constants.TEXTUREFORMAT_COMPRESSED_RGBA_ASTC_4x4?'astc-4x4':'bc7';
          dataset.ktx2Maps=String(loaded.size);
        }
        publish(texture);
      }
    });
    return source;
  }
  const cleanup=new Set();
  return {load,onDispose(callback){cleanup.add(callback);},dispose(){
    for(const callback of cleanup)callback();
    cleanup.clear();
    for(const source of maps)source.dispose();
  }};
}
