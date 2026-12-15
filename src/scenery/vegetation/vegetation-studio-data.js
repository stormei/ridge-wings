export const VEGETATION_AIRPORTS={molde:'Molde',bjorli:'Bjorli',oppdal:'Oppdal',starmoen:'Starmoen',voss:'Voss / Bømoen',frya:'Frya',vaga:'Vågå',schanis:'Schänis',wasserkuppe:'Wasserkuppe',aubenasson:'Aubenasson',sisteron:'Sisteron',omarama:'Omarama'};
export const vegetationKey=id=>'ridgewings-vegetation-studio-v1-'+id;
export function normalizeVegetation(data={}){
 const num=(v,d,a,b)=>Number.isFinite(Number(v))?Math.min(b,Math.max(a,Number(v))):d;
 return {version:1,enabled:data.enabled===true,areas:(Array.isArray(data.areas)?data.areas:[]).slice(0,80).map((a,i)=>({
  name:String(a.name||`Area ${i+1}`).slice(0,60),x:num(a.x,0,-200000,200000),z:num(a.z,0,-200000,200000),
  radius:num(a.radius,120,10,1000),density:num(a.density,60,0,250),height:num(a.height,12,2,30),variation:num(a.variation,.3,0,.7),seed:num(a.seed,1,1,9999),
  type:['mixed','conifer','deciduous','spruce','pine','birch','scrub','exclude'].includes(a.type)?a.type:'mixed',
  ...(Array.isArray(a.stamps)?{stamps:a.stamps.slice(0,1000).map(s=>({x:num(s.x,0,-200000,200000),z:num(s.z,0,-200000,200000),radius:num(s.radius,50,5,500)}))}:{}),
  erasers:(Array.isArray(a.erasers)?a.erasers:[]).slice(0,1000).map(s=>({x:num(s.x,0,-200000,200000),z:num(s.z,0,-200000,200000),radius:num(s.radius,50,5,500)}))
 }))};
}
export function loadVegetation(id){try{return normalizeVegetation(JSON.parse(localStorage.getItem(vegetationKey(id))||'{}'));}catch{return normalizeVegetation();}}
export function vegetationCandidates(data,budget=2500){
 const out=[],exclusions=data.areas.filter(a=>a.type==='exclude');
 for(const a of data.areas){if(a.type==='exclude')continue;
  let seed=a.seed|0;const random=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return(seed>>>0)/4294967296;};
  const stamps=a.stamps??[a];
  for(let stampIndex=0;stampIndex<stamps.length&&out.length<budget;stampIndex++){
  const stamp=stamps[stampIndex];
  const count=Math.min(budget,Math.round(Math.PI*stamp.radius*stamp.radius/10000*a.density));
  for(let i=0;i<count&&out.length<budget;i++){
   const angle=random()*Math.PI*2,r=Math.sqrt(random())*stamp.radius,x=stamp.x+Math.cos(angle)*r,z=stamp.z+Math.sin(angle)*r;
   const height=a.height*(1+(random()*2-1)*a.variation),species=a.type==='mixed'?['spruce','pine','birch'][Math.floor(random()*3)]:a.type==='conifer'?'spruce':a.type==='deciduous'?'birch':a.type;
   if(stamps.slice(0,stampIndex).some(s=>Math.hypot(x-s.x,z-s.z)<s.radius)||!vegetationAreaContains(a,x,z)||exclusions.some(e=>vegetationAreaContains(e,x,z)))continue;
   out.push({x,z,height:species==='scrub'?height*.25:height,species,shade:.8+random()*.35});
  }
  }
 }
 return out;
}
export function vegetationAreaContains(area,x,z){return (area.stamps??[area]).some(s=>Math.hypot(x-s.x,z-s.z)<=s.radius)&&!(area.erasers??[]).some(s=>Math.hypot(x-s.x,z-s.z)<=s.radius);}
