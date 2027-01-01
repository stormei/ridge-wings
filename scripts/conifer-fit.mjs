// Check the shipping mesh, including packing and float conversion. Report the
// six original views separately from angles excluded from the bough search.
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {join} from 'node:path';
import {decodeBotanical} from '../src/scenery/vegetation/botanical-models.js';
import {transformPoint} from './botanical-mesh.mjs';
import {silhouetteScore} from './botanical-fit.mjs';

const masters=JSON.parse(readFileSync('tmp/no40/masters.json'));
const oblique=Array.from({length:16},(_,i)=>{
 const angle=Math.PI*(.125+.25*(i%8));
 return [Math.cos(angle),Math.sin(angle),i<8?0:.3];
});
// Additional angles reserved until after the swept branch model was selected.
const independent=Array.from({length:54},(_,i)=>{
 const angle=Math.PI*(.07+(i%18)/9);
 return [Math.cos(angle),Math.sin(angle),[-.08,.09,.41][Math.floor(i/18)]];
});
const roots=process.argv.slice(2);
for(const root of roots.length?roots:['public']){
 const tree=decodeBotanical(inflateSync(readFileSync(join(root,'vegetation/botanical-models.bin'))));
 for(const [kind,name] of ['spruce','pine'].entries()){
  const family=masters[kind];
  const results=[];
  for(let form=0;form<4;form++){
   const source=family.variants[form-1]??family;
   const points=source.points.map(p=>{
    const [x,y,z]=transformPoint(p,kind,form);
    return {x,y,z};
   });
   const {attributes,index}=tree(kind,1,form);
   const mesh={position:attributes.position.array,part:Array.from(attributes.part.array),index:index.array};
   results.push({fit:silhouetteScore(points)(mesh),validation:silhouetteScore(points,oblique)(mesh),independent:silhouetteScore(points,independent)(mesh)});
  }
  for(const views of ['fit','validation','independent']){
   const mean=key=>results.reduce((sum,form)=>sum+form[views][key],0)/results.length;
   console.log({root,name,views,error:mean('error'),area:mean('area')});
  }
 }
}
