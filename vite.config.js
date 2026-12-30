import {weatherPlugin} from './src/server/weather/service.js';
import {discus2cBuildAssets} from './src/server/discus2c-build-assets.js';
import {vossComparisonServer} from './src/server/voss-comparison-server.js';
import {flightBenchmarkServer} from './src/server/flight-benchmark-server.js';
import {defineConfig} from 'vite';
import {waterPresetServer} from './src/server/water-preset-server.js';
import {sceneryAuthServer} from './src/server/scenery-auth-server.js';
import {wasserkuppeImageryServer} from './src/server/wasserkuppe-imagery-server.js';
import {ignImageryServer} from './src/server/ign-imagery-server.js';
// Opt in on hosts where every imagery provider supports CORS or CORP.
const headers=process.env.FLIGHT_ISOLATED==='1'?{
 'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'
}:undefined;
export default defineConfig({
 preview:{headers},
 // Prepare the lazy gameplay dependencies before the planner navigates into a flight.
 optimizeDeps:{include:['utif','@babylonjs/core/Engines/webgpuEngine.js','@babylonjs/core/Materials/PBR/pbrMaterial.js','@0x62/jsbsim-wasm',
  // The extensions patch WebGPUEngine.prototype. Bundle them with the
  // engine so lazy cloud and forest imports use the same constructor.
  '@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender.js',
  '@babylonjs/core/Engines/WebGPU/Extensions/engine.computeShader.js',
  '@babylonjs/core/Materials/Textures/multiRenderTarget.js',
  // Prebundle extensions before an in-flight Discus group launch.
  '@babylonjs/loaders/glTF/glTFFileLoader.js','@babylonjs/loaders/glTF/2.0/glTFLoader.js',
  '@babylonjs/loaders/glTF/2.0/Extensions/ExtrasAsMetadata.js',
  '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_clearcoat.js',
  '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_ior.js',
  '@babylonjs/core/Meshes/Builders/cylinderBuilder.js',
  // Entries discovered only when the first KTX2 worker starts would
  // otherwise invalidate the flight's in-progress shader imports.
  '@babylonjs/core/Misc/khronosTextureContainer2Worker.js','@babylonjs/ktx2decoder']},
 plugins:[weatherPlugin(),discus2cBuildAssets(),vossComparisonServer(),flightBenchmarkServer(),sceneryAuthServer(),waterPresetServer(),ignImageryServer(),wasserkuppeImageryServer()],server:{headers,fs:{deny:['.env','.env.*','*.{crt,pem,key,p12,pfx,cer,der}','.npmrc','.yarnrc.yml','**/.git/**','**/frost.env']},watch:{ignored:['**/reports/native-flight/**','**/public/water-presets.json','**/public/water-presets.json.tmp','**/public/scenery/aubenasson/imagery/**','**/public/scenery/wasserkuppe/imagery/**']}},build:{rolldownOptions:{input:{clouds:'clouds.html',game:'index.html',vegetation:'vegetation.html',inspection:'aircraft/as33/view.html',discusInspection:'aircraft/discus2c-rebuild/imported.html',discusReflectionComparison:'aircraft/discus2c-rebuild/reflection-compare.html',electricInspection:'aircraft/as33-me/view.html',electricPanelReview:'aircraft/as33-me/panel-review.html',electricReferenceReview:'aircraft/as33-me/reference-review.html',portfolio:'behind-the-scenes.html',analysis:'flight-analysis.html'}}}});
