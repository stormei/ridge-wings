import {trialSuffix,flightEvidence} from './terrain-flight.mjs';
// Resolve and check the versioned scenery fixtures without changing the simulator.
// Optional capture runs a single fixed view against an existing production build.
import {mkdir,writeFile} from 'node:fs/promises'
import {cpus,totalmem,platform} from 'node:os'
import {preview} from 'vite'
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {presets,reviewPose} from '../src/ui/scenery-review/presets.js'
const m=JSON.parse(readFileSync(new URL('../docs/engineering/visual-scenarios.json',import.meta.url),'utf8'))
const scenarios=[]
const ids=new Set()
const detail=process.argv.includes('--geometry-detail')
for(const scenario of detail?m.geometryDetail.scenarios:m.scenarios){
  const s={...m.defaults,...scenario}
  assert(!ids.has(s.id))
  ids.add(s.id)
  const w=m.weather[s.weather]
  assert(w && (!w.extends || m.weather[w.extends]))
  const weather={...m.weather[w.extends],...w}
  const [x,z,agl,heading,pitch]=s.camera
  if(s.preset) assert.deepEqual([presets[s.preset].x,presets[s.preset].z],[x,z])
  const row=reviewPose({x,z,agl,heading,pitch,view:'landscape'},
    {frame:{toSceneY:h=>h-583},elevationMsl:()=>0})
  assert(row.length===14 && row.every(Number.isFinite))
  scenarios.push({...s,weather,row})
}

function applyVisualScenario({s,verify}) {
  if (s.planned) throw Error('Fixture still awaiting validation')
  const w = s.weather
  const controls = {
    'condition-date':s.localDate, 'time-of-day':s.hour,
    'atmosphere-model':w.atmosphere, 'trees-setting':s.quality.trees,
    'cloud-renderer':'volumetric', 'cloud-quality':s.quality.cloudQuality,
    'cloud-realism':s.quality.cloudRealism, 'cloud-cover':w.lowCoverPct,
    'cloud-base':w.lowBaseM, 'cloud-depth':w.depthM,
    'high-cloud-cover':w.highCoverPct, 'high-cloud-base':w.highBaseM,
    'visibility-setting':w.visibilityKm, 'rain-setting':Number(w.rain),
    'wind-direction-setting':w.windFromDeg, 'wind-speed-setting':w.windKt,
    'turbulence-setting':w.turbulence
  }
  if(!verify) for (const [id,value] of Object.entries(controls)) {
    const el = document.getElementById(id)
    el.value = String(value)
    for (const event of ['input','change']) el.dispatchEvent(new Event(event,{bubbles:true}))
  }
  for (const [id,value] of Object.entries(controls)) {
    if (document.getElementById(id).value !== String(value)) throw Error(id)
  }
  const g = document.getElementById('game')
  if(!verify)g.flightViewTrack.load([s.row])
  return {controls,fov:g.dataset.cockpitFov,scale:g.dataset.meResolution,renderer:g.dataset.renderer}
}

const [outDir,id,label]=process.argv.slice(2)
if(!outDir||outDir==='--geometry-detail'){
 for(const scenario of scenarios)console.log(JSON.stringify(scenario))
}else{
 const s=scenarios.find(v=>v.id===id)
 assert.ok(s&&!s.planned,'Select a verified pose from the visual manifest')
 assert.ok(label&&/^[a-z0-9_-]+$/i.test(label),'Supply a unique capture label')
 const dir='tmp/visual/'+label+'/'+id
 await mkdir('tmp/visual/'+label,{recursive:true})
 await mkdir(dir)
 const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:4199}})
 const errors=[]
 const report={version:m.version,outDir,s,errors,cpu:cpus()[0]?.model,memoryBytes:totalmem(),platform:platform()}
 if(detail)report.detailVersion=m.geometryDetail.version
 let browser
 try{
  browser=await chromium.launch({channel:'chrome'})
  report.browser=browser.version()
  const [width,height]=s.viewportPx
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:s.deviceScaleFactor})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
   if(m.type()==='error'||/GPUValidationError|invalid shader module|device lost/i.test(m.text()))errors.push(m.text().slice(0,400))
  })
  const query=new URLSearchParams({location:s.location,aircraft:s.aircraft,preview:'cockpit',cockpitinspect:'1',
   viewtrack:'replay',sceneryreview:s.preset,time:s.hour,wind:s.weather.windKt,trees:s.quality.trees,
   cloudMode:s.quality.cloudMode,foundation:'1',bjorli10:'native',atmosphere:s.quality.atmosphere})
  if(process.argv.includes('--shadowpack'))query.set('shadowpack','1')
  for(const [key,value] of new URLSearchParams(trialSuffix(process.argv)))query.set(key,value)
  report.query=query.toString()
  await page.goto(server.resolvedUrls.local[0]+'?'+query)
  const panel=page.locator('#scenery-review')
  await panel.waitFor({state:'attached',timeout:120000})
  if(await panel.isVisible())await page.keyboard.press('h')
  await page.evaluate(applyVisualScenario,{s})
  await page.waitForFunction(()=>{
   const g=document.querySelector('#game'),a=g.readTerrainActivity(),v=JSON.parse(g.dataset.vegetationStats||'null')
   return v&&!v.pending&&g.dataset.terrainLods&&!a.active&&!a.pending&&!a.loadingRings&&!a.blends
  },null,{timeout:120000})
  await page.waitForTimeout(5000)
  report.effective=await page.evaluate(applyVisualScenario,{s,verify:true})
  report.flight=await flightEvidence(page,process.argv)
  report.shadows=await page.evaluate(()=>{
   const d=document.querySelector('#game').dataset
   return {packing:d.shadowPacking,trees:d.sceneryShadowTrees,size:d.sceneryShadows,mirror:JSON.parse(d.lakeMirror||'null')}
  })
  if(process.argv.includes('--shadowpack'))assert.equal(report.shadows.packing,'single')
  console.log(dir,report.effective,report.shadows)
  assert.equal(report.effective.renderer,s.quality.renderer)
  assert.ok(report.effective.fov?.endsWith('/'+s.horizontalFovDeg+'.0h'))
  assert.equal(report.effective.scale,width+'x'+height+' / '+width+'x'+height)
  await page.screenshot({path:dir+'/frame.png'})
  assert.deepEqual(errors,[])
 }catch(e){
  report.failure=e.message
  throw e
 }finally{
  await browser?.close()
  await server.close()
  await writeFile(dir+'/capture.json',JSON.stringify(report,null,2))
 }
}
