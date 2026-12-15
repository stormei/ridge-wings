import fs from 'node:fs';
const ways=JSON.parse(fs.readFileSync('source-data/coastline/molde-wide-candidates.json'));
const detailed=['landmarks','city-landmarks'].flatMap(n=>JSON.parse(fs.readFileSync(`public/scenery/molde/${n}.json`)).buildings);
const inside=(p,r)=>{let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a.lat>p.lat)!==(b.lat>p.lat)&&p.lon<(b.lon-a.lon)*(p.lat-a.lat)/(b.lat-a.lat)+a.lon)hit=!hit;}return hit;};
const boxes=detailed.map(b=>({...b,minX:Math.min(...b.geometry.map(p=>p.lon)),maxX:Math.max(...b.geometry.map(p=>p.lon)),minY:Math.min(...b.geometry.map(p=>p.lat)),maxY:Math.max(...b.geometry.map(p=>p.lat))}));
const buildings=[],excluded=[];
for(const b of ways){
 const t=b.tags,p=b.geometry;if(!t.building||t.building==='no'||t.building==='construction'||t['building:part']||p.length<4||p.length>300)continue;
 if(p[0].lat!==p.at(-1).lat||p[0].lon!==p.at(-1).lon||!p.every(v=>Number.isFinite(v.lat)&&Number.isFinite(v.lon)))continue;
 if(boxes.some(e=>e.id===b.id||p.slice(0,-1).filter(q=>q.lon>=e.minX&&q.lon<=e.maxX&&q.lat>=e.minY&&q.lat<=e.maxY&&inside(q,e.geometry)).length/(p.length-1)>.7)){excluded.push(b.id);continue;}
 const lat=p.reduce((s,q)=>s+q.lat,0)/p.length,lon=p.reduce((s,q)=>s+q.lon,0)/p.length;
 let area=0;for(let i=1;i<p.length;i++)area+=(p[i-1].lon-lon)*(p[i].lat-lat)-(p[i].lon-lon)*(p[i-1].lat-lat);
 area=Math.abs(area)*111320**2*Math.cos(lat*Math.PI/180)/2;if(area<12)continue;
 const residential=['house','detached','residential','semidetached_house','terrace','cabin','farm'].includes(t.building)||(t.building==='yes'&&area<260);
 const garage=['garage','garages','shed'].includes(t.building);
 const heightTag=parseFloat(t.height),levels=parseFloat(t['building:levels']);
 const height=Number.isFinite(heightTag)?heightTag:Number.isFinite(levels)?levels*3:garage?3:residential?6:t.building==='apartments'?12:8;
 buildings.push({id:b.id,kind:t.building,levels:Number.isFinite(levels)?levels:null,area:Math.round(area),h:Math.max(2,Math.min(65,height)),estimated:!Number.isFinite(heightTag)&&!Number.isFinite(levels),home:residential,roof:t['roof:shape']||((residential||garage||['barn','boathouse','farm_auxiliary'].includes(t.building))?'gabled':'flat'),roofMapped:!!t['roof:shape'],roofHeight:parseFloat(t['roof:height'])||null,wallMaterial:t['building:material']||null,roofMaterial:t['roof:material']||null,colour:t['building:colour']||null,roofColour:t['roof:colour']||null,p:p.slice(0,-1).map(q=>[q.lon,q.lat])});
}
fs.writeFileSync('public/scenery/molde/urban-buildings.json',JSON.stringify({source:'OpenStreetMap contributors / Geofabrik Vestlandet 2026-09-20, ODbL-1.0',bounds:[7.04,62.728,7.32,62.775],excluded,buildings})+'\n');
console.log(`${buildings.length} generic footprints; ${excluded.length} detailed overlaps excluded; ${buildings.filter(b=>b.estimated).length} estimated heights.`);
