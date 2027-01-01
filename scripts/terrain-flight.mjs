import assert from 'node:assert/strict';

export function terrainTrial(args){
 const active=args.includes('--terrain-flight');
 return {terrainFlow:active||args.includes('--stream-flow'),
  gpuFlow:active||args.includes('--gpu-flow'),terrainDetail:active||args.includes('--terrain-detail')};
}

export function trialSuffix(args){
 return Object.entries(terrainTrial(args)).filter(([,enabled])=>enabled).map(([key])=>'&'+key+'=1').join('')+
  (args.includes('--probe-bands')?'&probeBands=1':'')+
  (args.includes('--exterior-queue')?'&exteriorQueue=1':'')+
  (args.includes('--terrain-v2')?'&terrainV2=1':'')+
  (args.includes('--terrain-m2')?'&terrainM2=1':'')+
  (args.includes('--terrain-m3')?'&terrainM3=1':'')+
  (args.includes('--terrain-m4')?'&terrainM4=1':'')+
  (args.includes('--terrain-m5')?'&terrainM5=1':'')+
  (args.includes('--terrain-m6')?'&terrainM6=1':'')+
  (args.includes('--terrain-m84')?'&terrainM84=1':'')+
  (args.includes('--terrain-m8')?'&terrainM8=1':'')+
  (args.includes('--m8-ortho')?'&m8ortho=1':'')+
  (args.includes('--prime-terrain')?'&primeTerrain=1':'');
}

// Read after motion so parsing and serializing the counters cannot contribute
// to the flight timing. The atlas and mirror counters include setup.
export async function flightEvidence(page,args,route){
 const expected=terrainTrial(args);
 const result=await page.evaluate(()=>{
  const canvas=document.getElementById('game'),d=canvas.dataset;
  const read=key=>JSON.parse(d[key]||'null');
  return {trial:read('terrainTrial'),atlas:read('terrainAtlas'),water:read('lakeMirror'),bands:read('meProbeBands'),
   terrainM4:canvas.terrainM4Status?.(),terrainM3:canvas.terrainM3Status?.(),terrainAtlasSize:canvas.terrainAtlasSize?.(),
   terrainM2:canvas.terrainM2Status?.(),m8Ortho:canvas.m8Ortho,
   terrainV2:canvas.terrainV2Status?.(),departure:canvas.departureDetail,exteriorQueue:canvas.exteriorQueue,survey:canvas.treeSurveyStats,
   clutter:canvas.groundClutterStats,verge:d.vergeQuality,trees:d.vegetationMode,
   landscape:d.landscapeOnly,shadowSize:d.sceneryShadows,history:d.sceneryTaa};
 });
 if(Object.values(expected).some(Boolean))assert.deepEqual(result.trial,expected);
 else assert.equal(result.trial,null);
 assert.equal(!!result.bands,args.includes('--probe-bands'),'probe band trial state');
 assert.equal(!!result.exteriorQueue,args.includes('--exterior-queue'),'exterior queue trial state');
 if(args.includes('--prime-terrain'))assert.ok(result.departure,'departure trial unavailable');
 assert.equal(result.terrainV2,args.includes('--terrain-v2')?'bound':undefined,'ENLB survey status');
 assert.equal(result.terrainM3,args.includes('--terrain-m3')?'bound':undefined,'ENLB material status');
 if(args.includes('--m8-ortho')){
  assert.equal(result.m8Ortho?.state,'ready','ENLB imagery pack');
  assert.ok(result.m8Ortho.tiles>0,'ENLB imagery never composited');
 }
 if(args.includes('--terrain-m4'))assert.equal(result.terrainM4,'bound','ENLB physical surface pages');
 if(args.includes('--terrain-m2')){
  assert.equal(result.terrainM2?.state,'ready','ENLB geometry status');
  if(args.includes('--terrain-m84'))assert.equal(result.terrainM2.variant,'m84','ENLB landscape field');
  // The Grove track stays over 1.5 km west of the ENLB origin. It must
  // not inherit displacement from the kilometre square at departure.
  if(route==='meadow'||route==='forest'){
   assert.equal(result.terrainM2.mesh?.count??0,0,'ENLB displacement outside survey square');
  }else assert.ok(result.terrainM2.last?.count>0,'ENLB mesh displacement missing');
 }else assert.equal(result.terrainM2,undefined);
 return result;
}
