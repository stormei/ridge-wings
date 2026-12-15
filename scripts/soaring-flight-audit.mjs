import {runScenario,mean,range} from './ls8-flight-suite.mjs';

const trials=[
 {name:'25° in still air',bankDeg:25,speedKts:50},
 {name:'35° in still air',bankDeg:35,speedKts:54},
 {name:'43° in still air',bankDeg:43,speedKts:57},
 {name:'30° drifting thermal',bankDeg:30,speedKts:53,thermal:true},
 {name:'35° with 150 kg water ballast',bankDeg:35,speedKts:62,ballast:true}
];
const rounded=value=>Number(value.toFixed(2));
let previousSink=0;
for(const {name,ballast,...soaring} of trials){
 const initial=ballast?Object.fromEntries([40,55,55,40].map((part,index)=>[
  `inertia/pointmass-weight-lbs[${index+5}]`,150*part/190*2.20462262
 ])):undefined;
 const samples=runScenario({duration:150,solveLaunch:true,samplePeriod:.25,soaring,initial});
 const late=samples.filter(sample=>sample.t>=105);
 const climb=mean(late,'vs')*.3048,bank=mean(late,'bank'),speed=mean(late,'speed');
 const entry=samples.find(sample=>sample.airUp>.7);
 const coordinated=mean(late.map(sample=>({slip:Math.abs(sample.beta)})),'slip');
 const stable=Math.abs(speed-soaring.speedKts)<1&&range(late,'speed')<3&&coordinated<4;
 const outcome=soaring.thermal
  ?Boolean(entry&&climb>.3&&mean(late,'coreDistance')<165&&mean(late,'vario')>0)
  :Math.abs(bank-soaring.bankDeg)<2&&climb<-.7&&(ballast||-climb>previousSink);
 if(!soaring.thermal&&!ballast)previousSink=-climb;
 if(!stable||!outcome)process.exitCode=1;
 console.log(JSON.stringify({name,pass:stable&&outcome,bankDeg:rounded(bank),iasKts:rounded(speed),
  slipDeg:rounded(coordinated),loadFactor:rounded(mean(late,'load')),climbMps:rounded(climb),
  varioMps:rounded(mean(late,'vario')),massKg:rounded(mean(late,'massKg')),
  ...(soaring.thermal?{entrySeconds:entry?.t,coreOffsetM:rounded(mean(late,'coreDistance')),airLiftMps:rounded(mean(late,'airUp'))}:{})}));
}

const signedPeak=(samples,key)=>samples.reduce((peak,sample)=>
 Math.abs(sample[key])>Math.abs(peak)?sample[key]:peak,0);
const entries=Object.fromEntries(['still','left','right','uniform'].map(thermalEntry=>{
 const samples=runScenario({thermalEntry,solveLaunch:true,duration:16,samplePeriod:.1,
  initial:{'ic/psi-true-deg':0}});
 return [thermalEntry,{
  bankDeg:signedPeak(samples,'bank'),rollRateDegSec:signedPeak(samples,'rollRate'),
  thermalMomentLbFt:signedPeak(samples,'rollMoment'),
  climbMps:mean(samples.filter(sample=>sample.t>=10),'vs')*.3048
 }];
}));
const {left,right,uniform,still}=entries;
const mirrors=Math.abs(left.rollRateDegSec+right.rollRateDegSec)<.2;
const entryChecks={
 still:still.climbMps<-.5&&Math.abs(still.bankDeg)<.1&&still.thermalMomentLbFt===0,
 left:mirrors&&left.bankDeg>2&&left.rollRateDegSec>.5&&left.thermalMomentLbFt>0,
 right:mirrors&&right.bankDeg<-2&&right.rollRateDegSec<-.5&&right.thermalMomentLbFt<0,
 uniform:uniform.climbMps>1&&Math.abs(uniform.bankDeg)<.1&&uniform.thermalMomentLbFt===0
};
for(const [field,metrics] of Object.entries(entries)){
 const pass=entryChecks[field];
 if(!pass)process.exitCode=1;
 console.log(JSON.stringify({name:`Hands-off LS8: ${field}`,pass,
  ...Object.fromEntries(Object.entries(metrics).map(([key,value])=>[key,rounded(value)]))}));
}

const peak=(samples,key)=>samples.reduce((a,b)=>b[key]>a[key]?b:a);
for(const aircraft of ['ls8','arcus']){
 if(aircraft==='arcus'){
  const control=runScenario({aircraft,thermalEntry:'uniform',duration:16,solveLaunch:true,samplePeriod:.1,initial:{'ic/psi-true-deg':0}});
  const bank=signedPeak(control,'bank'),climb=mean(control.filter(s=>s.t>=10),'vs')*.3048;
  const pass=Math.abs(bank)<.1&&climb>1&&signedPeak(control,'rollMoment')===0;
  if(!pass)process.exitCode=1;
  console.log(JSON.stringify({name:'Hands-off Arcus: uniform',pass,bankDeg:rounded(bank),climbMps:rounded(climb)}));
 }
 for(const height of [750,1050])for(const side of ['left','right']){
  const samples=runScenario({aircraft,regionalEntry:{height,side},duration:24,solveLaunch:true,samplePeriod:.1});
  // Exclude the launch transient. Both offsets intercept the same seeded site.
  const approach=samples.filter(s=>s.t>=5&&s.t<=18);
  const roll=signedPeak(approach,'rollRate'),moment=signedPeak(approach,'rollMoment');
  const core=peak(approach,'thermal'),surge=peak(approach,'load'),indication=peak(approach,'vario');
  const edge=peak(approach,'shear'),gust=signedPeak(approach,'gust'),sign=side==='left'?1:-1;
  const pass=sign*roll>.25&&sign*moment>25&&core.thermal>.8&&edge.shear>.005&&Math.abs(gust)>.08&&surge.load>1.01&&indication.t>=core.t;
  if(!pass)process.exitCode=1;
  console.log(JSON.stringify({name:`Bjorli ${aircraft}: ${height} m above airport, lift on ${side}`,pass,
   rollDegSec:rounded(roll),peakLoad:rounded(surge.load),peakLoadSeconds:rounded(surge.t),
   peakThermalMps:rounded(core.thermal),peakThermalSeconds:rounded(core.t),
   peakVarioMps:rounded(indication.vario),peakVarioSeconds:rounded(indication.t),peakConvectiveGustMps:rounded(gust)}));
 }
}
