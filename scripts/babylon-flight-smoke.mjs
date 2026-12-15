import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';

// Exercise the production bundle, including its hashed GLB, visibility atlas
// and JSBSim WASM paths. A real WebGPU adapter and Chrome are required.
const server=await preview({preview:{host:'127.0.0.1',port:4187}});
const url=new URL('/?location=bjorli&aircraft=as33me',server.resolvedUrls.local[0]);
const dir='tmp/babylon';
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

  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.stack||error.message));
  page.on('console',message=>{
    const text=message.text();
    if(/WebGPU uncaptured error|SHADER ERROR|BJS .*Error|model setup failed|Flight startup failed/.test(text)||
        (message.type()==='error'&&!text.includes('Failed to load resource')))errors.push(text);
  });
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    // Inspect the WGSL actually submitted to WebGPU. A Babylon update
    // can change a PBR injection point without causing a compile error.
    // The mip chain must be generated in linear space before the PBR shaders sample it.
    const createTexture=GPUDevice.prototype.createTexture;
    window.srgbMips=false;
    GPUDevice.prototype.createTexture=function(info){
      if(info.format.endsWith('-srgb')&&info.mipLevelCount>1)window.srgbMips=true;
      return createTexture.call(this,info);
    };
    const createModule=GPUDevice.prototype.createShaderModule;
    window.missingWGSL=new Set(['fn clipHistory','fn pmremLevel','let tangentToWorld','let originPhase','fn curlLevel','let radiusMe','uniforms.meSample.xy','fn structureNormal','fn sampleBSM',
      'shadow=meShadow(','uniforms.meShadows.z','uniforms.meShadows.w','uniforms.meSunGain.rgb','currentCapture(hint,0.).a',
      'mePlaneTap(','meSlope(dpdx(uvz)','meLocalSun=meCloudGain()','meContactLight(pixel,depth,dims)','1.72*meLight.a',
      'fn resolveMe','meGrain','let bundle=','lensAlpha','meHand','meTips',
      'fn aerialCloud','fn diffuseFlux','fn throughAcrylic','interiorDelta','let roadEdge','let pbrBiome','let startTexels=pow',
      'groundCloudTransmission(input.treePosition','shadow*=groundCloudTransmission','groundHeight','fieldSlope','branchMap','crownOffset','fn agx','fn standColour','lakeMask','meContrast','meSunAndSheen','meDfg','meOutdoor','meBackground','meRadiance','select(indirectMe','meInterior','polarizer']);
    GPUDevice.prototype.createShaderModule=function(info){
      for(const marker of window.missingWGSL)if(info.code.includes(marker))window.missingWGSL.delete(marker);
      return createModule.call(this,info);
    };
    window.contextTypes=new Set();
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      window.contextTypes.add(type);
      return original.call(this,type,...args);
    };
  });
  const capture=async name=>page.screenshot({path:dir+'/'+name+'.png'});
  const state=()=>page.evaluate(()=>{
    const d=document.querySelector('#game').dataset;
    return {engine:d.engine,renderer:d.renderer,contexts:[...window.contextTypes],elevation:d.elevation,
      terrain:d.terrainLods,trees:d.vegetationMode,sky:d.skyEngine,lighting:d.skyLighting,cloudEngine:d.cloudEngine,quality:d.cloudQuality,resolution:d.cloudResolution,clouds:Number(d.soaringClouds),
      temporal:d.cloudTemporal,phase:d.cloudPhase,history:d.cloudHistory,cascades:d.cloudCascades,
      cockpitHistory:d.meTemporal,probes:Number(d.meProbe),fps:d.fps,calls:d.drawCalls,gpuMs:d.flightGpuMs,aircraft:JSON.parse(d.as33Me||'{}')};
  });
  try {
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    // The button exists before startup and is hidden again while the
    // departure imagery streams. Wait for the simulator's readiness signal.
    await page.locator('#setup-progress.complete').waitFor({state:'attached',timeout:180000});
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
    assert.equal(initial.cascades,'2x256');
    assert.equal(initial.temporal,'bayer-4x4');
    await page.waitForFunction(phase=>{
      const d=document.querySelector('#game').dataset;
      return d.cloudHistory==='reproject'&&d.cloudPhase!==phase;
    },initial.phase,{timeout:12000});
    assert.match(initial.resolution,/^\d+x\d+$/);
    assert.match(initial.elevation,/dtm1-patch\+dtm10/);
    assert.equal(initial.aircraft.station,'exterior');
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
    await page.setViewportSize({width:1250,height:750});
    await page.waitForTimeout(850);
    await capture('controls');
    const current=await state();
    console.log('Cockpit',current);
    assert.equal(current.cockpitHistory,'reproject');
    assert.ok(current.probes>0);
    assert.notEqual(current.resolution,initial.resolution);
    assert.ok(current.contexts.includes('webgpu'));
    assert.ok(!current.contexts.some(t=>t.includes('webgl')));
    assert.ok(current.calls>0&&initial.aircraft.altitude!==current.aircraft.altitude);
    assert.deepEqual(errors.slice(0,3),[]);
    assert.ok(await page.evaluate(()=>window.srgbMips),'No native sRGB mip chains created');
    assert.deepEqual(await page.evaluate(()=>[...window.missingWGSL]),[],'Missing WebGPU shader variants');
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
