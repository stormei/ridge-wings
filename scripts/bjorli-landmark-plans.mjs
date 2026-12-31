// Feed the same metre-scale plans to Blender and the streaming fallback.
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {stationHouse,mountainHotel} from '../src/scenery/bjorli/village-models.js';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('tmp/b10',{recursive:true});
const plans={};
for(const [id,make] of Object.entries({station:stationHouse,bjorliheimen:mountainHotel})){
 const parts=plans[id]=[];
 const g={};
 for(const type of ['box','beam','triangle']){
  g[type]=(...args)=>parts.push([type,...args.map(p=>p instanceof Vector3?p.asArray():p)]);
 }
 make(g,Vector3.Zero());
}
writeFileSync('tmp/b10/landmark-plans.json',JSON.stringify(plans));
