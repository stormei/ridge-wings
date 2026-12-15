import {BJORLI_RUNWAY} from '../scenery/bjorli/bjorli-airfield-layout.js';
import {makeHomeCourse} from '../ui/landing/home-challenge.js';

// Shared by the flight runtime and the setup map (degrees true, feet AGL).
const headings={schanis:164,oppdal:71.1,voss:84.3,frya:100.6,bjorli:BJORLI_RUNWAY.headingDeg,molde:70.98,vaga:107,sisteron:174,aubenasson:90,wasserkuppe:60,omarama:92,starmoen:151};
export function flightStartConfig(location){return {headingDeg:headings[location]??headings.oppdal,startHeightAglFt:3000};}
export function normalizeDropoff(value){
 if(!value||typeof value.x!=='number'||typeof value.z!=='number'||!Number.isFinite(value.x)||!Number.isFinite(value.z))return null;
 return {x:Math.round(value.x),z:Math.round(value.z)};
}
export function normalizeDropoffHeight(value){const n=Number(value);return value==null||value===''||!Number.isFinite(n)?1000:Math.max(500,Math.min(5000,n));}
export function flightStartPreview(location,mode,aircraft,height=()=>0,dropoff=null,heightFt=3000){
 const config=flightStartConfig(location),heading=config.headingDeg*Math.PI/180;
 if(mode==='home'&&!['pa18','p51d'].includes(aircraft))return {...makeHomeCourse(heading,height).start,headingDeg:config.headingDeg,challenge:true};
 const point=normalizeDropoff(dropoff),ground=height(point?.x??0,point?.z??0),aglFt=normalizeDropoffHeight(heightFt);
 return {x:point?.x??0,z:point?.z??0,y:(Number.isFinite(ground)?ground:0)+aglFt*.3048,aglFt,headingDeg:config.headingDeg,challenge:false,custom:!!point};
}
