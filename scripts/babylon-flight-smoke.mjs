import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {atmosphereProfiles} from '../src/rendering/babylon/atmosphere-profile.js';
import {cloudCascadeSize} from '../src/rendering/babylon/cloud-shadow.js';

const profile=process.argv.find(arg=>arg.startsWith('--atmosphere='))?.split('=')[1]??'standard';
const tier=atmosphereProfiles.indexOf(profile);
assert.ok(tier>=0,'Unknown atmosphere profile: '+profile);
// Exercise the production bundle, including its hashed GLB, visibility atlas
// and JSBSim WASM paths. A real WebGPU adapter and Chrome are required.
const server=await preview({
  build:{outDir:process.env.FLIGHTLINE_BUILD_DIR || 'dist'},
  preview:{host:'127.0.0.1',port:4187},
});
const url=new URL('/?location=bjorli&aircraft=as33me',server.resolvedUrls.local[0]);
// This test asserts the native 1.75 DPR aircraft raster. The live M76
// output cap is independent of the adaptive terrain resolution.
url.searchParams.set('nativeOutput','1');
// The density markers below exercise the regional weather layer explicitly.
url.searchParams.set('cloudMode','conditions');
const finish=process.argv.find(arg=>arg.startsWith('--finish='))?.split('=')[1];
if(finish!==undefined){
  assert.ok(['pristine','used'].includes(finish));
  url.searchParams.set('finish',finish);
}
if(tier)url.searchParams.set('atmosphere',profile);
const dir=process.env.FLIGHTLINE_SMOKE_DIR || (tier?'tmp/atmosphere-branch/'+profile+'/flight':'tmp/babylon');
await mkdir(dir,{recursive:true});
let browser;
try {
  browser=await chromium.launch({channel:'chrome'});
  const blocked=await browser.newPage();
  await blocked.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}));
  await blocked.goto(url.href);
  await blocked.getByText(/WebGPU is required/).waitFor({timeout:15000});
  assert.equal(await blocked.locator('#game').getAttribute('data-renderer'),null);
  await blocked.close();
  console.log('Unsupported browser received the WebGPU requirement.');

  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1.75});
  const errors=[];
  const pavement=new Set();
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(response.ok()&&/^\/textures\/m79\/asphalt(-normal)?\.jpg$/.test(path))pavement.add(path);
  });
  page.on('pageerror',error=>errors.push(error.stack||error.message));
  page.on('console',message=>{
    const text=message.text();
    if(/WebGPU uncaptured error|SHADER ERROR|BJS .*Error|model setup failed|Flight startup failed/.test(text)||
        (message.type()==='error'&&!text.includes('Failed to load resource')))errors.push(text);
  });
  await page.addInitScript(profileTier=>{
    const original=HTMLCanvasElement.prototype.getContext;
    // Inspect the WGSL actually submitted to WebGPU. A Babylon update
    // can change a PBR injection point without causing a compile error.
    // The mip chain must be generated in linear space before the PBR shaders sample it.
    const createTexture=GPUDevice.prototype.createTexture;
    window.srgbMips=false;
    let stagingDevice;
    // On the first actual strip upload, compare the final GPU image against
    // a full upload of that same canvas. This readback is smoke-test only.
    const copy=GPUQueue.prototype.copyExternalImageToTexture;
    async function checkAtlas(device,texture,source,flipY){
      const {width,height,format}=texture,bytes=width*height*4;
      const reference=device.createTexture({size:[width,height],format,
        usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT});
      const read=device.createBuffer({size:bytes*2,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      try{
        copy.call(device.queue,{source,flipY},{texture:reference},[width,height]);
        const encoder=device.createCommandEncoder();
        for(const [i,t] of [texture,reference].entries()){
          encoder.copyTextureToBuffer({texture:t},{buffer:read,offset:i*bytes,bytesPerRow:width*4},[width,height]);
        }
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const values=new Uint8Array(read.getMappedRange());
        let changed=0,max=0,total=0;
        for(let i=0;i<bytes;i++){
          const diff=Math.abs(values[i]-values[i+bytes]);
          if(diff){changed++;max=Math.max(max,diff);total+=diff;}
        }
        return {width,height,changed,max,mean:total/bytes};
      }finally{reference.destroy();read.destroy();}
    }
    GPUQueue.prototype.copyExternalImageToTexture=function(src,dst,extent){
      copy.call(this,src,dst,extent);
      const {texture}=dst;
      if(stagingDevice&&!window.atlasComparison&&src.source instanceof HTMLCanvasElement&&
         src.source.width===texture.width&&texture.width>=2048&&Array.isArray(extent)&&
         (extent[0]<texture.width||extent[1]<texture.height)){
        // The remaining strips are enqueued synchronously in this task.
        window.atlasComparison=Promise.resolve().then(()=>checkAtlas(stagingDevice,texture,src.source,src.flipY));
      }
    };
    // Both range histories must match cloud color after a live resize.
    // The separate cockpit depth buffer is at the display resolution.
    window.rangeTargets=new Map();
    window.shadowVelocities=new Set();
    // The cockpit must use the freshly reconstructed cloud shadow, even
    // on mirror and reflection frames. Check commands submitted to WebGPU.
    const begin=GPUCommandEncoder.prototype.beginRenderPass;
    const sun=window.aircraftSun={scalar:false,frames:0,stale:0,separate:0};
    let atlas=false,resolved=false;
    GPUCommandEncoder.prototype.beginRenderPass=function(info){
      const name=info.label??'';
      if(name.includes('Cloud cascades history')){atlas=true;resolved=false;}
      if(name.includes('Me cloud transmission'))sun.separate++;
      if(name.includes('Cumulus motion')){resolved=atlas;atlas=false;}
      if(name.includes('Me opaque and instrument colour')){
        if(!resolved)sun.stale++;
        sun.frames++;
        resolved=false;
      }
      return begin.call(this,info);
    };
    GPUDevice.prototype.createTexture=function(info){
      if(info.label==='Terrain row staging')stagingDevice=this;
      if(info.format.endsWith('-srgb')&&info.mipLevelCount>1)window.srgbMips=true;
      const texture=createTexture.call(this,info);
      if(info.format==='r32float'&&texture.width===1&&texture.height===1&&
         (info.usage&GPUTextureUsage.STORAGE_BINDING)&&(info.usage&GPUTextureUsage.TEXTURE_BINDING))sun.scalar=true;
      if(info.format==='rg16float'&&(info.usage&GPUTextureUsage.RENDER_ATTACHMENT)){
        window.shadowVelocities.add(texture.width+'x'+texture.height);
      }
      if(info.format==='r16float'&&(info.usage&GPUTextureUsage.RENDER_ATTACHMENT)){
        const key=texture.width+'x'+texture.height;
        window.rangeTargets.set(key,(window.rangeTargets.get(key)??0)+1);
      }
      return texture;
    };
    const createModule=GPUDevice.prototype.createShaderModule;
    window.missingWGSL=new Set(['fn accumulateWorld','fn FsrEasuF','fn FsrRcasF','shadow*=sceneryTransmission','fn clipHistory','fn pmremLevel','let tangentToWorld','let originPhase','fn curlLevel','let radiusMe','uniforms.meSample.xy','fn structureNormal','fn sampleBSM',
      'shadow=meShadow(','uniforms.meShadows.z','uniforms.meShadows.w','uniforms.meSunGain.rgb','currentCapture(hint,0.).a',
      'mePlaneTap(','meSlope(dpdx(uvz)','meLocalSun=textureLoad(meCloudTransmission','textureStore(aircraftSun,vec2i(0),vec4f(meCloudGain()','meContactLight(pixel,depth,dims)','1.72*meLight.a',
      'meGripDelta(', 'meBentSky', 'let rearRay=', 'let interfaceR=', 'let reflectedUV=', '0.1640*(surfaceMetallicOrReflectivityColorMap.b-.5)',
      'let innerReturn=.78+.18*oblique*interiorMe.a', 'span*separation/(span+separation)', 'if(meLight.a>0.)',
      'fn panelReturn','let samplePanel=', 'let railFlux=', 'let momentBits=', 'let contactSlack=', 'let thickness=clamp(',
      'let skinPair=', 'vertexOutputs.contactScale=', 'let rimWeight=', 'let filteredPF=', 'let daylightLCD=', 'let microBias=', 'let correctedUV=', 'let hairline=',
      'let cabinLight=', 'blocker=max(blocker,', 'let core=1.-smoothstep', 'let wedge=', 'let scatter=clamp(', 'let weaveCoverage=',
      'let passThrough=', 'let coatShare=', 'let blueExcess=', 'let earthMe=',
      'fn resolveMe','meGrain','let bundle=','lensAlpha','meHand','meTips',
      'fn aerialCloud','fn diffuseFlux','fn throughAcrylic','interiorDelta','let pathUV=fragmentInputs.carriageway','let divider=','let pbrBiome','let startTexels=pow',
      'mountainBeam(input.treePosition','shadow*=mountainBeam','ridge*groundCloudTransmission','groundHeight','fieldSlope','branchMap','crownOffset','fn agx','fn standColour','fn incomingWeight','vEmissiveColor*terrainPhotoRGB','lakeMask','meContrast','meSunAndSheen','meDfg','meOutdoor','meBackground','meRadiance','select(indirectMe','meInterior','polarizer']);
    // This launch is always at Bjorli. The regional daylight path
    // supersedes the generic cinematic zenith on every quality tier.
    for(const marker of ['let alpine=smoothstep(0.,1800.,heightM)','let clearSky=','let plumeStrength=','let puffUV=','let vigour=field.a','let rim=min(alpha,.22)','let residual=sampleSum.rgb','let folds=saturate((.855-fine)'])
      window.missingWGSL.add(marker);
    if(profileTier>0)for(const marker of ['fn sceneryAir','uniforms.directionalSky','let relief=',
      'let indirect=.0625','let baseLift=','let fadeOut='])window.missingWGSL.add(marker);
    if(profileTier===3)for(const marker of ['fn ridgeTransmission','scene.vEyePosition.xyz,fragmentInputs.ridgeLight.x)',
      'fn resolveSilhouette','let flank=','fn forestPatch','fn lakeSkyVisibility',
      'surfaceAlbedo*=fragmentInputs.ridgeLight.y','standTint(standTone)-floorShade',
      'let meSunOnly=true;', 'let curlWeight=', 'let lowDeck=',
      'info.specular=vec3f(0.)','return textureSampleLevel(meBackground,meBackgroundSampler,uv,0.).rgb',
      'let mountainHeight=','uniforms.forestDaylight','let veil=mix(scattered','let residual=rgb-',
      'let alpineRoughness=','let slopeShelter=','let fissure=','crownForm(seed,ground.z)','crownForm(seed,input.shade.y)','let uvSun=','uniforms.focusClip','let coverHere=',
      'let cragWeight=','let photoResidual=','let shapeWeight=','let meadowWeight=',
      'var sideWeight=','crownDepthSampler','let drainage=','let depression=','let recoveryUV=','uniforms.ridgePatchSteps','uniforms.focusClip3','let openEdge=','let pasture='])
     window.missingWGSL.add(marker);
    GPUDevice.prototype.createShaderModule=function(info){
      for(const marker of window.missingWGSL)if(info.code.includes(marker))window.missingWGSL.delete(marker);
      // A colour-derived flex shader also contains meTips. Require the
      // dedicated PCF writer with no normal work in the same module.
      if(info.code.includes('uniforms.meTips')&&info.code.includes('uniforms.biasAndScaleSM')&&
         !info.code.includes('normalUpdated'))window.wingDepthCompiled=true;
      return createModule.call(this,info);
    };
    window.contextTypes=new Set();
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      window.contextTypes.add(type);
      return original.call(this,type,...args);
    };
  },tier);
  const capture=async name=>page.screenshot({path:dir+'/'+name+'.png'});
  const state=()=>page.evaluate(()=>{
    const d=document.querySelector('#game').dataset;
    return {engine:d.engine,renderer:d.renderer,aircraftResolution:d.meResolution,contexts:[...window.contextTypes],elevation:d.elevation,
      profile:d.atmosphereProfile,march:d.cloudMarch,ridge:JSON.parse(d.ridgeLight||'{}'),
      terrain:d.terrainLods,trees:d.vegetationMode,sky:d.skyEngine,lighting:d.skyLighting,cloudEngine:d.cloudEngine,quality:d.cloudQuality,resolution:d.cloudResolution,clouds:Number(d.soaringClouds),
      temporal:d.cloudTemporal,phase:d.cloudPhase,history:d.cloudHistory,cascades:d.cloudCascades,
      sceneryTaa:d.sceneryTaa,sceneryFsr:d.sceneryFsr,sceneryShadows:d.sceneryShadows,ktx2Format:d.ktx2Format,ktx2Maps:Number(d.ktx2Maps),
      pipelinesWarm:Number(d.pipelinesWarm),pipelinesFailed:Number(d.pipelinesFailed),
      bundles:d.renderBundles,reused:Number(d.bundlesReused),
      cockpitHistory:d.meTemporal,probes:Number(d.meProbe),panelCaptures:Number(d.mePanelCaptures),fps:d.fps,calls:d.drawCalls,gpuMs:d.flightGpuMs,aircraft:JSON.parse(d.as33Me||'{}')};
  });
  try {
    url.searchParams.set('passprofile','1');
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    // The button exists before startup and is hidden again while the
    // departure imagery streams. Wait for the simulator's readiness signal.
    await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
    const launched=await state();
    // At 3000 ft the precise z18 grid borrows z16 pixels while the z15
    // valley is already visible. The seven-layer check below requires z18.
    for(const level of ['z16','z15','z12'])assert.ok(launched.terrain?.includes(level),'Missing launch layer '+level);
    await page.locator('#start-free').click();
    await page.waitForFunction(()=>Number(document.querySelector('#game').dataset.soaringClouds)>0);
    await page.waitForTimeout(2400);
    await capture('bjorli');
    const initial=await state();
    console.log('Exterior',initial);
    assert.equal(initial.renderer,'webgpu');
    assert.equal(initial.engine,'babylon');
    assert.equal(initial.sky,'babylon-wgsl');
    assert.equal(initial.lighting,'takram-irradiance');
    assert.equal(initial.cloudEngine,'takram');
    assert.equal(initial.profile,profile);
    assert.equal(initial.cascades,'2x'+cloudCascadeSize(tier));
    const side=cloudCascadeSize(tier);
    assert.ok(await page.evaluate(size=>window.shadowVelocities.has(size),2*side+'x'+side),'Missing RG16F shadow velocity');
    assert.equal(initial.temporal,'bayer-4x4');
    await page.waitForFunction(phase=>{
      const d=document.querySelector('#game').dataset;
      return d.cloudHistory==='reproject'&&d.cloudPhase!==phase;
    },initial.phase,{timeout:12000});
    assert.match(initial.resolution,/^\d+x\d+$/);
    assert.match(initial.elevation,/dtm1-patch\+dtm10/);
    assert.equal(initial.aircraft.station,'exterior');
    assert.equal(initial.aircraft.finish,finish??'pristine');
    // The 1440 × 900 viewport at 1.75 DPR must keep the same aircraft
    // raster in both views even if the scenery controller backs off.
    assert.match(initial.aircraftResolution,/^2520x1575 \/ /);
    assert.equal(initial.sceneryFsr,'easu+rcas');
    assert.equal(initial.cockpitHistory,'off');
    // The seat depth target should already exist, but the first live
    // cockpit must capture its own reflections and start fresh history.
    assert.ok(await page.evaluate(()=>window.rangeTargets.has('2520x1575')),'Missing preflight cockpit depth');
    assert.equal(initial.probes,0);
    assert.equal(initial.panelCaptures,0);
    assert.equal(initial.aircraft.version,'1.1');
    assert.equal(initial.aircraft.revision,15);
    assert.equal(initial.aircraft.registration,'D-KLME');
    assert.equal(initial.aircraft.pilot,true);
    assert.ok(initial.aircraft.ias>20&&Number.isFinite(initial.aircraft.altitude));
    assert.ok(initial.terrain?.includes('z16'),'Bjorli departure imagery missing');
    // Orbit below the wing for a sky-dominant frame. Exercise a live
    // resolution switch before returning to the pilot station.
    await page.locator('#lift-guide-setting').selectOption('off',{force:true});
    await page.mouse.move(780,490);
    // Looking towards the horizon at cruise altitude can submit only
    // distant crowns. Look down and explicitly request close branches
    // before validating their WGSL, regardless of adaptive frame rate.
    await page.locator('#trees-setting').selectOption('ultra',{force:true});
    await page.mouse.down();
    await page.mouse.move(780,684,{steps:6});
    await page.mouse.up();
    await page.waitForFunction(()=>!window.missingWGSL.has('branchMap'),null,{timeout:20000});
    await capture('forest');
    await page.locator('#trees-setting').selectOption('on',{force:true});
    await page.mouse.down();
    await page.mouse.move(570,373,{steps:5});
    await page.mouse.up();
    await page.locator('#cloud-quality').selectOption('cinematic',{force:true});
    await page.waitForTimeout(480);
    await capture('sky');
    await page.keyboard.press('c');
    await page.waitForFunction(()=>JSON.parse(document.querySelector('#game').dataset.as33Me).station==='cockpit');
    await page.waitForTimeout(1800);
    await capture('cockpit');
    await page.keyboard.press('g');
    await page.keyboard.press('e');
    await page.waitForFunction(()=>{
      const state=JSON.parse(document.querySelector('#game').dataset.as33Me);
      return state.gear>0&&state.travel>.25;
    },null,{timeout:18000});
    const oldSize=await page.locator('#game').getAttribute('data-me-resolution');
    assert.match(oldSize,/^2520x1575 \/ /);
    await page.setViewportSize({width:1250,height:750});
    // Resizing invalidates both histories. Wait for the resized targets
    // to complete a second frame. Bundle counters only refresh every 60
    // frames and can still show zero from the shadow pass rebuild.
    await page.waitForFunction(previous=>{
      const d=document.querySelector('#game').dataset;
      return d.meResolution!==previous&&d.meTemporal==='reproject'&&d.sceneryTaa==='reproject'&&
        (d.renderBundles==='off'||Number(d.bundlesReused)>0);
    },oldSize,{timeout:18000});
    const current=await state();
    await capture('controls');
    console.log('Cockpit',current);
    assert.equal(current.cockpitHistory,'reproject');
    assert.equal(current.sceneryTaa,'reproject');
    assert.equal(current.sceneryFsr,'easu+rcas');
    assert.equal(current.sceneryShadows,'2x1024');
    assert.equal(current.pipelinesFailed,0);
    const sun=await page.evaluate(()=>window.aircraftSun);
    assert.ok(sun.scalar&&sun.frames>1&&sun.stale===0&&sun.separate===0,JSON.stringify(sun));
    if(current.bundles!=='off')assert.ok(current.reused>0);
    // M79 replaces the sixth legacy scan with a colour and normal pair.
    if(current.ktx2Format!=='off')assert.equal(current.ktx2Maps,5);
    assert.deepEqual([...pavement].sort(),['/textures/m79/asphalt-normal.jpg','/textures/m79/asphalt.jpg']);
    assert.ok(current.probes>0);
    assert.ok(current.panelCaptures>0,"Forward cockpit capture missing");
    assert.notEqual(current.resolution,initial.resolution);
    for(const size of [initial.resolution,current.resolution]){
      const count=await page.evaluate(size=>window.rangeTargets.get(size)??0,size);
      assert.ok(count>=2,'Missing R16F cloud histories at '+size);
    }
    assert.ok(current.contexts.includes('webgpu'));
    assert.ok(!current.contexts.some(t=>t.includes('webgl')));
    assert.ok(current.calls>0&&initial.aircraft.altitude!==current.aircraft.altitude);
    await page.waitForFunction(()=>{
      const d=document.querySelector('#game').dataset;
      return d.terrainLods?.split(',').length===7&&JSON.parse(d.terrainAtlas||'{}').partial>0;
    },null,{timeout:120000});
    const streaming=await page.evaluate(()=>{
      const d=document.querySelector('#game').dataset;
      return [d.terrainStream,d.terrainAtlas,d.terrainVertices,d.terrainGrid].map(value=>JSON.parse(value));
    });
    console.log('Terrain streaming',streaming);
    const [cache,atlas,vertices,grid]=streaming;
    const loader=JSON.parse(await page.locator('#game').getAttribute('data-tile-loader'));
    assert.ok(loader.decoded>0,'Terrain worker returned no bitmaps');
    assert.equal(loader.fallback,0,'Unexpected main-thread bitmap fallback');
    assert.ok(cache.decodedBytes<=48*1024*1024&&cache.prefetched>0);
    assert.ok(atlas.reusedBytes>0&&atlas.fallbacks===0);
    await page.waitForFunction(()=>{
      const d=document.querySelector('#game').dataset;
      return JSON.parse(d.terrainCover||'{}').partialJobs>0&&JSON.parse(d.terrainBlends||'{}').completed>0;
    },null,{timeout:40000});
    const diagnostics=await page.evaluate(()=>{
      const d=document.querySelector('#game').dataset;
      return [d.terrainCover,d.terrainBlends,d.flightPasses,d.frameBudget].map(item=>JSON.parse(item));
    });
    console.log('Frame scheduling and terrain diagnostics',diagnostics);
    assert.ok(diagnostics[2].frames>0&&diagnostics[2].peaks.terrainUpload>=0);
    assert.ok(diagnostics[3].terrain>0);
    const comparison=await page.evaluate(()=>window.atlasComparison);
    console.log('GPU atlas versus full canvas',comparison);
    assert.ok(comparison&&comparison.mean<.1&&comparison.max<=3,'Unexpected colour or seams in the scrolled aerial atlas');
    assert.ok(vertices.retained>0);
    assert.ok(grid.workerJobs>=7&&!grid.fallbackJobs,grid.failure);
    if(tier===3){
      const {ridge}=await state();
      assert.ok(ridge.far>0&&ridge.local>0&&ridge.uploads>0,'Missing projected terrain shadows');
      assert.equal(await page.locator('#game').getAttribute('data-terrain-slopes'),
        'z18=512,z17=768,z16=768,z15=512,z14=1024');
    }
    assert.deepEqual(errors.slice(0,3),[]);
    assert.ok(await page.evaluate(()=>window.srgbMips),'No native sRGB mip chains created');
    assert.deepEqual(await page.evaluate(()=>[...window.missingWGSL]),[],'Missing WebGPU shader variants');
    assert.ok(await page.evaluate(()=>window.wingDepthCompiled),'Missing position-only wing shadow shader');
    console.log('Bjorli WebGPU flight passed. Screenshots in '+dir);
  } catch (error) {
    console.error('Browser errors',errors.slice(0,3));
    console.error('Flight state',await state().catch(()=>null));
    await capture('error').catch(()=>{});
    throw error;
  }
} finally {
  await browser?.close();
  await server.close();
}
