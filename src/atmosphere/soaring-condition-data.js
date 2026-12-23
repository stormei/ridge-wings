// Location-scoped, browser-local conditions. Never store scenery/audio settings.
import {normalizeDropoff} from '../flight/flight-start.js';
import {soaringCloudSettings} from './atmosphere-profile.js';
export const CONDITION_FIELDS={
 'dropoff-height-ft':[1000,500,5000],
 'time-of-day':[14,0,23.75],'wind-direction-setting':[260,0,359],
 'wind-speed-setting':[12,0,30],'turbulence-setting':[25,0,100],
 'ridge-setting':[100,0,150],'cloud-cover':[38,0,100],
 'cloud-base':[1600,500,3500],'cloud-depth':[1450,250,2400],
 'high-cloud-cover':[18,0,100],'high-cloud-base':[6500,4000,11000],
 'visibility-setting':[95,10,150],'rain-setting':[0,0,100]
};
export const CONDITION_SITES={
 wasserkuppe:[50.498772,9.954028,902,'Europe/Berlin'],
 aubenasson:[44.69531,5.15479,246,'Europe/Paris'],
 schanis:[47.1717,9.03944,416,'Europe/Zurich'],oppdal:[62.651323,9.851646,559,'Europe/Oslo'],
 voss:[60.6381,6.4998,91,'Europe/Oslo'],frya:[61.545441,10.061588,174,'Europe/Oslo'],
 bjorli:[62.235,8.245278,583,'Europe/Oslo'],molde:[62.745594,7.267617,3,'Europe/Oslo'],
 vaga:[61.8759,9.0432,363,'Europe/Oslo'],sisteron:[44.2866,5.9308,542,'Europe/Paris'],
 omarama:[-44.4867,169.9857,421,'Pacific/Auckland'],starmoen:[60.879,11.672,222,'Europe/Oslo']
};
export function validConditionDate(date){return typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;}
export function normalizeConditions(input={}){
 const out={};for(const [key,[fallback,min,max]] of Object.entries(CONDITION_FIELDS)){
  const value=input[key]==null||input[key]===''?NaN:Number(input[key]);out[key]=String(Number.isFinite(value)?Math.max(min,Math.min(max,value)):fallback);
 }
 out['atmosphere-model']=['fair','strong','blue','stable','frya'].includes(input['atmosphere-model'])?input['atmosphere-model']:'fair';
 out['terrain-flow-setting']=input['terrain-flow-setting']==='off'?'off':'on';
 Object.assign(out,soaringCloudSettings(out['atmosphere-model']));
 out['condition-date']=validConditionDate(input['condition-date'])?input['condition-date']:'2026-06-19';
 out.dropoff=normalizeDropoff(input.dropoff);
 return out;
}
export const conditionKey=id=>`ridgewings-soaring-conditions-v1-${id}`;
export function loadConditionProfiles(storage,id){
 try{const data=JSON.parse(storage.getItem(conditionKey(id))||'[]');return (Array.isArray(data)?data:[]).filter(p=>p&&p.location===id&&typeof p.name==='string').slice(0,100).map(p=>({...p,name:p.name.slice(0,60),weather:normalizeConditions(p.weather)}));}catch{return [];}
}
export function saveConditionProfile(storage,id,name,weather){
 if(!CONDITION_SITES[id])throw Error('Unknown airfield');
 name=String(name).trim().slice(0,60);if(!name)throw Error('Give this condition a name first.');
 const profiles=loadConditionProfiles(storage,id),index=profiles.findIndex(p=>p.name.toLowerCase()===name.toLowerCase());
 const profile={version:1,location:id,name,weather:normalizeConditions(weather)};
 if(index<0){if(profiles.length>=100)throw Error('Profile limit reached for this airfield.');profiles.push(profile);}else profiles[index]=profile;
 storage.setItem(conditionKey(id),JSON.stringify(profiles));return profile;
}
// Convert selected civil time using the airport timezone, including seasonal DST.
export function conditionInstant(date,hour,siteId){
 if(!validConditionDate(date))date='2026-06-19';
 const timezone=CONDITION_SITES[siteId]?.[3]||'Europe/Oslo';
 const civil=Date.parse(date+'T00:00:00Z')+Math.round(Number(hour)*60)*60000;
 let instant=civil;
 const format=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 for(let i=0;i<3;i++){const p=Object.fromEntries(format.formatToParts(new Date(instant)).map(v=>[v.type,v.value]));const shown=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);instant+=civil-shown;}
 return new Date(instant).toISOString();
}
