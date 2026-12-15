// Rebuild unsimplified vector lake masks from OSM API relation/full JSON.
// node scripts/import-inland-water.mjs /tmp
import {readFileSync,writeFileSync} from 'node:fs';
const dir=process.argv[2]||'/tmp';
function inside(p,ring){let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
function extract(file,id,lat,lon){
 const {elements}=JSON.parse(readFileSync(`${dir}/${file}`));
 const nodes=new Map(elements.filter(e=>e.type==='node').map(e=>[e.id,e]));
 const ways=new Map(elements.filter(e=>e.type==='way').map(e=>[e.id,e.nodes]));
 const relation=elements.find(e=>e.type==='relation'&&e.id===id);
 function rings(role){
  const remaining=relation.members.filter(m=>m.type==='way'&&m.role===role).map(m=>{if(!ways.has(m.ref))throw Error('Missing way');return [...ways.get(m.ref)];});const result=[];
  while(remaining.length){const chain=remaining.pop();while(chain[0]!==chain.at(-1)){
   const at=remaining.findIndex(w=>w[0]===chain.at(-1)||w.at(-1)===chain.at(-1));
   if(at<0)throw Error(`Open ${role} ring in ${id}`);
   const next=remaining.splice(at,1)[0];if(next[0]!==chain.at(-1))next.reverse();chain.push(...next.slice(1));
  }
  result.push(chain.slice(0,-1).map(ref=>{const n=nodes.get(ref);if(!n)throw Error('Missing node');return [+( (n.lon-lon)*111320*Math.cos(lat*Math.PI/180)).toFixed(2),+((lat-n.lat)*111320).toFixed(2)];}));}
  return result;
 }
 const outer=rings('outer'),holes=rings('inner');
 const polygons=outer.map(r=>({outer:r,holes:holes.filter(h=>inside(h[0],r))}));
 if(polygons.reduce((n,p)=>n+p.holes.length,0)!==holes.length)throw Error('Unassigned island');
 console.log(relation.tags?.name,id,polygons.map(p=>({vertices:p.outer.length,islands:p.holes.length})));
 return polygons;
}
const vaga=extract('vaga-water-full.json',4207649,61.8759,9.0432);
const bjorli=[...extract('bjorli-water-4059980.json',4059980,62.235,8.245278),...extract('bjorli-water-3825227.json',3825227,62.235,8.245278)];
if(vaga.length!==1)throw Error('Vågå now has multiple outer rings; update caller');
const header='// Generated from full OpenStreetMap relation geometry (ODbL-1.0).\n// No simplification; local east/south metres. See docs/inland-water-quality.md.\n';
writeFileSync('src/scenery/water/water-data.js',header+`export const VAGAVATNET_WATER=${JSON.stringify(vaga[0])};\n`);
writeFileSync('src/scenery/bjorli/bjorli-water-data.js',header+`export const LESJASKOGSVATNET_WATER=${JSON.stringify(bjorli)};\n`);
