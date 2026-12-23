// Exercise the actual M24 geometry generator over every streamed footprint.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {localHomes} from '../src/scenery/bjorli/local-homes.js';
import {norwegianStyle,norwegianGeometry} from '../src/scenery/norwegian-architecture.js';

const read=name=>readFileSync(new URL('../public/scenery/m23/'+name,import.meta.url));
const site=JSON.parse(read('manifest.json')),sx=111320*Math.cos(site.lat*Math.PI/180);
const counts={houses:0,cabins:0,barns:0,outbuildings:0,other:0};
let buildings=0,vertices=0;
function audit(b,regional){
 const x=b.p.reduce((n,q)=>n+q[0],0)/b.p.length,z=b.p.reduce((n,q)=>n+q[1],0)/b.p.length;
 if(regional&&Math.hypot(x,z)<=50000)counts[Object.keys(counts)[norwegianStyle(b).wallType-1]]++;
 const p=b.p.map(([u,v])=>[site.lon+u/sx,site.lat-v/111320]);
 const g=norwegianGeometry({...b,p},site,0);
 const n=g.attributes.position.count;
 assert.ok(n>0&&n%3===0,String(b.id));
 for(const a of Object.values(g.attributes))
  assert.ok(a.count===n&&a.array.every(Number.isFinite),String(b.id));
 buildings++;vertices+=n;g.dispose();
}
for(const key of Object.keys(site.tiles))
 for(const b of JSON.parse(gunzipSync(read(key+'.json.gz'))).buildings)audit(b,true);
for(const tile of localHomes(site.span).values())for(const b of tile)audit(b,false);
console.log({buildings,vertices,regionalWithin50km:counts});
