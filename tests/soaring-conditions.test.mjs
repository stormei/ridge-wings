import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeConditions,loadConditionProfiles,saveConditionProfile,conditionInstant} from '../src/atmosphere/soaring-condition-data.js';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
import {injectConditionCoverage,applyConditionCloudLayers} from '../src/rendering/clouds/condition-clouds.js';
import {CloudsEffect} from '@takram/three-clouds';
import {PerspectiveCamera} from 'three';
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};};
test('strong cumulus survives saved profile loading',()=>{
 const s=storage();saveConditionProfile(s,'schanis','Strong test',{'atmosphere-model':'strong'});
 const loaded=loadConditionProfiles(s,'schanis')[0].weather;
 assert.equal(loaded['atmosphere-model'],'strong');assert.equal(loaded['cloud-base'],'1750');assert.equal(loaded['cloud-depth'],'1250');
});
test('profiles round trip all weather fields and remain isolated by location',()=>{
 const s=storage(),weather=normalizeConditions({'wind-speed-setting':21,'condition-date':'2026-09-10','time-of-day':11,'atmosphere-model':'blue'});
 saveConditionProfile(s,'bjorli','Westerly',weather);saveConditionProfile(s,'schanis','Westerly',{'wind-speed-setting':8});
 assert.deepEqual(loadConditionProfiles(s,'bjorli')[0].weather,weather);
 assert.equal(loadConditionProfiles(s,'schanis')[0].weather['wind-speed-setting'],'8');
 saveConditionProfile(s,'bjorli','Westerly',{'wind-speed-setting':18});assert.equal(loadConditionProfiles(s,'bjorli').length,1);
});
test('invalid storage, values and dates are handled without importing unrelated settings',()=>{
 assert.deepEqual(loadConditionProfiles({getItem:()=>'{broken'},'bjorli'),[]);
 const n=normalizeConditions({'cloud-cover':400,'wind-speed-setting':NaN,'condition-date':'2026-02-31','atmosphere-model':'imported','water-realism':'standard'});
 assert.equal(n['cloud-cover'],'38');assert.equal(n['wind-speed-setting'],'12');assert.equal(n['condition-date'],'2026-06-19');assert.equal(n['atmosphere-model'],'fair');assert.equal(n['water-realism'],undefined);
 assert.throws(()=>saveConditionProfile({getItem:()=>null,setItem:()=>{throw Error('quota');}},'bjorli','Test',{}),/quota/);
});
test('air mass overrides obsolete independent cloud controls, including zero-depth blue thermals',()=>{
 for(const [model,base,depth,cover] of [['fair','1375','825','38'],['strong','1750','1250','48'],['blue','3000','0','0'],['stable','875','75','12']]){
  const weather=normalizeConditions({'atmosphere-model':model,'cloud-base':500,'cloud-depth':2400,'cloud-cover':100,'ridge-setting':0});
  assert.equal(weather['cloud-base'],base);assert.equal(weather['cloud-depth'],depth);assert.equal(weather['cloud-cover'],cover);assert.equal(weather['ridge-setting'],'100');
  assert.deepEqual(normalizeConditions(weather),weather);
 }
 assert.equal(normalizeConditions({'atmosphere-model':'legacy'})['atmosphere-model'],'fair');
});
test('scene time uses airport timezone and seasonal DST',()=>{
 assert.equal(conditionInstant('2026-06-19',14,'bjorli'),'2026-06-19T12:00:00.000Z');
 assert.equal(conditionInstant('2026-01-19',14,'schanis'),'2026-01-19T13:00:00.000Z');
 assert.equal(conditionInstant('2026-06-19',14,'omarama'),'2026-06-19T02:00:00.000Z');
});
test('ridge preview shares the mechanical flow and reverses on a wind-facing slope',()=>{
 const engine=createSoaringWeather({height:(x,z)=>x*.25});
 engine.configure({windFrom:270,windMps:8,ridge:1});const west=engine.ridgeAt({x:0,z:0,y:150});
 engine.configure({windFrom:90,windMps:8,ridge:1});const east=engine.ridgeAt({x:0,z:0,y:150});
 assert.ok(west.ridge>0);assert.ok(east.ridge<0);
 engine.configure({windMps:0});assert.equal(engine.ridgeAt({x:0,z:0,y:150}).ridge,0);
});
test('authored cloud conditions retain native morphology, with matched view/shadow coverage',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera()),native=effect.cloudLayers.map(l=>l.clone());
 for(const material of [effect.cloudsPass.currentMaterial,effect.shadowPass.currentMaterial]){
  const shader=injectConditionCoverage(material.fragmentShader);
  assert.ok(shader.includes('cloudLayerCoverage * heightScale'));
  assert.ok(shader.includes('mix(localWeather, vec4(1.0), coverageFilterWidths)'));
  assert.ok(!shader.includes('thermalCloudTexture'));assert.ok(shader.includes('density = remapClamped(density * 2.0'));
 }
 applyConditionCloudLayers(effect,native,{elevation:583,base:1375,depth:825,highBase:6500,highCoverage:.18});
 assert.equal(effect.cloudLayers[0].altitude,1958);assert.equal(effect.cloudLayers[1].height,825);
 assert.equal(effect.cloudLayers[0].shapeAmount,native[0].shapeAmount);
 applyConditionCloudLayers(effect,native,{elevation:583,base:3000,depth:0,highBase:6500,highCoverage:0});
 assert.equal(effect.cloudLayers[0].densityScale,0);assert.equal(effect.cloudLayers[1].densityScale,0);
 effect.dispose();
});
test('playable middle cloud deck can appear by itself and disappear on weather changes',()=>{
 const effect=new CloudsEffect(new PerspectiveCamera()),native=effect.cloudLayers.map(l=>l.clone());
 const conditions={elevation:583,base:1600,depth:0,highBase:7500,highCoverage:0,midCoverage:.8};
 applyConditionCloudLayers(effect,native,conditions);
 assert.deepEqual(Array.from(effect.cloudLayers,l=>l.densityScale>0),[false,false,false,true]);
 assert.equal(effect.cloudLayers[3].altitude,4083);
 assert.equal(effect.cloudLayers[3].channel,'b');
 applyConditionCloudLayers(effect,native,{...conditions,midCoverage:0});
 assert.equal(effect.cloudLayers[3].shadow,false);
 assert.equal(effect.cloudLayers[3].height,0);effect.dispose();
});
