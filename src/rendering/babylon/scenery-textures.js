import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {KhronosTextureContainer2} from '@babylonjs/core/Misc/khronosTextureContainer2.js';
import {AutoReleaseWorkerPool} from '@babylonjs/core/Misc/workerPool.js';
import {Texture as SourceTexture, TextureLoader, ImageLoader} from 'three';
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
  if (!format) {
    if (dataset) dataset.ktx2Format = 'off';
    return fallback;
  }
  const loaded = new Set();
  return {
    load(url, onLoad) {
      const usage = bjorliScans.get(url);
      if (!usage) return fallback.load(url, onLoad);
      installWorkerPool();
      const source = new SourceTexture();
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
        new ImageLoader().load(url, image => {
          if (disposed || scene.isDisposed) return;
          source.removeEventListener('dispose', cancel);
          source.image = image;
          source.needsUpdate = true;
          onLoad?.(source);
        });
      }
      const texture = new Texture(compressedScan(url), scene, {
        invertY:false, gammaSpace:srgb, useSRGBBuffer:srgb, onError:recover,
        onLoad() {
          if (disposed || scene.isDisposed) return;
          const internal = texture.getInternalTexture();
          if (internal.format !== format || !internal.generateMipMaps) return recover();
          source.removeEventListener('dispose', cancel);
          source.image = texture.getSize();
          register(source, texture);
          loaded.add(url);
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
