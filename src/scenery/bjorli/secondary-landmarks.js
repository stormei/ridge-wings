import catalog from './secondary-sites.json' with {type:'json'};
export const secondarySites=catalog;
export const replacementIds=new Set(Object.values(catalog).flatMap(s=>s.buildings?.map(b=>b.id)??[]));
const ranges={ice:8500,cascade:5000,shore:3400,island:2600,marsh:2400,farm:2000,tunnel:4100};
export const secondaryObjects=Object.entries(catalog)
 .filter(([,s])=>s.kind!=='terrain')
 .map(([id,s])=>[id,s.x,s.z,ranges[s.kind]??3700]);

export function secondaryCorridors(line){
 for(const s of Object.values(catalog)){
  if(s.kind==='cascade')line(s.path,s.width*.55);
  if(s.kind==='walk'){line(s.path,4);line(s.link,3);line(s.river,7);for(const path of s.ramps)line(path,3);}
  if(s.kind==='station'||s.kind==='pier')for(const p of s.tracks)line(p,3);
  if(s.kind==='tunnel')for(const p of s.ends)line(p,4);
  if(s.kind==='heliport')line([[s.x-1,s.z],[s.x+1,s.z]],11);
  for(const b of s.buildings??[]){
   const [x,z,l,d,a]=b.box,dx=Math.cos(a)*l/2,dz=Math.sin(a)*l/2;
   line([[x-dx,z-dz],[x+dx,z+dz]],d/2+1);
  }
 }
}

// Shared endpoint sections also work when a bank and its approach are
// owned by different settlement tiles.
export const bridgeEnds=new Map();
for(const s of Object.values(catalog))for(const {width,path} of s.spans??[]){
 for(const i of [0,path.length-1]){
  const [x,z]=path[i],[u,v]=path[i?i-1:1];
  const scale=width*.5/Math.hypot(u-x,v-z);
  bridgeEnds.set(x+','+z,[(z-v)*scale,(u-x)*scale]);
 }
}
