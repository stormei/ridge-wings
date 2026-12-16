// Same-origin Vite assets, including in a production build. The flight only
// ships UASTC scans for the two native 4x4 block formats below.
import {workerFunction} from '@babylonjs/core/Misc/khronosTextureContainer2Worker.js';
import * as decoder from '@babylonjs/ktx2decoder';
import astc from '@babylonjs/ktx2decoder/wasm/uastc_astc.wasm?url';
import bc7 from '@babylonjs/ktx2decoder/wasm/uastc_bc7.wasm?url';
import zstd from '@babylonjs/ktx2decoder/wasm/zstddec.wasm?url';

decoder.LiteTranscoder_UASTC_ASTC.WasmModuleURL = astc;
decoder.LiteTranscoder_UASTC_BC7.WasmModuleURL = bc7;
decoder.ZSTDDecoder.WasmModuleURL = zstd;
workerFunction(decoder);
