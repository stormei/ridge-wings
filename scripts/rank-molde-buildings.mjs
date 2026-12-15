import fs from 'node:fs';
const source=[...JSON.parse(fs.readFileSync('source-data/coastline/molde-wide-candidates.json')),...JSON.parse(fs.readFileSync('source-data/coastline/molde-building-relations.json'))];
const existing=[...JSON.parse(fs.readFileSync('public/scenery/molde/landmarks.json')).buildings,...JSON.parse(fs.readFileSync('public/scenery/molde/city-landmarks.json')).buildings];
const roads=JSON.parse(fs.readFileSync('source-data/coastline/molde-roads.json'));
function roadView(b){let best=null;const sx=111320*Math.cos(b.lat*Math.PI/180),sz=111320;
 for(const road of roads)for(let i=1;i<road.geometry.length;i++){const a=road.geometry[i-1],c=road.geometry[i],x=(a.lon-b.lon)*sx,z=(a.lat-b.lat)*sz,dx=(c.lon-a.lon)*sx,dz=(c.lat-a.lat)*sz,t=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1))),px=x+t*dx,pz=z+t*dz,d=Math.hypot(px,pz),score=d+(road.tags.highway==='service'?15:0);if(!best||score<best.score)best={score,lat:b.lat+pz/sz,lon:b.lon+px/sx,heading:(Math.atan2(-px,-pz)*180/Math.PI+360)%360,name:road.tags.name||road.tags.highway};}
 return {lat:+best.lat.toFixed(7),lon:+best.lon.toFixed(7),heading:Math.round(best.heading),road:best.name};}
function inside(p,ring){let yes=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a.lat>p.lat)!==(b.lat>p.lat)&&p.lon<(b.lon-a.lon)*(p.lat-a.lat)/(b.lat-a.lat)+a.lon)yes=!yes;}return yes;}
function measure(b){const p=b.geometry;let area=0;for(let i=0;i<p.length-1;i++)area+=(p[i].lon-p[0].lon)*(p[i+1].lat-p[0].lat)-(p[i+1].lon-p[0].lon)*(p[i].lat-p[0].lat);const lon=(Math.min(...p.map(v=>v.lon))+Math.max(...p.map(v=>v.lon)))/2,lat=(Math.min(...p.map(v=>v.lat))+Math.max(...p.map(v=>v.lat)))/2;return {...b,lat,lon,area:Math.abs(area)*111320**2*Math.cos(lat*Math.PI/180)/2};}
const ranked=source.filter(b=>b.tags.building&&b.id!=='r9108199'&&b.geometry.length>3&&!existing.some(e=>e.id===b.id)).map(measure).sort((a,b)=>b.area-a.area),accepted=[],excluded=[];
for(const b of ranked){
 const overlap=[...existing,...accepted].find(e=>inside(b,e.geometry)||b.geometry.slice(0,-1).filter(p=>inside(p,e.geometry)).length/(b.geometry.length-1)>.8);
 if(overlap){excluded.push({id:b.id,coveredBy:overlap.id});continue;}accepted.push(b);if(accepted.length===50)break;
}
const buildings=accepted.map((b,i)=>({rank:i+1,id:b.id,name:b.tags.name||`Unnamed ${b.tags.building} (OSM ${b.id})`,type:b.tags.building,areaM2:Math.round(b.area),lat:+b.lat.toFixed(7),lon:+b.lon.toFixed(7),tags:b.tags,streetView:`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${b.lat.toFixed(7)},${b.lon.toFixed(7)}`,osm:typeof b.id==='string'?`https://www.openstreetmap.org/relation/${b.id.slice(1)}`:`https://www.openstreetmap.org/way/${b.id}`}));
for(const b of buildings){b.roadView=roadView(b);b.streetView=`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${b.roadView.lat},${b.roadView.lon}&heading=${b.roadView.heading}`;}
fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/molde-next-50.json',JSON.stringify({scope:'Molde urban-area candidate bounds: 7.04–7.32 E, 62.728–62.775 N. Ranked by gross mapped footprint, not total floor area or height; courtyards included. Ways and building multipolygons; remaining overlaps require review.',source:'Geofabrik Vestlandet 2026-09-20 / OpenStreetMap contributors, ODbL 1.0',excluded,buildings},null,2)+'\n');
console.log(buildings.map(b=>`${b.rank} | ${b.id} | ${b.name} | ${b.roadView.lat},${b.roadView.lon}&heading=${b.roadView.heading}`).join('\n'));
