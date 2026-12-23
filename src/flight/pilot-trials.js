import {normalizeConditions} from '../atmosphere/soaring-condition-data.js';

// Version the entire protocol whenever a start, forcing or exercise changes.
export const protocol='bjorli-1';
export const trials=[
 {id:'thermal',name:'Thermal centring',model:'frya',from:293,knots:8,roughness:25,ft:2100,x:2200,z:-1000,
  task:'Follow the opening heading. Find a climb, centre it for three turns and leave the core. Judge drift, the sink around the core and vario lag.'},
 {id:'ridge',name:'Valley and ridge',model:'stable',from:210,knots:18,roughness:25,ft:1800,x:500,z:-1750,
  task:'Compare the exposed slope with the valley centre. Mark the transition and describe wind deflection, lift width and turbulence.'},
 {id:'wave',name:'Mountain wave',model:'stable',from:217,knots:27,roughness:32,ft:4800,x:-3750,z:-1250,
  task:'Cross the lift band, then turn back to find it again. Compare the smooth climb with the sink and any rough air below.'}
];
export const trialLink=id=>'/?location=bjorli&aircraft=as33me&pilot='+protocol+'-'+id;
export function trialPlan(t){
 const weather=normalizeConditions({'condition-date':'2026-05-24','time-of-day':14,'atmosphere-model':t.model,
  'wind-direction-setting':t.from,'wind-speed-setting':t.knots,'turbulence-setting':t.roughness,
  'dropoff-height-ft':t.ft,dropoff:{x:t.x,z:t.z}});
 return {aircraft:'as33me',location:'bjorli',mode:'free',realism:'0',
  weather:{...weather,'weather-preset':'custom','lift-guide-setting':'off','vario-damping':'1.5'}};
}
export const topics={air:'Local airflow',handling:'Aircraft handling',vario:'Variometer response',motion:'Motion and turbulence',visuals:'Visual cues'};
export function reviewPacket(row){
 const trial=row?.meta?.trial,f=row?.feedback;
 if(trial?.protocol!==protocol||!trials.some(t=>t.id===trial.id)||typeof row.id!=='string'||!row.id||
    !Array.isArray(row.samples)||row.samples.length<2||!Number.isFinite(row.samples.at(-1)?.t)||
    !f||typeof f.notes!=='string'||typeof f.experience!=='string'||!f.ratings||
    !Object.keys(f.ratings).every(k=>Object.hasOwn(topics,k)&&Number.isInteger(f.ratings[k])&&f.ratings[k]>=1&&f.ratings[k]<=5)||
    !(Object.keys(f.ratings).length||f.notes.trim()))return null;
 return {id:row.id,scenario:trial.id,duration:row.samples.at(-1).t,ratings:f.ratings,
  experience:f.experience,notes:f.notes,at:Number.isFinite(f.at)?f.at:null};
}
