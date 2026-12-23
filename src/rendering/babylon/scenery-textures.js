import {alpineRock} from '../../scenery/bjorli/alpine-rock.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {KhronosTextureContainer2} from '@babylonjs/core/Misc/khronosTextureContainer2.js';
import {AutoReleaseWorkerPool} from '@babylonjs/core/Misc/workerPool.js';
import {Texture as SourceTexture, TextureLoader, ImageLoader} from 'three';
import {scenery20} from './bjorli-ground.js';
import {bjorliScans, compressedScan} from '../../scenery/bjorli/bjorli-scans.js';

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

// Match the linear KTX2 channel layout and flipped rows on other adapters.
async function unpackedCliff(source, url, scene, onLoad) {
  let disposed=false;
  const stop=()=>{disposed=true;};
  source.addEventListener('dispose',stop);
  const size=1024;
  async function pixels(path) {
    try {
      const image=await new ImageLoader().loadAsync(path);
      if (disposed || scene.isDisposed) return;
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=size;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0,size,size);
      return ctx.getImageData(0,0,size,size).data;
    } catch (error) {
      console.warn('Using neutral terrain channels for',path,error);
    }
  }
  const [normal,cliff]=await Promise.all([pixels(url),pixels('/terrain/trollveggen/cliff-surface.png')]);
  source.removeEventListener('dispose',stop);
  if (disposed || scene.isDisposed) return;
  source.isDataTexture=true;
  source.flipY=false;
  source.image={width:size,height:size,data:packCliffPixels(normal,cliff,size)};
  source.needsUpdate=true;
  onLoad?.(source);
}

// Drop-in loader for the flight's named, immutable scans. Keep the Three
// texture as the source of UV transforms, with the pixels owned by Babylon.
// The original JPEG is only requested on unsupported adapters or failure.
export function createSceneryLoader(scene, register) {
  const engine = scene.getEngine();
  const dataset = engine.getRenderingCanvas()?.dataset;
  const enabled = engine.isWebGPU && typeof Worker !== 'undefined' &&
    new URLSearchParams(globalThis.location?.search).get('ktx2') !== '0';
  const format = enabled && scanFormat(engine.getCaps());
  const fallback = new TextureLoader();
  if (!format && dataset) dataset.ktx2Format = 'off';
  const loaded = new Set();
  return {
    load(url, onLoad) {
      const usage = bjorliScans.get(url);
      const packed = scenery20 && usage === 'normal';
      if (!usage || (!format && !packed)) return fallback.load(url, onLoad);
      const source = new SourceTexture();
      if (!format) {
        unpackedCliff(source,url,scene,onLoad);
        return source;
      }
      installWorkerPool();
      const srgb = usage === 'srgb';
      let disposed = false;
      function cancel() {
        disposed = true;
        source.removeEventListener('dispose', cancel);
        texture.dispose();
      }
      function recover() {
        if (disposed || scene.isDisposed) return;
        texture.dispose();
        if (packed) {
          source.removeEventListener('dispose', cancel);
          return unpackedCliff(source,url,scene,onLoad);
        }
        new ImageLoader().load(url, image => {
          if (disposed || scene.isDisposed) return;
          source.removeEventListener('dispose', cancel);
          source.image = image;
          source.needsUpdate = true;
          onLoad?.(source);
        });
      }
      const texture = new Texture(packed ? (alpineRock?trollWall:cliffScan) : compressedScan(url), scene, {
        invertY:false, gammaSpace:srgb, useSRGBBuffer:srgb, onError:recover,
        onLoad() {
          if (disposed || scene.isDisposed) return;
          const internal = texture.getInternalTexture();
          if (internal.format !== format || !internal.generateMipMaps) return recover();
          source.removeEventListener('dispose', cancel);
          source.image = texture.getSize();
          register(source, texture);
          loaded.add(url);
          if(dataset&&packed)dataset.wallResolution=String(source.image.width);
          if (dataset) {
            dataset.ktx2Format = format === Constants.TEXTUREFORMAT_COMPRESSED_RGBA_ASTC_4x4 ? 'astc-4x4' : 'bc7';
            dataset.ktx2Maps = String(loaded.size);
          }
          onLoad?.(source);
        },
      });
      source.addEventListener('dispose', cancel);
      return source;
    },
  };
}
