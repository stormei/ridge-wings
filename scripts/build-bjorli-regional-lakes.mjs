import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Shape,Path,Vector2,ShapeGeometry} from 'three';
const input=JSON.parse(readFileSync(process.argv[2],'utf8'));
const project=([lon,lat])=>[+((lon-8.245278)*111320*Math.cos(62.235*Math.PI/180)).toFixed(2),+((62.235-lat)*111320).toFixed(2)];
const area=r=>Math.abs(r.reduce((sum,p,i)=>{const q=r[(i+1)%r.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2);
const lakes=[];
for(const f of input.features){
 if([4059980,3825227].includes(f.id))continue;
 const elevation=Number(f.tags.ele);if(!Number.isFinite(elevation)||!f.tags.ele)continue;
 const polygons=f.geometry.coordinates.map(rings=>({outer:rings[0].slice(0,-1).map(project),holes:rings.slice(1).map(r=>r.slice(0,-1).map(project))}));
 const areaM2=polygons.reduce((sum,p)=>sum+area(p.outer)-p.holes.reduce((s,r)=>s+area(r),0),0);
 if(areaM2<50000)continue;
 lakes.push({id:`${f.type}/${f.id}`,name:f.tags.name||'Unnamed lake',elevation,areaM2:Math.round(areaM2),polygons});
}
mkdirSync('public/scenery/bjorli',{recursive:true});
// Bake triangulation offline, then batch lakes sharing the same material.
const groups=new Map();
for(const lake of lakes){
 const points=lake.polygons.flatMap(p=>p.outer),cx=points.reduce((s,p)=>s+p[0],0)/points.length,cz=points.reduce((s,p)=>s+p[1],0)/points.length,key=`${Math.floor(cx/16000)}:${Math.floor(cz/16000)}`;
 if(!groups.has(key))groups.set(key,{positions:[],indices:[]});const group=groups.get(key),base=group.positions.length/3;
 const shapes=lake.polygons.map(p=>{const s=new Shape(p.outer.map(([x,z])=>new Vector2(x,-z)));s.holes=p.holes.map(r=>new Path(r.map(([x,z])=>new Vector2(x,-z))));return s;});
 const geometry=new ShapeGeometry(shapes),p=geometry.attributes.position;
 for(let i=0;i<p.count;i++)group.positions.push(+p.getX(i).toFixed(2),lake.elevation,+(-p.getY(i)).toFixed(2));
 group.indices.push(...Array.from(geometry.index.array,i=>i+base));geometry.dispose();
}
const renderBatches=[...groups.values()];
writeFileSync('public/scenery/bjorli/regional-lakes.json',JSON.stringify({source:input.source,license:input.license,radiusM:30000,minimumAreaM2:50000,lakes,renderBatches}));
console.log('Pre-triangulated draw batches:',renderBatches.length);
console.log(lakes.length,'lakes', lakes.map(l=>`${l.name}: ${l.elevation} m`).join('\n'));
